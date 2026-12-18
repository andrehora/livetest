import { codeState } from './code.js';
import { CODE_MODES, codeEd, codeModeOf, files, job } from './core.js';
import { expand, match } from './snippets.js';
import { menuButton } from '../menu.js';
import { mode } from '../state.js';
import { suggestionList } from '../suggestlist.js';

/* ---------- Autocomplete in the code modes' tests editor ----------

   What it offers depends on the language and the framework on screen: a blank
   test, a group, a hook, an import, and the framework's checks (unittest's
   asserts, pytest's helpers, Jasmine's matchers, Chai's chains), and in
   Python the functions the tests import from the code. The snippets
   are the profiles' (code/python/python.js, code/js/javascript.js); finding and expanding them is
   code/snippets.js, and the list itself suggestlist.js, the same one the YAML
   editor has. It opens as you type a word that begins a snippet, or after
   "expect(…)." for a matcher, and Ctrl/⌘+Space opens it anywhere. */
const ta = document.querySelector('#codeTestsEd textarea');
let found = null;
// Where Tab goes next (a snippet's $0, the test's body once it is named),
// counted back from the end of the file, so typing over the placeholder before
// it does not move it
let next = null;

const list = suggestionList({ input: ta, id: 'codeAc', box: () => ta.closest('.code-ed'), onAccept: accept });

function accept(s){
  const { from } = found, to = ta.selectionStart;
  const line = ta.value.slice(ta.value.lastIndexOf('\n', from - 1) + 1, from);
  const { text, select, next: after } = expand(s.body, /^\s*/.exec(line)[0]);
  list.close();
  ta.setRangeText(text, from, to, 'end');
  ta.setSelectionRange(from + select[0], from + select[1]);
  next = after == null ? null : ta.value.length - (from + after);
  ta.dispatchEvent(new Event('input', { bubbles: true }));
}
function updateCodeCompletion(forced = false){
  const L = CODE_MODES[codeModeOf(mode)];
  if (!L || ta.readOnly || document.activeElement !== ta || ta.selectionStart !== ta.selectionEnd) return list.close();
  const { framework, lang } = codeState();
  // The module the tests import is the code file's name, not the example's id:
  // a saved file's is New's ("new.py"), a GitHub pair's its own ("app.py")
  const module = files().code.replace(/\.[^.]+$/, '');
  // The functions the tests import from the code first, then the framework's
  const snippets = [...L.calls?.(codeEd.value, ta.value, module) ?? [], ...L.snippets(framework, lang, module)];
  found = match(snippets, ta.value, ta.selectionStart, { forced, comment: L.comment });
  if (found) list.show(found.items); else list.close();
}
// Typing, not the editor's own changes: an accepted snippet is not a keystroke
ta.addEventListener('input', e => { if (e.isTrusted || e.inputType) updateCodeCompletion(); });
ta.addEventListener('blur', () => { next = null; });
// In the capture phase, so the list has Enter and Tab before the editor's own
// indenting does
ta.addEventListener('keydown', e => {
  const take = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (e.key === ' ' && (e.ctrlKey || e.metaKey)){ take(); updateCodeCompletion(true); return; }
  if (list.key(e)){ take(); return; }
  if (list.open) return;
  if (next != null && e.key === 'Tab' && !e.shiftKey){
    take();
    const at = Math.max(0, ta.value.length - next);
    next = null;
    ta.setSelectionRange(at, at);
  } else if (e.key === 'Escape' || e.key === 'Enter') next = null;
}, true);
// A different language or framework offers different snippets
document.addEventListener('livetest:mode', () => list.close());

/* ---------- The Tests panel's "+" menu: Add, Assert, Fixture, Mocking ----------
   Framework basics' ideas, one item each, in a group a kind. The profile says where each block
   belongs (its `scaffold`, code/snippets.js), the caret saying which test a
   check goes in; here it is written in, as an accepted
   snippet is: its placeholder selected, Tab to its body, and the change one
   edit, between what the old and new text share at each end, so undo takes
   it back in one step. */
const addBtn = document.getElementById('codeAddBtn'), scaffolds = document.getElementById('codeAddMenu');
menuButton(addBtn, scaffolds);
function scaffold(kind){
  const L = CODE_MODES[codeModeOf(mode)];
  if (!L?.scaffold || job) return;
  list.close();
  const { framework: fw, lang, example: id } = codeState();
  const old = ta.value, { text, select, next: after } = L.scaffold(kind, old, { fw, lang, id, at: ta.selectionStart });
  let a = 0, z = 0;
  while (a < old.length && a < text.length && old[a] === text[a]) a++;
  while (z < old.length - a && z < text.length - a && old[old.length - 1 - z] === text[text.length - 1 - z]) z++;
  // A folded panel opens to show it (code/code.js)
  ta.dispatchEvent(new CustomEvent('livetest:jump', { bubbles: true }));
  ta.focus({ preventScroll: true });
  if (text !== old) ta.setRangeText(text.slice(a, text.length - z), a, old.length - z, 'end');
  ta.setSelectionRange(...select);
  next = after == null ? null : ta.value.length - after;
  // The caret's line in view
  const lh = parseFloat(getComputedStyle(ta).lineHeight) || 20, y = (ta.value.slice(0, select[0]).split('\n').length - 1) * lh;
  if (y < ta.scrollTop || y + lh > ta.scrollTop + ta.clientHeight) ta.scrollTop = Math.max(0, y - ta.clientHeight / 3);
  if (text !== old) ta.dispatchEvent(new Event('input', { bubbles: true }));
}
scaffolds.addEventListener('click', e => { const b = e.target.closest('[data-scaffold]'); if (b) scaffold(b.dataset.scaffold); });
// Each tooltip names the framework's own: setUp, a fixture, beforeEach
const titleScaffolds = () => {
  const L = CODE_MODES[codeModeOf(mode)];
  if (!L?.scaffoldTitles) return;
  const t = L.scaffoldTitles(codeState().framework);
  for (const b of scaffolds.querySelectorAll('[data-scaffold]')) b.title = t[b.dataset.scaffold];
};
// Before the menu opens, by click or by key: its tooltips, and a folded
// panel opened, which would cut the menu off (code/code.js)
const beforeOpen = () => {
  titleScaffolds();
  if (addBtn.getAttribute('aria-expanded') === 'true') return;
  ta.dispatchEvent(new CustomEvent('livetest:jump', { bubbles: true }));
  // As tall as the panel has room for below the button; the panel would cut off the rest
  const room = addBtn.closest('.panel').getBoundingClientRect().bottom - addBtn.getBoundingClientRect().bottom - 16;
  scaffolds.style.maxHeight = `${Math.max(room, 120)}px`;
};
addBtn.addEventListener('pointerdown', beforeOpen);
addBtn.addEventListener('keydown', e => { if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) beforeOpen(); }, true);
document.addEventListener('livetest:code-job', () => { addBtn.disabled = !!job; });
