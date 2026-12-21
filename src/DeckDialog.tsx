import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { categories, defaults, cards, cardCount, topics, playerCounts, type Game, type Options } from './game.ts';
import { messages, type Broadcast } from './room.ts';
import { Dialog } from './Dialog.tsx';
import { Icon } from './Screen.tsx';

const hints = {
  channel: 'Смотрите на одного, говорите с другим.',
  speech: 'Всего три слова до смены карты.',
  bluff: 'Защититесь доводом обвинителя.',
  acting: 'Вы робот на экзамене по человечности.',
  gesture: 'Сосед озвучивает ваши жесты.',
  ritual: 'Передайте карту с тайным сигналом.',
};

function Invite({ url }: { url: string }) {
  const [copied, setCopied] = useState<'ready' | 'done' | 'manual'>('ready');
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied('done');
    } catch {
      setCopied('manual');
    }
  }
  return <>
    <QRCodeSVG value={url} size={256} level="M" marginSize={4} title="Ссылка на текущую партию"/>
    <p>Наведите камеру телефона на код. Игроки увидят текущее задание. Управление останется у вас.</p>
    {copied === 'manual'
      ? <input aria-label="Ссылка для зрителей" readOnly value={url} onFocus={e => e.target.select()} autoFocus/>
      : <button className="outline" onClick={copy}><Icon name="copy"/>{copied === 'done' ? 'Ссылка скопирована' : 'Скопировать ссылку'}</button>}
  </>;
}

type Props = {
  onClose: () => void;
  onStart: (options: Options) => void;
  current?: {
    game: Game;
    broadcast: Broadcast | null;
    onShare: () => void;
    onStop: () => void;
    onExit: () => void;
  };
};

export function DeckDialog({ current, onClose, onStart }: Props) {
  const [view, setView] = useState<'deck' | 'invite' | 'exit'>('deck');
  const options = current?.game.options ?? defaults;
  const [enabled, setEnabled] = useState(options.enabled);
  const [frequency, setFrequency] = useState(options.frequency);
  const [size, setSize] = useState(options.size);
  const count = cards.filter(c => enabled.includes(c.category)).length;
  const broadcast = current?.broadcast;

  if (view === 'invite' && current && broadcast) {
    return <Dialog title="Показ для игроков" onClose={onClose}>
      <div className="dialogContent invite">
        {broadcast.status === 'live' ? <Invite url={broadcast.url}/> : <p role="status">{messages[broadcast.status]}</p>}
      </div>
      <div className="dialogFoot">
        <button className="outline" onClick={() => { current.onStop(); setView('deck'); }}>
          {broadcast.status === 'connecting' ? 'Отменить' :
            broadcast.status === 'error' || broadcast.status === 'expired' ? 'Вернуться к колоде' : 'Завершить показ'}
        </button>
      </div>
    </Dialog>;
  }

  if (view === 'exit' && current) {
    return <Dialog title="Выйти в меню?" onClose={onClose}>
      <div className="dialogContent">
        <p>Текущая партия завершится.{broadcast && ' Показ для игроков остановится.'} Вернуться к этой колоде уже не получится.</p>
      </div>
      <div className="dialogFoot">
        <button className="hot" onClick={current.onExit}>Завершить игру</button>
      </div>
    </Dialog>;
  }

  return <Dialog title={current ? 'Колода' : 'Создать игру'} onClose={onClose}>
    <div className="dialogContent">
      {current && <button className="share outline" onClick={() => {
        if (!broadcast) current.onShare();
        setView('invite');
      }}>
        <Icon name="qr"/>{broadcast ? 'Показ для игроков' : 'Подключить зрителей'}
      </button>}
      {topics.map(key =>
        <label key={key} className="choice">
          <input type="checkbox" value={key} checked={enabled.includes(key)}
            onChange={event => setEnabled(event.target.checked ? [...enabled, key] : enabled.filter(k => k !== key))}/>
          <span>{categories[key]}<small>{hints[key]}</small></span>
          <span className="amount">{cards.filter(c => c.category === key).length}</span>
        </label>
      )}
      <div className="row frequency">
        <label htmlFor="freq">Счётчик ходов</label>
        <select id="freq" value={frequency} onChange={e => setFrequency(e.target.value as Options['frequency'])}>
          <option value="0">Выключен</option><option value="round">Один круг</option>
          <option value="3">Три хода</option><option value="5">Пять ходов</option>
        </select>
      </div>
      {frequency === 'round' && <div className="row">
        <label htmlFor="players">Игроки</label>
        <select id="players" value={size} onChange={e => setSize(Number(e.target.value))}>
          {playerCounts.map(n => <option key={n}>{n}</option>)}
        </select>
      </div>}
      {current ? <>
        <p className="hint">В запасе {cardCount(current.game.left.length)}. {broadcast
          ? 'Новая партия завершит показ по текущей ссылке.' : 'Настройки применятся в новой партии.'}</p>
        <button className="exit" onClick={() => setView('exit')}>Выйти в меню</button>
      </> : <p className="hint">После запуска можно показать друзьям QR-код через «Колода» → «Подключить зрителей».</p>}
    </div>
    <div className="dialogFoot">
      <button className="hot" disabled={!count} onClick={() => onStart({ enabled, frequency, size })}>
        {count ? (current ? 'Новая партия' : 'Начать игру') + ' · ' + cardCount(count) : 'Выберите хотя бы одну тему'}
      </button>
    </div>
  </Dialog>;
}
