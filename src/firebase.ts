import { initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  connectDatabaseEmulator, getDatabase, onDisconnect, onValue, ref, remove, serverTimestamp, set,
  type DatabaseReference,
} from 'firebase/database';
import type { Round } from './game.ts';
import {
  lifetime, newRoomId, readRound, snapshot, type Broadcast, type Link, type Publisher, type SavedRoom, type ViewerState,
} from './room.ts';

const emulated = import.meta.env.MODE === 'emulator';
const timeout = 15_000;

async function config(): Promise<FirebaseOptions> {
  if (emulated) {
    return {
      projectId: 'demo-nechto-pomehi', apiKey: 'demo-key',
      databaseURL: 'https://demo-nechto-pomehi-default-rtdb.firebaseio.com',
    };
  }
  const response = await fetch('/__/firebase/init.json', { signal: AbortSignal.timeout(timeout) });
  if (!response.ok) throw new Error('Показ не настроен');
  const data = await response.json();
  if (!data.apiKey || !data.projectId || !data.databaseURL) throw new Error('Неполные настройки показа');
  return data;
}

async function connect() {
  const app = initializeApp(await config());
  const db = getDatabase(app);
  if (emulated) connectDatabaseEmulator(db, '127.0.0.1', 9000);
  return { app, db };
}
let connection: ReturnType<typeof connect> | undefined;
function database() {
  connection ??= connect().catch(error => {
    connection = undefined;
    throw error;
  });
  return connection;
}

async function identify() {
  const [{ app }, { initializeAuth, browserSessionPersistence, connectAuthEmulator, signInAnonymously }] =
    await Promise.all([database(), import('firebase/auth')]);
  const auth = initializeAuth(app, { persistence: browserSessionPersistence });
  if (emulated) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  await auth.authStateReady();
  return auth.currentUser?.uid ?? (await signInAnonymously(auth)).user.uid;
}
let identity: ReturnType<typeof identify> | undefined;

export function startBroadcast(initial: Round, notify: (state: Broadcast) => void, saved?: SavedRoom): Publisher {
  const expiresAt = saved?.expiresAt ?? Date.now() + lifetime;
  let latest = initial;
  let room: DatabaseReference | undefined;
  let unsubscribe: (() => void) | undefined;
  let stopRoom: (() => void) | undefined;
  let stopped = false;
  let ready = false;
  let sequence = 0;
  let generation = 0;
  const startup = window.setTimeout(() => fail('error'), timeout);
  const expiry = window.setTimeout(() => fail('expired'), expiresAt - Date.now());

  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(startup);
    clearTimeout(expiry);
    unsubscribe?.();
    stopRoom?.();
    // При закрытии вкладки сервер выполнит ту же очистку через onDisconnect.
    if (room) void remove(room).catch(() => {});
  }

  function fail(status: 'error' | 'expired') {
    if (stopped) return;
    stop();
    notify({ status });
  }

  async function send() {
    if (!room || stopped || !ready) return;
    const current = generation;
    try {
      await set(room, { ...snapshot(latest, ++sequence), updatedAt: serverTimestamp() });
    } catch {
      if (current === generation) fail('error');
    }
  }

  async function open() {
    identity ??= identify().catch(error => {
      identity = undefined;
      throw error;
    });
    const [host, { db }] = await Promise.all([identity, database()]);
    if (stopped) return;
    if (saved && saved.host !== host) return fail('expired');
    const id = saved?.id ?? newRoomId();
    const url = location.origin + '/#room=' + host + '.' + id;
    const target = ref(db, 'rooms/' + host + '/' + id);
    room = target;
    unsubscribe = onValue(ref(db, '.info/connected'), async connection => {
      stopRoom?.();
      const current = ++generation;
      ready = false;
      if (!connection.val()) {
        if (sequence > 0) notify({ status: 'offline' });
        return;
      }
      try {
        await onDisconnect(target).remove();
        if (stopped || current !== generation) return;
        // После перезагрузки старое соединение может удалиться уже после новой записи.
        // Сначала учитываем сохранённый номер, затем восстанавливаем только исчезнувший снимок.
        let restoring = false;
        stopRoom = onValue(target, async data => {
          if (stopped || current !== generation || restoring || (ready && data.exists())) return;
          sequence = Math.max(sequence, data.child('sequence').val() ?? 0);
          restoring = ready = true;
          await send();
          restoring = false;
          if (stopped || current !== generation) return;
          clearTimeout(startup);
          notify({ status: 'live', url, room: { host, id, expiresAt } });
        }, () => {
          if (current === generation) fail('error');
        });
      } catch {
        if (current === generation) fail('error');
      }
    });
  }

  void open().catch(() => fail('error'));
  return {
    publish(round) {
      // При переподключении отправляем только текущее задание.
      latest = round;
      void send();
    },
    stop,
  };
}

export async function watch(link: Link, notify: (state: ViewerState) => void, signal: AbortSignal) {
  const { db } = await database();
  if (signal.aborted) return;
  const room = ref(db, 'rooms/' + link.host + '/' + link.id);
  let stopWatching: (() => void) | undefined;
  let expiry: number | undefined;
  let wasConnected = false;
  const startup = window.setTimeout(() => notify({ status: 'error' }), timeout);
  const stopConnection = onValue(ref(db, '.info/connected'), connection => {
    stopWatching?.();
    clearTimeout(expiry);
    if (!connection.val()) {
      if (wasConnected) notify({ status: 'offline' });
      return;
    }
    wasConnected = true;
    stopWatching = onValue(room, data => {
      clearTimeout(startup);
      clearTimeout(expiry);
      if (!data.exists()) {
        // При обновлении вкладки ведущего не убираем карточку на время переподключения.
        expiry = window.setTimeout(() => notify({ status: 'closed' }), 2500);
        return;
      }
      const value = data.val();
      const round = readRound(value);
      if (!round) return notify({ status: 'invalid' });
      notify({ status: 'live', round });
      expiry = window.setTimeout(() => notify({ status: 'expired' }), lifetime);
    }, () => {
      clearTimeout(startup);
      clearTimeout(expiry);
      notify({ status: 'error' });
    });
  });
  signal.addEventListener('abort', () => {
    clearTimeout(startup);
    clearTimeout(expiry);
    stopWatching?.();
    stopConnection();
  }, { once: true });
}
