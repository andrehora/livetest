import { $id } from './dom.js';

/* ---------- Theme: light or dark ----------
   The colours are app.css's, three times over: light, dark where the system
   prefers it, and data-theme on <html> to choose either whatever the system
   says. The app bar's menu has one switch, Dark theme, checked while dark
   shows: the system's until you choose, then yours, which is kept (Reset keeps it).
   theme-boot.js applies the stored one before the first paint; this module
   only changes it.                                                        */
export const THEME = 'live-test-runner:theme';
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const toggle = $id('theme');

// The theme showing: the one chosen, or else the system's
export const theme = () => {
  const t = document.documentElement.dataset.theme;
  return t === 'light' || t === 'dark' ? t : systemDark.matches ? 'dark' : 'light';
};

function paint(){
  const t = theme();
  toggle.setAttribute('aria-checked', String(t === 'dark'));
}

export function setTheme(t){
  if (t !== 'light' && t !== 'dark') return;
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem(THEME, t); } catch {}
  paint();
}

toggle.addEventListener('click', () => setTheme(theme() === 'dark' ? 'light' : 'dark'));
// Not chosen yet, the switch follows the system as it changes
systemDark.addEventListener?.('change', paint);
paint();
