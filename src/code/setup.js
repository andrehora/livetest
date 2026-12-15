import { $id } from '../dom.js';

/* ---------- Unit mode's setup chip: the language and framework ----------
   One button names both; its pop-up is a dropdown list, each language and
   its frameworks below (drawn by code.js, acted on by modes.js). The arrows,
   Home and End move through every row as one list. Choosing one closes it
   back onto the button, as do Escape, Tab out of it and a click elsewhere. */
const btn = $id('setupBtn'), pop = $id('setupPop');
const isOpen = () => !pop.hidden;
const rows = () => [...pop.querySelectorAll('button:not(:disabled)')];

function open(){
  pop.hidden = false;
  btn.setAttribute('aria-expanded', 'true');
  pop.querySelector('[aria-pressed="true"]:not(:disabled)')?.focus();
}
export function closeSetup(refocus){
  if (!isOpen()) return;
  pop.hidden = true;
  btn.setAttribute('aria-expanded', 'false');
  if (refocus) btn.focus();
}

btn.addEventListener('click', () => (isOpen() ? closeSetup(true) : open()));
btn.addEventListener('keydown', e => {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  e.preventDefault();
  open();
});
// The switches redraw on a choice, so the button chosen may be gone, and its
// focus with it: back onto the chip either way
pop.addEventListener('click', e => {
  if (!e.target.closest('button')) return;
  closeSetup(false);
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
  // Escape here closes the pop-up only: it must not also stop a run
  e.preventDefault(); e.stopPropagation();
  closeSetup(true);
});
// Tab out of it closes it. Safari gives a tapped or clicked button no focus,
// so a tap on a row only blurs the one focused: focus going nowhere (the
// body) is no reason to close, or the row's click would find it gone. A tap
// or click outside closes it below.
pop.addEventListener('focusout', () => setTimeout(() => {
  const to = document.activeElement;
  if (to && to !== document.body && !to.closest('.code-switches')) closeSetup(false);
}));
document.addEventListener('pointerdown', e => { if (!e.target.closest('.code-switches')) closeSetup(false); });
// The chip leaves with the unit modes, and a lesson locks it
document.addEventListener('livetest:mode', () => closeSetup(false));
