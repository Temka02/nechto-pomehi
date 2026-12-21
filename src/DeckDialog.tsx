import { useLayoutEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { categories, cards, cardCount, topics, playerCounts, type Game, type Options } from './game.ts';
import { messages, type Broadcast } from './room.ts';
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
  game: Game;
  broadcast: Broadcast | null;
  onClose: () => void;
  onStart: (options: Options) => void;
  onShare: () => void;
  onStop: () => void;
};

export function DeckDialog({ game, broadcast, onClose, onStart, onShare, onStop }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [invite, setInvite] = useState(false);
  const [enabled, setEnabled] = useState(game.options.enabled);
  const [frequency, setFrequency] = useState(game.options.frequency);
  const [size, setSize] = useState(game.options.size);
  const count = cards.filter(c => enabled.includes(c.category)).length;
  useLayoutEffect(() => {
    const modal = dialog.current!;
    const opener = document.activeElement;
    modal.showModal();
    return () => {
      modal.close();
      if (opener instanceof HTMLButtonElement) opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog ref={dialog} aria-labelledby="settingTitle" onCancel={onClose} onClick={event => {
      if (event.target !== event.currentTarget) return;
      const r = event.currentTarget.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) onClose();
    }}>
      <div className="dialogHead">
        <h2 id="settingTitle">{invite ? 'Показ для игроков' : 'Колода'}</h2>
        <button className="close" aria-label="Закрыть" onClick={onClose}><Icon name="cross"/></button>
      </div>
      {invite && broadcast ? <>
        <div className="dialogContent invite">
          {broadcast.status === 'live' ? <Invite url={broadcast.url}/> : <p role="status">{messages[broadcast.status]}</p>}
        </div>
        <div className="dialogFoot">
          <button className="outline" onClick={() => { onStop(); setInvite(false); }}>
            {broadcast.status === 'connecting' ? 'Отменить' :
              broadcast.status === 'error' || broadcast.status === 'expired' ? 'Вернуться к колоде' : 'Завершить показ'}
          </button>
        </div>
      </> : <>
        <div className="dialogContent">
          <button className="share outline" onClick={() => {
            if (!broadcast) onShare();
            setInvite(true);
          }}>
            <Icon name="qr"/>{broadcast ? 'Показ для игроков' : 'Подключить зрителей'}
          </button>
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
          <p className="hint">В запасе {cardCount(game.left.length)}. {broadcast
            ? 'Новая партия завершит показ по текущей ссылке.' : 'Настройки применятся в новой партии.'}</p>
        </div>
        <div className="dialogFoot">
          <button className="hot" disabled={!count} onClick={() => onStart({ enabled, frequency, size })}>
            {count ? 'Новая партия · ' + cardCount(count) : 'Выберите хотя бы одну тему'}
          </button>
        </div>
      </>}
    </dialog>
  );
}
