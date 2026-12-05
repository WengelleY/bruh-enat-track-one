import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LangContext, translator, LANGUAGES } from './i18n.js';
import HerApp from './her/HerApp.jsx';
import DemoShell from './demo/DemoShell.jsx';
import Dashboard from './staff/Dashboard.jsx';
import Stats from './stats/Stats.jsx';
import './styles.css';

const LANG_KEY = 'weather_lang';

function readLang() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (LANGUAGES.some((l) => l.code === saved)) return saved;
  } catch { /* storage blocked */ }
  return 'am';
}

function App() {
  const [lang, setLangState] = useState(readLang);
  const value = useMemo(() => ({
    lang,
    t: translator(lang),
    setLang: (l) => {
      setLangState(l);
      try { localStorage.setItem(LANG_KEY, l); } catch { /* ignore */ }
    },
  }), [lang]);

  // Paths:  /        her site (weather disguise)  ← the only public page
  //         /demo    four-tab hackathon demo
  //         /staff   service dashboard
  //         /stats   statistics
  const path = window.location.pathname.replace(/\/+$/, '');
  let page;
  if (path === '/demo') page = <DemoShell />;
  else if (path === '/staff') page = <div className="demo"><div className="demo-wide"><Dashboard /></div></div>;
  else if (path === '/stats') page = <div className="demo"><div className="demo-wide"><Stats /></div></div>;
  else page = <HerApp />;

  document.documentElement.lang = path === '/staff' || path === '/stats' ? 'en' : lang;
  return <LangContext.Provider value={value}>{page}</LangContext.Provider>;
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
