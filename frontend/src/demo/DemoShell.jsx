// The hackathon demo: four tabs side by side. NOT part of the public site.
// All tabs stay mounted, so the receiver catches texts even while hidden.
import { useCallback, useState } from 'react';
import HerApp from '../her/HerApp.jsx';
import Receiver from './Receiver.jsx';
import Dashboard from '../staff/Dashboard.jsx';
import Stats from '../stats/Stats.jsx';

const TABS = [
  ['her', "Her phone"],
  ['rx', "Trusted person's phone"],
  ['staff', 'Service dashboard'],
  ['stats', 'Statistics'],
];

export default function DemoShell() {
  const [tab, setTab] = useState('her');
  const [unread, setUnread] = useState(false);
  const [herKey, setHerKey] = useState(0);
  const onNew = useCallback(() => setUnread(true), []);

  return (
    <div className="demo">
      <div className="demo-tabs">
        {TABS.map(([id, label]) => (
          <button key={id} className={`demo-tab ${tab === id ? 'on' : ''}`} onClick={() => { setTab(id); if (id === 'rx') setUnread(false); }}>
            {label}{id === 'rx' && unread && tab !== 'rx' && <span className="dot" />}
          </button>
        ))}
      </div>
      <div className="demo-hint">
        Prototype · Tap the weather icon 3× quickly to open help · Hold it 2 seconds to send the silent alert · Exit returns to the weather in this demo
      </div>

      <div className="phone" style={{ display: tab === 'her' ? 'block' : 'none' }}>
        {/* In the demo, Exit returns to the weather instead of leaving for Google */}
        <HerApp key={herKey} onExit={() => setHerKey((k) => k + 1)} />
      </div>
      <div className="phone" style={{ display: tab === 'rx' ? 'block' : 'none' }}>
        <Receiver onNew={onNew} />
      </div>
      <div className="demo-wide" style={{ display: tab === 'staff' ? 'block' : 'none' }}>
        <Dashboard />
      </div>
      <div className="demo-wide" style={{ display: tab === 'stats' ? 'block' : 'none' }}>
        {tab === 'stats' && <Stats />}
      </div>
    </div>
  );
}
