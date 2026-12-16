import { $id } from './dom.js';

/* ---------- The app bar's menu: New, the theme, a link, Test LiveTest and Reset ----------
   A menu button, as ARIA's pattern has it: Enter, Space or the arrows open it
   on an item, the arrows, Home and End move between its items, Escape closes
   it back onto the button, and Tab or a click elsewhere closes it. Choosing an
   item closes it too; what the item does is its own module's (picker.js's
   New, theme.js, share.js, main.js's Test LiveTest and Reset). An item not
   showing (New, but in the unit modes) is skipped.                         */
const btn = $id('menuBtn'), menu = $id('appMenu');
const items = () => [...menu.querySelectorAll('[role^="menuitem"]:not([disabled])')].filter(el => el.getClientRects().length);
const isOpen = () => !menu.hidden;

function open(at = 0){
  menu.hidden = false;
  btn.setAttribute('aria-expanded', 'true');
  const list = items();
  list.at(at)?.focus();
}
export function closeMenu(refocus){
  if (!isOpen()) return;
  menu.hidden = true;
  btn.setAttribute('aria-expanded', 'false');
  if (refocus) btn.focus();
}
function move(d){
  const list = items(), i = list.indexOf(document.activeElement);
  list[(i + d + list.length) % list.length]?.focus();
}

btn.addEventListener('click', () => (isOpen() ? closeMenu(true) : open()));
btn.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){
    e.preventDefault();
    open(e.key === 'ArrowUp' ? -1 : 0);
  }
});
menu.addEventListener('keydown', e => {
  const keys = { ArrowDown: () => move(1), ArrowUp: () => move(-1), Home: () => items()[0]?.focus(), End: () => items().at(-1)?.focus() };
  if (keys[e.key]){ e.preventDefault(); keys[e.key](); }
  else if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); closeMenu(true); }
  else if (e.key === 'Tab') closeMenu(false);
});
// An item chosen: its own listener has run, then the menu closes onto its button
menu.addEventListener('click', e => { if (e.target.closest('[role^="menuitem"]')) closeMenu(true); });
document.addEventListener('pointerdown', e => { if (!e.target.closest('.app-menu')) closeMenu(false); });
