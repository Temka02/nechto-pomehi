import { useEffect, useRef, useState } from 'react';
import { Dialog } from './Dialog.tsx';
import { invitationHash } from './room.ts';

const wrongCode = 'Это не код игры. Наведите камеру на QR-код ведущего.';
const unavailable = 'Камера недоступна. Откройте ссылку от ведущего или вставьте её ниже.';

export function ScanDialog({ onClose }: { onClose: () => void }) {
  const preview = useRef<HTMLVideoElement>(null);
  const [hint, setHint] = useState('Разрешите доступ к камере для сканирования кода.');
  const [fallback, setFallback] = useState(false);
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    const video = preview.current!;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    let stopped = false;

    function stop() {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach(track => track.stop());
      video.srcObject = null;
    }
    function failed(message: string) {
      if (stopped) return;
      stop();
      setHint(message);
      setFallback(true);
    }

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) return failed(unavailable);
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } }, audio: false,
      });
      if (stopped) return stop();
      stream.getVideoTracks()[0].addEventListener('ended', () => failed(unavailable), { once: true });
      video.srcObject = stream;
      await video.play();
      if (stopped) return;
      setHint('Наведите камеру на QR-код ведущего.');
      const { default: decode } = await import('jsqr');
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) return failed(unavailable);

      const scan = () => {
        if (stopped) return;
        const { videoWidth: w, videoHeight: h } = video;
        const side = Math.min(w, h);
        if (side && video.readyState >= 2) {
          const size = Math.min(side, 576);
          if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
          context.drawImage(video, (w - side) / 2, (h - side) / 2, side, side, 0, 0, size, size);
          const pixels = context.getImageData(0, 0, size, size);
          const code = decode(pixels.data, size, size, { inversionAttempts: 'dontInvert' });
          if (code) {
            const hash = invitationHash(code.data, location.origin);
            if (hash) {
              stop();
              location.hash = hash;
              return;
            }
            setHint(wrongCode);
          }
        }
        timer = window.setTimeout(scan, 180);
      };
      scan();
    }

    void start().catch(error => failed(error?.name === 'NotAllowedError'
      ? 'Нет доступа к камере. Разрешите его в браузере или вставьте ссылку от ведущего.'
      : unavailable));
    function hide() {
      if (!stopped && document.hidden && stream) {
        stop();
        onClose();
      }
    }
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', stop);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', stop);
      stop();
    };
  }, [onClose]);

  return <Dialog title="Подключиться к игре" onClose={onClose}>
    <div className="dialogContent scanner">
      {!fallback && <div className="finder">
        <video ref={preview} autoPlay playsInline muted aria-label="Камера для QR-кода"/>
      </div>}
      <p role="status">{hint}</p>
      {fallback && <form noValidate onSubmit={event => {
        event.preventDefault();
        const text = new FormData(event.currentTarget).get('link');
        const hash = invitationHash(String(text).trim(), location.origin);
        if (hash) location.hash = hash;
        else setInvalid(true);
      }}>
        <input name="link" aria-label="Ссылка на игру" placeholder="Ссылка на игру" inputMode="url"
          autoComplete="off" required aria-invalid={invalid} onChange={() => setInvalid(false)}/>
        {invalid && <span role="alert">Проверьте ссылку на игру.</span>}
        <button className="hot" type="submit">Подключиться</button>
      </form>}
    </div>
  </Dialog>;
}
