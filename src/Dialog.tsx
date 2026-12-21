import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Icon } from './Screen.tsx';

type Props = { title: string; onClose: () => void; children: ReactNode };

export function Dialog({ title, onClose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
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
    <dialog ref={dialog} aria-labelledby="dialogTitle" onCancel={onClose} onClick={event => {
      if (event.target !== event.currentTarget) return;
      const r = event.currentTarget.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) onClose();
    }}>
      <div className="dialogHead">
        <h2 id="dialogTitle">{title}</h2>
        <button className="close" aria-label="Закрыть" onClick={onClose}><Icon name="cross"/></button>
      </div>
      {children}
    </dialog>
  );
}
