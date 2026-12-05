// "Trusted person's phone": shows the texts her trusted people received.
// In real life this is just the SMS app on their phone; here it listens for the demo event.
import { useEffect, useState } from 'react';

function linkify(text) {
  const parts = text.split(/(https?:\/\/\S+)/g);
  return parts.map((p, i) => (p.startsWith('http') ? <a key={i} href={p} target="_blank" rel="noreferrer">{p}</a> : p));
}

export default function Receiver({ onNew }) {
  const [items, setItems] = useState([]);

  useEffect(() => {
    const onSms = (e) => {
      const { sentAt, messages } = e.detail;
      setItems((list) => [...list, ...messages.map((m, i) => ({ id: `${sentAt}-${i}`, sentAt, ...m }))]);
      onNew?.();
    };
    window.addEventListener('demo:sms', onSms);
    return () => window.removeEventListener('demo:sms', onSms);
  }, [onNew]);

  const latest = items[items.length - 1];
  const people = [...new Set(items.map((m) => m.label))];

  return (
    <div className="rx">
      {latest && (
        <div className="rx-banner">
          <b>Messages · now</b>
          <div>{latest.text.slice(0, 90)}{latest.text.length > 90 ? '…' : ''}</div>
        </div>
      )}
      <div className="rx-head">
        <div className="rx-av" />
        <div style={{ fontWeight: 600 }}>Alert service</div>
        <div style={{ fontSize: 12, color: '#777' }}>
          {people.length ? `Received by: ${people.join(', ')}` : 'Text message'}
        </div>
      </div>
      <div className="rx-body">
        {items.length === 0 && (
          <div className="rx-empty">
            No messages yet.<br />On <b>Her phone</b>, add a trusted person (More → Trusted person), then go back to the weather and <b>hold the weather icon for 2 seconds</b>.
          </div>
        )}
        {items.map((m) => (
          <div key={m.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="rx-time">
              {new Date(m.sentAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · to {m.label}
            </div>
            <div className="rx-bubble">{linkify(m.text)}</div>
            <div className="rx-actions">
              <a href="#call" onClick={(e) => e.preventDefault()}>Call her</a>
              {/maps\.google/.test(m.text) && <a href={m.text.match(/https?:\/\/\S+/)[0]} target="_blank" rel="noreferrer">Open map</a>}
              {/991/.test(m.text) && <a href="tel:991">Call 991</a>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
