// Small stroke icons (no icon library needed).
const base = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };

export const IconLock = (p) => <svg {...base} width={14} height={14} {...p}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>;
export const IconShield = (p) => <svg {...base} {...p}><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M9 12l2 2 4-4" /></svg>;
export const IconChat = (p) => <svg {...base} {...p}><path d="M4 5h16v11H9l-5 4z" /></svg>;
export const IconPin = (p) => <svg {...base} {...p}><path d="M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z" /><circle cx="12" cy="9" r="2.5" /></svg>;
export const IconMenu = (p) => <svg {...base} width={16} height={16} {...p}><path d="M4 6h16M4 12h16M4 18h16" /></svg>;
export const IconX = (p) => <svg {...base} width={16} height={16} {...p}><path d="M6 6l12 12M18 6L6 18" /></svg>;
export const IconPhone = (p) => <svg {...base} {...p}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" /></svg>;
export const IconSpeaker = (p) => <svg {...base} width={18} height={18} {...p}><path d="M11 5L6 9H3v6h3l5 4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /></svg>;

// Weather pictures. These are the "secret button": tap 3x / hold 2s.
export function WeatherArt({ kind }) {
  const sun = (
    <g>
      <circle cx="50" cy="50" r="20" fill="#F2C94C" />
      <g stroke="#F2C94C" strokeWidth="6" strokeLinecap="round">
        <path d="M50 8v12M50 80v12M8 50h12M80 50h12M20 20l8 8M72 72l8 8M20 80l8-8M72 28l8-8" />
      </g>
    </g>
  );
  const cloud = (fill = '#ffffff') => (
    <path d="M30 78h44a16 16 0 0 0 0-32 22 22 0 0 0-42-4 18 18 0 0 0-2 36z" fill={fill} stroke="#b8c7cf" strokeWidth="2" />
  );
  return (
    <svg viewBox="0 0 100 100" width="104" height="104" aria-hidden="true">
      {kind === 'clear' && sun}
      {kind === 'partly' && (<><g transform="translate(-10,-12) scale(.9)">{sun}</g>{cloud()}</>)}
      {kind === 'cloudy' && cloud('#eef3f6')}
      {kind === 'fog' && (<>{cloud('#eef3f6')}<path d="M20 88h60M28 96h44" stroke="#9fb0b8" strokeWidth="4" strokeLinecap="round" /></>)}
      {kind === 'rain' && (<>{cloud('#e3ebf0')}<path d="M38 84l-4 10M52 84l-4 10M66 84l-4 10" stroke="#4a90c2" strokeWidth="4" strokeLinecap="round" /></>)}
      {kind === 'storm' && (<>{cloud('#d6dee3')}<path d="M52 80l-8 12h10l-6 10" stroke="#e3a21a" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></>)}
    </svg>
  );
}
