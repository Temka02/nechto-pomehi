import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { cards, type Game, type Options, startGame, draw, changeTurn } from './game.ts';
import { type Broadcast, type Publisher, type ViewerState, messages, parseLink } from './room.ts';
import { CardScreen, Counter, Header, Icon, Sample } from './Screen.tsx';
import { DeckDialog } from './DeckDialog.tsx';
import { ScanDialog } from './ScanDialog.tsx';
import { loadSession, saveSession, type Session } from './session.ts';
import './style.css';
import './specimens.css';

function useBroadcast(game: Game, initialRoom: Session['room']) {
  const room = useRef(initialRoom);
  const [broadcast, setBroadcast] = useState<Broadcast | null>(initialRoom ? { status: 'connecting' } : null);
  const [saved, setSaved] = useState(true);
  const publisher = useRef<Publisher | null>(null);
  const latest = useRef(game);
  const active = broadcast !== null;
  useLayoutEffect(() => {
    if (broadcast?.status === 'live') room.current = broadcast.room;
    if (!broadcast || broadcast.status === 'expired' || broadcast.status === 'error') room.current = undefined;
    setSaved(saveSession({ game, room: room.current }));
  }, [game, broadcast]);

  useEffect(() => {
    latest.current = game;
    publisher.current?.publish(game);
  }, [game]);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    import('./firebase.ts').then(({ startBroadcast }) => {
      if (!cancelled) publisher.current = startBroadcast(latest.current, setBroadcast, room.current);
    }).catch(() => {
      if (!cancelled) setBroadcast({ status: 'error' });
    });
    return () => {
      cancelled = true;
      publisher.current?.stop();
      publisher.current = null;
    };
  }, [active]);

  return {
    broadcast, saved,
    start: () => setBroadcast({ status: 'connecting' }),
    stop: () => setBroadcast(null),
  };
}

function Host({ initial, onExit }: { initial: Session; onExit: () => void }) {
  const [game, setGame] = useState(initial.game);
  const [settings, setSettings] = useState(false);
  const lastDraw = useRef(-Infinity);
  const { broadcast, start, stop, saved } = useBroadcast(game, initial.room);
  const ended = !game.left.length;

  function change(action: 'new' | 'reroll') {
    const now = performance.now();
    if (now - lastDraw.current < 350) return;
    lastDraw.current = now;
    if (ended) setSettings(true);
    else setGame(draw(game, action));
  }

  return <>
    <Header>
      <button id="topicsButton" onClick={() => setSettings(true)} aria-label="Колода и настройки партии" aria-haspopup="dialog">
        <Icon name={broadcast ? 'qr' : 'sliders'}/>Колода
        {broadcast?.status === 'live' && <span className="liveDot" role="img" aria-label="Идёт показ"/>}
      </button>
    </Header>
    {!saved && <div className="notice" role="status">Браузер не сохраняет партию. Не обновляйте страницу до конца игры.</div>}
    {broadcast && broadcast.status !== 'live' && !settings &&
      <div className="notice" role="status">{messages[broadcast.status]}</div>}
    <CardScreen round={game}>
      <Counter round={game} onStep={delta => setGame(changeTurn(game, delta))}/>
      {ended && <div id="finished" role="status">Все задания показаны</div>}
      <div className="buttons">
        <button id="reroll" disabled={ended} onClick={() => change('reroll')}><Icon name="die"/>Заменить</button>
        <button className="hot" id="next" onClick={() => change('new')}>
          {ended ? 'Новая партия' : 'Новая карта'}<Icon name="arrow"/>
        </button>
      </div>
    </CardScreen>
    {settings && <DeckDialog current={{ game, broadcast, onShare: start, onStop: stop, onExit }}
      onClose={() => setSettings(false)} onStart={options => {
        stop();
        setGame(startGame(options));
        setSettings(false);
        lastDraw.current = -Infinity;
        window.scrollTo(0, 0);
      }}/>}
  </>;
}

function Viewer() {
  const [state, setState] = useState<ViewerState>({ status: 'connecting' });
  useEffect(() => {
    const link = parseLink(location.hash);
    if (!link) {
      setState({ status: 'invalid' });
      return;
    }
    const controller = new AbortController();
    import('./firebase.ts').then(({ watch }) => watch(link, setState, controller.signal))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: 'error' });
      });
    return () => controller.abort();
  }, []);
  return <>
    <Header><a className="own" href="/">В меню</a></Header>
    {state.status === 'live' ?
      <CardScreen round={state.round}>
        <Counter round={state.round}/>
        <div className="viewing"><span className="liveDot"/>Показ ведущего · Задание № {state.round.interval}</div>
      </CardScreen>
      : <main className="shell waiting">
        <div role="status">
          <h1>Показ ведущего</h1>
          <p>{messages[state.status]}</p>
          {state.status === 'error' && <button className="outline" onClick={() => location.reload()}>Повторить</button>}
        </div>
      </main>}
  </>;
}

function Menu({ onStart }: { onStart: (options: Options) => void }) {
  const [dialog, setDialog] = useState<'create' | 'join' | null>(null);
  const close = () => setDialog(null);
  return <main className="shell menu" data-theme="bluff">
    <Sample theme="bluff"/>
    <div className="welcome">
      <h1>Нечто. <span>Помехи</span></h1>
      <p>{cards.length} заданий для 7–12 игроков</p>
      <div className="choices">
        <button className="hot" aria-haspopup="dialog" onClick={() => setDialog('create')}>
          Создать игру<Icon name="arrow"/>
        </button>
        <button className="outline" aria-haspopup="dialog" onClick={() => setDialog('join')}>
          <Icon name="qr"/>Подключиться к игре
        </button>
      </div>
    </div>
    {dialog === 'create' && <DeckDialog onClose={close} onStart={onStart}/>}
    {dialog === 'join' && <ScanDialog onClose={close}/>}
  </main>;
}

function App() {
  const [session, setSession] = useState(loadSession);
  if (!session) return <Menu onStart={options => setSession({ game: startGame(options) })}/>;
  return <Host initial={session} onExit={() => {
    saveSession(null);
    setSession(null);
  }}/>;
}

const root = createRoot(document.getElementById('root')!);
function render() {
  root.render(location.hash ? <Viewer key={location.hash}/> : <App/>);
}
window.addEventListener('hashchange', render);
render();
