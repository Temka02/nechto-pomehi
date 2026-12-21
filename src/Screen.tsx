import type { ReactNode } from 'react';
import { categories, durations, participantLabel, type Round } from './game.ts';

const icons = {
  sliders: <><path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/></>,
  die: <g transform="rotate(15 12 12)"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path strokeWidth="2.8" d="M8 8h0m4 4h0m4 4h0m0-8h0m-8 8h0"/></g>,
  arrow: <path d="M3 12h17M13 5l7 7-7 7"/>,
  person: <><circle cx="12" cy="7.5" r="3.5"/><path d="M5 20v-1a7 5 0 0 1 14 0v1"/></>,
  people: <><circle cx="9" cy="7.5" r="3.4"/><path d="M2 20v-1a7 5 0 0 1 14 0v1M16 4.3a3.3 3.3 0 0 1 0 6.4M18 14a5.8 5 0 0 1 4 5v1"/></>,
  time: <><circle cx="12" cy="12" r="9"/><path d="M12 6.8V12l3.8 2.4"/></>,
  cross: <path d="m6 6 12 12M18 6 6 18"/>,
  minus: <path d="M5 12h14"/>,
  plus: <path d="M5 12h14M12 5v14"/>,
  qr: <><path d="M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM14 14h3v3h-3v4m7-7v2m-3 5h3v-2"/></>,
  copy: <><rect width="13" height="13" x="8" y="8" rx="2"/><path d="M4 16H3V3h13v1"/></>,
};
export function Icon({ name }: { name: keyof typeof icons }) {
  return <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">{icons[name]}</svg>;
}

export function Header({ children }: { children: ReactNode }) {
  return (
    <header>
      <div className="shell head">
        <div className="brand">
          <img className="logo" src="/mark.svg" alt="" width="42" height="38"/>
          <span>Нечто. <b>Помехи</b></span>
        </div>
        {children}
      </div>
    </header>
  );
}

export function Sample({ theme }: { theme: string }) {
  return (
    <div className="sample" aria-hidden="true">
      <div className="plate">
        <img src={'/specimens/' + theme + '.png'} alt="" width="720" height="720"/>
        <svg viewBox="0 0 500 500" fill="none" stroke="currentColor" strokeWidth=".8">
          <circle cx="250" cy="250" r="194" opacity=".29"/>
          <circle cx="250" cy="250" r="183" strokeDasharray=".9 8.682" strokeWidth="7" opacity=".46"/>
          <circle cx="250" cy="250" r="149" strokeDasharray="3 7" opacity=".17"/>
          <path d="M18 250h88m288 0h88M250 19v88m0 286v88" opacity=".63"/>
          <path d="M71 178a193 193 0 0 1 61-81M368 403a193 193 0 0 0 65-88" stroke="var(--ink)" strokeWidth="2.6"/>
          <path d="M126 104h-21v21m269-21h21v21m-269 271h-21v-21m269 21h21v-21" opacity=".63"/>
          <path d="M240 250h20m-10-10v20" stroke="#fff" opacity=".57"/>
        </svg>
      </div>
    </div>
  );
}

export function CardScreen({ round, children }: { round: Round; children: ReactNode }) {
  const c = round.active;
  return (
    <main className="shell">
      <div className="board" data-theme={c.category}>
        <article>
          <Sample theme={c.category}/>
          <div className="body">
            <div aria-live="polite" aria-atomic="true">
              <div className="topic"><i/>{categories[c.category]}</div>
              <h1>{c.title}</h1>
              <p id="instruction">{c.text}</p>
              <div className="tags">
                <span><Icon name={c.participants === 'solo' ? 'person' : 'people'}/>{participantLabel(c)}</span>
                <span><Icon name="time"/>{durations[c.duration]}</span>
              </div>
            </div>
            <div className="actions">{children}</div>
          </div>
        </article>
      </div>
    </main>
  );
}

export function Counter({ round, onStep }: { round: Round; onStep?: (by: number) => void }) {
  if (!round.goal) return null;
  const ready = round.turns === round.goal;
  return (
    <div id="counter" className={ready ? 'ready' : ''}>
      <span role="status">{ready ? 'Пора сменить карту' : 'Ходы ' + round.turns + ' / ' + round.goal}</span>
      {onStep && <div>
        <button id="back" aria-label="Отменить ход" disabled={!round.turns} onClick={() => onStep(-1)}><Icon name="minus"/></button>
        <button id="advance" aria-label="Засчитать ход" disabled={ready} onClick={() => onStep(1)}>Ход <Icon name="plus"/></button>
      </div>}
    </div>
  );
}
