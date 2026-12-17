import { $id } from './dom.js';

/* ---------- Menus: the app bar's, and the Tests panel's ----------
   A menu button, as ARIA's pattern has it: Enter, Space or the arrows open it
   on an item, the arrows (← and → too, for the Tests panel's, which is a
   table), Home and End move between its items, Escape closes
   it back onto the button, and Tab or a click elsewhere closes it. Choosing an
   item closes it too; what the item does is its own module's. An item not
   showing (New, but in the unit modes) is skipped. `menuButton` makes one;
   the app bar's (New, the theme, a link, Test LiveTest and Reset) is made
   here, the Tests panel's (Import, Test, Check's and Fixture's kinds, …) by
   code/complete.js.                                                        */
export function menuButton(btn, menu){
  const items = () => [...menu.querySelectorAll('[role^="menuitem"]:not([disabled])')].filter(el => el.getClientRects().length);
  const isOpen = () => !menu.hidden;
  const open = (at = 0) => {
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    items().at(at)?.focus();
  };
  const close = refocus => {
    if (!isOpen()) return;
    menu.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    if (refocus) btn.focus();
  };
  const move = d => {
    const list = items(), i = list.indexOf(document.activeElement);
    list[(i + d + list.length) % list.length]?.focus();
  };
  btn.addEventListener('click', () => (isOpen() ? close(true) : open()));
  btn.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){
      e.preventDefault();
      open(e.key === 'ArrowUp' ? -1 : 0);
    }
  });
  menu.addEventListener('keydown', e => {
    const keys = { ArrowDown: () => move(1), ArrowUp: () => move(-1), ArrowRight: () => move(1), ArrowLeft: () => move(-1), Home: () => items()[0]?.focus(), End: () => items().at(-1)?.focus() };
    if (keys[e.key]){ e.preventDefault(); keys[e.key](); }
    else if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === 'Tab') close(false);
  });
  // An item chosen: its own listener has run, then the menu closes onto its
  // button, unless the item took the focus elsewhere
  menu.addEventListener('click', e => {
    if (!e.target.closest('[role^="menuitem"]')) return;
    close(menu.contains(document.activeElement) || document.activeElement === document.body);
  });
  const box = btn.parentElement;
  document.addEventListener('pointerdown', e => { if (!box.contains(e.target)) close(false); });
  return { close };
}

menuButton($id('menuBtn'), $id('appMenu'));
