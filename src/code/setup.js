import { $id } from '../dom.js';
import { LOGOS } from './logos.js';
import { CODE_MODES, LANGS } from './core.js';

/* ---------- The setup chip: a language and a framework ----------
   One button names both; its pop-up is a dropdown list, each language and
   its frameworks below. The app bar has one (drawn by code.js, acted on by
   modes.js), and each side of the large tests another (code/compare.js), so
   they look and behave alike. The arrows, Home and End move through every
   row as one list. Choosing one closes it back onto the button, as do
   Escape, Tab out of it and a click elsewhere. */
const chips = [];

// Wires one chip: wrap holds its button and its pop-up
export function setupChip(wrap){
  const btn = wrap.querySelector('.setup-btn'), pop = wrap.querySelector('.setup-pop');
  const isOpen = () => !pop.hidden;
  const rows = () => [...pop.querySelectorAll('button:not(:disabled)')];
  function open(){
    pop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    pop.querySelector('[aria-pressed="true"]:not(:disabled)')?.focus();
  }
  function close(refocus){
    if (!isOpen()) return;
    pop.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    if (refocus) btn.focus();
  }
  btn.addEventListener('click', () => (isOpen() ? close(true) : open()));
  btn.addEventListener('keydown', e => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    open();
  });
  // The list redraws on a choice, so the button chosen may be gone, and its
  // focus with it: back onto the chip either way
  pop.addEventListener('click', e => {
    if (!e.target.closest('button')) return;
    close(false);
    btn.focus();
  });
  pop.addEventListener('keydown', e => {
    const list = rows(), i = list.indexOf(document.activeElement);
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: -1 }[e.key];
    if (to !== undefined){
      e.preventDefault();
      return list.at(to % list.length)?.focus();
    }
    if (e.key !== 'Escape') return;
    // Escape here closes the pop-up only: it must not also stop a run or close a dialog
    e.preventDefault(); e.stopPropagation();
    close(true);
  });
  // Tab out of it closes it. Safari gives a tapped or clicked button no focus,
  // so a tap on a row only blurs the one focused: focus going nowhere (the
  // body) is no reason to close, or the row's click would find it gone. A tap
  // or click outside closes it below.
  pop.addEventListener('focusout', () => setTimeout(() => {
    const to = document.activeElement;
    if (to && to !== document.body && !wrap.contains(to)) close(false);
  }));
  chips.push({ wrap, close });
  return close;
}
document.addEventListener('pointerdown', e => {
  for (const c of chips) if (!c.wrap.contains(e.target)) c.close(false);
});

/* What a chip shows. pick(l, f) says of each language l and framework f
   whether it is the one in force (pressed), the language's own (kept), and
   why it cannot be chosen (off: the title, or nothing when it can), or that
   it is not listed at all (hidden: a language with none listed goes too). */
export function drawChip(wrap, { lang, fw, pick }){
  const list = wrap.querySelector('.setup-list'), btn = wrap.querySelector('.setup-btn'), base = list.id || wrap.id;
  list.replaceChildren();
  for (const l of LANGS){
    const group = Object.assign(document.createElement('div'), { className: 'setup-group' });
    group.setAttribute('role', 'group');
    group.setAttribute('aria-labelledby', `${base}-${l.id}`);
    const head = Object.assign(document.createElement('span'), { className: 'setup-head', id: `${base}-${l.id}`, innerHTML: LOGOS[l.logo] || '' });
    head.append(l.label);
    group.append(head);
    for (const f of CODE_MODES[l.mode].frameworks){
      const { pressed, kept, off, hidden } = pick(l, f);
      if (hidden) continue;
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.lang = l.id; b.dataset.fw = f.id;
      b.setAttribute('aria-pressed', String(!!pressed));
      // The framework a language would open on, were it chosen by name alone
      if (kept) b.dataset.kept = '';
      b.disabled = !!off;
      b.title = off || `${l.label} with ${f.label}`;
      b.innerHTML = '<svg class="i tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
      b.prepend(f.label);
      group.append(b);
    }
    if (group.querySelector('button')) list.append(group);
  }
  // The chip shows the language by its logo and the framework by name; its
  // name and tooltip say both: "Python · pytest"
  Object.assign(btn.dataset, { lang: lang?.id ?? '', fw: fw?.id ?? '' });
  wrap.querySelector('.setup-logo').innerHTML = LOGOS[lang?.logo] || '';
  wrap.querySelector('.setup-fw').textContent = fw?.label ?? '';
  btn.setAttribute('aria-label', `${lang?.label} · ${fw?.label ?? ''}`);
  btn.title = `${lang?.label} · ${fw?.label ?? ''}`;
}

// The app bar's chip
export const closeSetup = setupChip($id('setupPop').parentElement);
// The chip leaves with the unit modes, and a lesson locks it
document.addEventListener('livetest:mode', () => closeSetup(false));
