// Accessibility helpers: read aloud (text-to-speech), voice typing (speech-to-text), vibration.
// All use what is built into the phone's browser: no extra service, no key.

const VOICE_LANG = { am: 'am-ET', en: 'en-GB', om: 'om-ET', ti: 'ti-ET' };

function loadVoices() {
  const synth = window.speechSynthesis;
  if (!synth) return Promise.resolve([]);
  const now = synth.getVoices();
  if (now.length) return Promise.resolve(now);
  // Chrome loads the voice list a moment after the page opens
  return new Promise((resolve) => {
    const done = () => resolve(synth.getVoices());
    synth.addEventListener?.('voiceschanged', done, { once: true });
    setTimeout(done, 1200);
  });
}

// Reads text aloud. Returns 'ok', 'no-voice' (phone has no voice for this language) or 'unsupported'.
export async function speak(text, lang) {
  const synth = window.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return 'unsupported';
  const tag = VOICE_LANG[lang] || 'en-GB';
  const voices = await loadVoices();
  const voice = voices.find((v) => v.lang?.toLowerCase().startsWith(tag.slice(0, 2)));
  // Reading Amharic letters with an English voice is useless, so say so instead.
  if (!voice && lang !== 'en') return 'no-voice';
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = tag;
  if (voice) u.voice = voice;
  u.rate = 0.9;
  synth.speak(u);
  return 'ok';
}

export function stopSpeaking() {
  try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
}

export function isSpeaking() {
  return !!window.speechSynthesis?.speaking;
}

// Voice typing. Returns null if the browser can't do it.
// Note: in Chrome the audio is processed by the browser's speech service (Google).
export function voiceTyping(lang, { onText, onEnd, onError }) {
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Rec) return null;
  const rec = new Rec();
  rec.lang = lang === 'am' ? 'am-ET' : 'en-US';
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.continuous = false;
  rec.onresult = (e) => {
    const text = Array.from(e.results).map((r) => r[0].transcript).join(' ').trim();
    if (text) onText(text);
  };
  rec.onerror = (e) => onError?.(e.error);
  rec.onend = () => onEnd?.();
  rec.start();
  return rec;
}

export const canVoiceType = () => !!(window.SpeechRecognition || window.webkitSpeechRecognition);

// Buzz patterns: short = "I felt your hold", double = "sent".
export function buzz(kind) {
  if (!navigator.vibrate) return;
  if (kind === 'hold') navigator.vibrate(30);
  if (kind === 'sent') navigator.vibrate([80, 100, 80]);
}
