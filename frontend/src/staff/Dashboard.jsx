// Service dashboard: staff of one service see only reports sent to them. English only (staff tool).
import { useCallback, useEffect, useState } from 'react';
import { staffApi, formatCode } from '../api.js';

const STATUSES = ['received', 'in_review', 'referred', 'closed'];
const STATUS_LABEL = { received: 'Received', in_review: 'In review', referred: 'Referred', closed: 'Closed' };
const HELP = { legal: 'Legal help', health: 'Health care', counselling: 'Someone to talk to', shelter: 'Safe place to stay' };
const VIOLENCE = { physical: 'Physical', sexual: 'Sexual', emotional: 'Emotional', economic: 'Money / control', other: 'Other' };
const WHEN = { today: 'Today', this_week: 'This week', earlier: 'Before that' };

function ago(iso) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 1440) return `${Math.round(mins / 60)} h ago`;
  return new Date(iso).toLocaleDateString('en-GB');
}

function Login({ onDone }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    setError('');
    try {
      onDone(await staffApi.login(email, password));
    } catch (err) {
      setError(err.code === 'invalid_login' ? 'Wrong email or password.' : 'Could not log in. Check the connection.');
    }
  }
  return (
    <form className="staff" style={{ maxWidth: 380, margin: '30px auto' }} onSubmit={submit}>
      <h2>Service dashboard</h2>
      <p className="muted">Anonymous reports · staff only</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
        <label>Email<input className="s-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required /></label>
        <label>Password<input className="s-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></label>
        {error && <div style={{ color: '#a1271d' }}>{error}</div>}
        <button className="s-btn" type="submit">Log in</button>
      </div>
    </form>
  );
}

function Evidence({ item }) {
  const [url, setUrl] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => () => url && URL.revokeObjectURL(url), [url]);
  async function load() {
    try {
      const blob = await staffApi.evidence(item.id);
      setUrl(URL.createObjectURL(blob));
    } catch {
      setError('Could not load the recording.');
    }
  }
  if (url) return item.mediaType === 'video'
    ? <video src={url} controls style={{ width: '100%', borderRadius: 8 }} />
    : <audio src={url} controls style={{ width: '100%' }} />;
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      <button className="s-btn light" onClick={load}>▶ Play {item.mediaType} ({item.chunks} parts)</button>
      {!item.finished && <span className="tag">cut off</span>}
      {error && <span style={{ color: '#a1271d' }}>{error}</span>}
    </div>
  );
}

function Replies({ report, onSent }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function send() {
    setBusy(true);
    setError('');
    try {
      const reply = await staffApi.reply(report.id, text);
      setText('');
      onSent(reply);
    } catch {
      setError('Could not send the reply.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div><b>Reply to her</b> <span className="muted">She reads it under More → Check a reply, with her code. Keep it neutral: no mention of violence, legal aid or police, and no personal details. Someone may be reading over her shoulder.</span></div>
      {report.replies.map((x) => (
        <div key={x.id} className={x.readAt ? 'callable' : 'rep-wait'}>
          {x.readAt
            ? <>✓ Read by her {new Date(x.readAt).toLocaleString('en-GB')} · text deleted</>
            : <>↩ {x.text} <span className="muted">· waiting for her</span></>}
        </div>
      ))}
      <textarea className="s-input" rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)}
        placeholder="e.g. Your appointment: Lideta office, Tuesday 10:00. Ask for Selam and say your code." />
      {error && <div style={{ color: '#a1271d' }}>{error}</div>}
      <div><button className="s-btn" disabled={busy || !text.trim()} onClick={send}>Send reply</button></div>
    </div>
  );
}

// `waiting` = unread replies, from the list (refreshed every 10 s). When she reads a reply it
// drops, and the open report reloads once, so staff see "Read by her" without clicking again.
function Detail({ id, waiting, onStatus }) {
  const [r, setR] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    staffApi.report(id).then(setR).catch(() => setError('Could not open this report.'));
  }, [id, waiting]);

  async function change(status) {
    await staffApi.setStatus(id, status);
    setR((x) => ({ ...x, status }));
    onStatus(id, status);
  }

  if (error) return <div className="detail">{error}</div>;
  if (!r) return <div className="detail muted">Loading…</div>;
  return (
    <div className="detail">
      <div className="toolbar">
        <div>
          <div className="muted">Case code (she may read this to you)</div>
          <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: 2 }}>{formatCode(r.caseCode)}</div>
        </div>
        <label className="muted">Status{' '}
          <select className="s-input" style={{ width: 'auto' }} value={r.status} onChange={(e) => change(e.target.value)}>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </label>
      </div>
      {r.isEmergency && <div className="dnc">EMERGENCY · she said she is in danger</div>}
      {r.contact.safeToCall
        ? <div className="callable"><b>Safe to call:</b> {r.contact.phone}{r.contact.note && <div>{r.contact.note}</div>}</div>
        : <div className="dnc">DO NOT CALL · she will call you and give the code</div>}
      <dl className="kv">
        <dt>Help needed</dt><dd>{HELP[r.helpType] || '—'}</dd>
        <dt>What happened</dt><dd>{VIOLENCE[r.violenceType] || '—'}</dd>
        <dt>When</dt><dd>{WHEN[r.when] || r.occurredOn || '—'}</dd>
        <dt>Region</dt><dd>{r.region || '—'}</dd>
        <dt>Sent to</dt><dd>{r.serviceName || 'No specific service'}</dd>
        <dt>Received</dt><dd>{new Date(r.createdAt).toLocaleString('en-GB')}</dd>
      </dl>
      <div>
        <div className="muted">Her words</div>
        <div style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{r.description || '—'}</div>
      </div>
      <Replies report={r} onSent={(reply) => { setR((x) => ({ ...x, replies: [...x.replies, reply] })); onStatus(id, r.status, 1); }} />
      {r.evidence.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="muted">Recordings</div>
          {r.evidence.map((e) => <Evidence key={e.id} item={e} />)}
        </div>
      )}
      <div className="muted" style={{ fontSize: 12 }}>Opening this report, finding it by code, replying, changing its status and playing recordings are logged.</div>
    </div>
  );
}

export default function Dashboard() {
  const [me, setMe] = useState(null);
  const [checking, setChecking] = useState(true);
  const [list, setList] = useState([]);
  const [filter, setFilter] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [code, setCode] = useState('');
  const [selected, setSelected] = useState(null);
  const [searchError, setSearchError] = useState('');

  useEffect(() => {
    if (!staffApi.token()) { setChecking(false); return; }
    staffApi.me().then(setMe).catch(() => {}).finally(() => setChecking(false));
  }, []);

  const load = useCallback(() => {
    staffApi.reports({ status: filter, code })
      .then((rows) => {
        setList(rows);
        setSearchError(code && rows.length === 0 ? 'No report with this code for your service.' : '');
        if (code && rows.length === 1) setSelected(rows[0].id);
      })
      .catch((e) => {
        if (e.status === 401) setMe(null);
        else if (e.code === 'invalid_case_code') setSearchError('The code has 6 numbers.');
      });
  }, [filter, code]);

  const find = (e) => {
    e.preventDefault();
    setCode(codeInput.replace(/\D/g, ''));
  };
  const showAll = () => { setCodeInput(''); setCode(''); setSearchError(''); };

  useEffect(() => {
    if (!me) return undefined;
    load();
    const id = setInterval(load, 10000); // new reports appear within 10 seconds
    return () => clearInterval(id);
  }, [me, load]);

  if (checking) return null;
  if (!me) return <Login onDone={setMe} />;

  return (
    <div className="staff">
      <div className="toolbar">
        <div>
          <h2>{me.serviceName || 'All services (admin)'}</h2>
          <div className="muted">Anonymous reports · signed in as {me.email}</div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <select className="s-input" style={{ width: 'auto' }} value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
          <button className="s-btn light" onClick={load}>Refresh</button>
          <button className="s-btn light" onClick={async () => { await staffApi.logout(); setMe(null); }}>Log out</button>
        </div>
      </div>
      <form className="toolbar" style={{ marginTop: 12, justifyContent: 'flex-start' }} onSubmit={find}>
        <input className="s-input" style={{ maxWidth: 320 }} inputMode="numeric" autoComplete="off"
          placeholder="She says her code, e.g. 218 664" value={codeInput} onChange={(e) => setCodeInput(e.target.value)} />
        <button className="s-btn" type="submit">Find report</button>
        {code && <button className="s-btn light" type="button" onClick={showAll}>Show all</button>}
        {searchError && <span style={{ color: '#a1271d' }}>{searchError}</span>}
      </form>
      <div className="staff-grid">
        <div className="staff-list">
          {list.length === 0 && <div className="muted">No reports yet.</div>}
          {list.map((r) => (
            <button key={r.id} className={`case ${selected === r.id ? 'on' : ''}`} onClick={() => setSelected(r.id)}>
              <div className="case-top">
                <span>{formatCode(r.caseCode)}</span>
                <span className="muted" style={{ fontWeight: 400 }}>{ago(r.createdAt)}</span>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {r.isEmergency && <span className="tag red">Emergency</span>}
                <span className={`tag ${r.status === 'received' ? 'green' : ''}`}>{STATUS_LABEL[r.status]}</span>
                {r.helpType && <span className="tag">{HELP[r.helpType]}</span>}
                {r.region && <span className="tag">{r.region}</span>}
                {!r.safeToCall && <span className="tag red">Do not call</span>}
                {r.evidenceCount > 0 && <span className="tag">🎙 {r.evidenceCount}</span>}
                {r.repliesWaiting > 0 && <span className="tag">↩ reply waiting</span>}
              </div>
            </button>
          ))}
        </div>
        {selected
          ? <Detail key={selected} id={selected} waiting={list.find((x) => x.id === selected)?.repliesWaiting ?? 0} onStatus={(id, status, newReplies = 0) => setList((l) => l.map((x) => (x.id === id ? { ...x, status, repliesWaiting: (x.repliesWaiting || 0) + newReplies } : x)))} />
          : <div className="detail muted">Choose a report.</div>}
      </div>
    </div>
  );
}
