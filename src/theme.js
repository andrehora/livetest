import { $id } from './dom.js';

/* ---------- Theme: light or dark ----------
   The colours are app.css's, three times over: light, dark where the system
   prefers it, and data-theme on <html> to choose either whatever the system
   says. The app bar's switch shows both, pressed on the one showing: the
   system's until you choose, then yours, which is kept (Reset keeps it).
   theme-boot.js applies the stored one before the first paint; this module
   only changes it.                                                        */
export const THEME = 'live-test-runner:theme';
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const choices = $id('theme').querySelectorAll('[data-theme-choice]');

// The theme showing: the one chosen, or else the system's
export const theme = () => {
  const t = document.documentElement.dataset.theme;
  return t === 'light' || t === 'dark' ? t : systemDark.matches ? 'dark' : 'light';
};

function paint(){
  const t = theme();
  for (const b of choices) b.setAttribute('aria-pressed', String(b.dataset.themeChoice === t));
}

export function setTheme(t){
  if (t !== 'light' && t !== 'dark') return;
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem(THEME, t); } catch {}
  paint();
}

for (const b of choices) b.addEventListener('click', () => setTheme(b.dataset.themeChoice));
// Not chosen yet, the switch follows the system as it changes
systemDark.addEventListener?.('change', paint);
paint();
