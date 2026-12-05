// Records sound or video and uploads a piece every 3 seconds, encrypted on the server.
// Nothing is saved on the phone: if the recording is cut off, the earlier pieces are already safe.
import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useLang } from '../i18n.js';

const CHUNK_MS = 3000;
const TYPES = {
  audio: ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'],
  video: ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'],
};

function pickMime(kind) {
  if (typeof MediaRecorder === 'undefined') return null;
  return TYPES[kind].find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
}

export default function Recorder({ onSaved }) {
  const { t } = useLang();
  const [kind, setKind] = useState('audio');
  const [state, setState] = useState('idle'); // idle | recording | finishing | saved | error
  const [error, setError] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [saved, setSaved] = useState(0);
  const [failedParts, setFailedParts] = useState(0);

  const rec = useRef(null);
  const stream = useRef(null);
  const evidenceId = useRef(null);
  const idx = useRef(0);
  const queue = useRef(Promise.resolve());
  const timer = useRef(null);

  const supported = typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

  useEffect(() => () => {
    clearInterval(timer.current);
    stream.current?.getTracks().forEach((tr) => tr.stop());
  }, []);

  async function start() {
    setError('');
    setSaved(0);
    setFailedParts(0);
    setSeconds(0);
    idx.current = 0;
    try {
      stream.current = await navigator.mediaDevices.getUserMedia(
        kind === 'audio' ? { audio: true } : { audio: true, video: { facingMode: 'environment' } },
      );
    } catch {
      setError(t('rec.denied'));
      setState('error');
      return;
    }
    const mime = pickMime(kind);
    const mr = new MediaRecorder(stream.current, mime ? { mimeType: mime } : undefined);
    const baseMime = (mr.mimeType || mime || (kind === 'audio' ? 'audio/webm' : 'video/webm')).split(';')[0];

    try {
      const { id } = await api.startEvidence(kind, baseMime);
      evidenceId.current = id;
    } catch (e) {
      stream.current.getTracks().forEach((tr) => tr.stop());
      setError(t(`err.${e.code}`));
      setState('error');
      return;
    }

    mr.ondataavailable = (e) => {
      if (!e.data || !e.data.size) return;
      const i = idx.current++;
      // upload in order, one at a time; a failed piece doesn't stop the rest
      queue.current = queue.current.then(() =>
        api.uploadChunk(evidenceId.current, i, e.data)
          .then(() => setSaved((n) => n + 1))
          .catch(() => setFailedParts((n) => n + 1)),
      );
    };
    mr.onstop = async () => {
      stream.current?.getTracks().forEach((tr) => tr.stop());
      setState('finishing');
      await queue.current;
      try {
        await api.finishEvidence(evidenceId.current);
        setState('saved');
        onSaved?.(evidenceId.current);
      } catch {
        setState('error');
        setError(t('rec.failed'));
      }
    };
    rec.current = mr;
    mr.start(CHUNK_MS);
    setState('recording');
    timer.current = setInterval(() => setSeconds((s) => s + 1), 1000);
  }

  function stop() {
    clearInterval(timer.current);
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop();
  }

  if (!supported) return <div className="note warn">{t('rec.unsupported')}</div>;

  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  const busy = state === 'recording' || state === 'finishing';

  return (
    <div className="rec">
      <div className="seg" role="group">
        {['audio', 'video'].map((k) => (
          <button key={k} type="button" className={kind === k ? 'on' : ''} disabled={busy} onClick={() => setKind(k)}>
            {t(`rec.${k}`)}
          </button>
        ))}
      </div>

      <div className={`rec-dot ${state === 'recording' ? '' : 'idle'}`} />
      <div className="rec-time">{mm}:{ss}</div>

      {busy && (
        <>
          <div className="sub" style={{ textAlign: 'center' }}>{t('rec.saving', { n: saved })}</div>
          <div className="progress"><div style={{ width: `${Math.min(100, (saved / Math.max(1, idx.current)) * 100)}%` }} /></div>
        </>
      )}
      {state === 'saved' && <div className="note ok">{t('rec.saved')}</div>}
      {failedParts > 0 && <div className="note warn">{t('rec.failed')}</div>}
      {error && <div className="error">{error}</div>}

      {state === 'recording' ? (
        <button type="button" className="big-btn" style={{ background: 'var(--danger)', color: '#fff' }} onClick={stop}>{t('rec.stop')}</button>
      ) : (
        <button type="button" className="big-btn" disabled={state === 'finishing'} onClick={start}>{t('rec.start')}</button>
      )}
      <div className="sub" style={{ fontSize: 12, textAlign: 'center' }}>{t('rec.keepOpen')}</div>
    </div>
  );
}
