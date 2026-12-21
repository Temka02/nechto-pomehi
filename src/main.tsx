import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { type Game, startGame, draw, changeTurn } from './game.ts';
import { type Broadcast, type Publisher, type ViewerState, messages, parseLink } from './room.ts';
import { CardScreen, Counter, Header, Icon } from './Screen.tsx';
import { DeckDialog } from './DeckDialog.tsx';
import './style.css';
import './specimens.css';

function useBroadcast(game: Game) {
  const [broadcast, setBroadcast] = useState<Broadcast | null>(null);
  const publisher = useRef<Publisher | null>(null);
  const latest = useRef(game);
  const active = broadcast !== null;
  useEffect(() => {
    latest.current = game;
    publisher.current?.publish(game);
  }, [game]);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    import('./firebase.ts').then(({ startBroadcast }) => {
      if (!cancelled) publisher.current = startBroadcast(latest.current, setBroadcast);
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
    broadcast,
    start: () => setBroadcast({ status: 'connecting' }),
    stop: () => setBroadcast(null),
  };
}

function Host() {
  const [game, setGame] = useState(() => startGame());
  const [settings, setSettings] = useState(false);
  const lastDraw = useRef(-Infinity);
  const { broadcast, start, stop } = useBroadcast(game);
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
    {settings && <DeckDialog game={game} broadcast={broadcast} onClose={() => setSettings(false)}
      onShare={start} onStop={stop} onStart={options => {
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
    <Header><a className="own" href="/">Своя партия</a></Header>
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

const root = createRoot(document.getElementById('root')!);
function render() {
  root.render(location.hash ? <Viewer key={location.hash}/> : <Host/>);
}
window.addEventListener('hashchange', render);
render();
