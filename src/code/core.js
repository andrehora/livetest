import { $id } from '../dom.js';
import { caretLine, commentKey, gutterSelect, indentTab, undoable } from '../editkeys.js';
import { JAVASCRIPT } from './js/javascript.js';
import { PYTHON } from './python/python.js';
import { PRACTICE } from './python/practice.js';
import { codeExample, mode } from '../state.js';
import { escH } from '../util.js';

/* ---------- The code modes: unit tests on plain code, in the browser ----------

   Python and JS/TS are experiments beside the end-to-end modes, laid out the
   same way: the tests on the left with Run under them, what they did below
   (Results and the runner's Output), and on the right what they test (a
   module rather than a site). The example picker lists the mode's own
   examples. Both modes share these panels and this module; what differs is a
   profile (code/python/python.js, code/js/javascript.js): the examples, the frameworks, how the
   code is coloured and indented, how a file's tests are found, and the worker
   that runs them.

   Every example's tests come written once per framework. The switch at the top
   of the Tests panel picks which one shows, and a run uses only that one, on
   that framework's own runner. A language switch beside it picks Python,
   JavaScript or TypeScript, the last two both the JS/TS mode.

   The runtime is only fetched when its mode is entered, so the other modes
   never pay its download. Stop throws the worker away, since a running test
   cannot be interrupted, and starts a new one.

   Every run also measures which lines of the code ran (the worker's job).
   The Coverage tab shades the code by it and shows the scores.

   The files ship in examples/<mode>/<id>/. Edits are kept while you move
   between examples, frameworks and languages, but not stored: Reset or a
   reload brings them back as they ship.                                    */
export const CODE_MODES = { python: PYTHON, javascript: JAVASCRIPT, 'python-practice': PRACTICE };
// Practice ("python-practice") is a code mode of its own, with a profile of its
// own (code/python/practice.js): lessons instead of examples, and no Create.
export const isPractice = m => !!CODE_MODES[codeModeOf(m)]?.practice;
// Each code mode has a Create beside it ("python-create"): the same panels and
// examples, with a file of your own in the tests editor. codeModeOf is the code mode
// either one is, or null for the site modes.
export const codeModeOf = m => { const l = m?.replace(/-create$/, ''); return CODE_MODES[l] ? l : null; };
export const isCodeMode = m => !!codeModeOf(m);
export const isCodeCreate = m => !!codeModeOf(m) && m.endsWith('-create');
// The languages the Tests panel offers, in its order: each a code mode and, for
// one with languages of its own, which of them
export const LANGS = [
  { id: 'python', mode: 'python', label: 'Python', logo: 'python', title: 'Python' },
  ...JAVASCRIPT.langs.map(l => ({ ...l, mode: 'javascript', lang: l.id }))
];

// Each mode keeps its own framework, edits and runtime, so going from Python
// to JS/TS and back neither reloads Python nor loses what you typed. The
// example goes with you: both modes have the same ones (enterCodeMode).
export const sessions = {};
export const session = (m = codeModeOf(mode)) => (sessions[m] ||= {
  framework: CODE_MODES[m].frameworks[0].id,
  lang: CODE_MODES[m].langs?.[0].id ?? null,
  edits: new Map(),                 // "<id>" -> code, "<id>/<framework>" -> tests (with the language, and Create's apart)
  shown: null,                      // { id, lang, framework } the editors hold, once loaded
  worker: null, ready: false, pending: null
});
/* ---------- What the panels share ----------
   Each with its setter, as state.js has it: code/code.js and code/run.js change them. */
export let active = null;           // the code mode these panels are showing
export let creating = false;        // and whether it is its Create
// What runs now: a run of the tests ('run'), of the mutations ('mutate'),
// every example's coverage ('cover'), or Create's check ('check'); null when
// nothing does. One at a time.
export let job = null;
export let view = 'results';        // the tab under the tests
export const setActive = v => { active = v; };
export const setCreating = v => { creating = v; };
export const setJob = v => { job = v; };
export const setCurrentView = v => { view = v; };
export const P = () => CODE_MODES[active];
export const S = () => session(active);
// What runs the tests, with versions, once the runtime has said
export const label = () => P().label(S().versions, S().framework, S().lang);
export const rt = (m = active) => { const r = CODE_MODES[m].runtime; return typeof r === 'function' ? r(session(m).framework) : r; };
// New: a blank code file and tests of your own, beside the examples but not one
// of them, in whichever language the Tests panel picks
export const NEW = 'new';
// Practice has no New: its lessons are the point, and New leaves a lesson for Python
export const isExample = (m, id) => !!CODE_MODES[m].examples[id] || (id === NEW && !CODE_MODES[m].practice);
// A file saved from New (code/saved.js): listed under New, kept in storage
export const isSaved = (m, id) => !!CODE_MODES[m]?.examples[id]?.saved;
export const exampleOf = (m = mode) => codeExample[codeModeOf(m)] ?? CODE_MODES[codeModeOf(m)].ids[0];
export const files = () => P().files(exampleOf(active), S().framework, S().lang);
/* ---------- Tools: the optional parts of the panels ----------
   Each part the panels may leave out is a tool, named on its element as
   data-tool (index.html) and asked for here by that name: the tabs, the language switch, Open large, Repeat, and branch
   coverage with the flow. An example shows every tool its mode has. A lesson
   shows its Goal tab first, Results, Output, the language switch, Repeat, Open large (locked, modes.js), and only the other tools it names (examples/practice.js), so
   it shows what its idea needs and nothing else; code/code.js applies them
   each time an example or a lesson loads.                                  */
// The tools a mode may not have; any other, every example shows. A Real world
// example's code is a package's (examples/code.js): nothing mutates it.
// Lessons are Python's, opened from its examples: Practice is Python's alone
const MODE_HAS = { lesson: () => false, mutation: p => !!p.mutation, smells: p => !!p.smells, create: p => !!p.create, practice: p => p === CODE_MODES.python };
const MUTATES = new Set(['mutation', 'create']);
const EVERY_LESSON = new Set(['lesson', 'results', 'console', 'lang', 'repeat', 'large']);
export function shows(tool){
  const p = P();
  if (!p) return false;
  if (p.practice) return EVERY_LESSON.has(tool) || !!p.examples[exampleOf(active)]?.tools.includes(tool);
  if (MUTATES.has(tool) && p.examples[exampleOf(active)]?.installed) return false;
  return MODE_HAS[tool]?.(p) ?? true;
}
// Whether example `id` of code mode `m` (the one on screen) has tests in framework `fw`; New is written in any
export const writtenFor = (id, fw, m = active) => id === NEW || !CODE_MODES[m].examples[id]?.frameworks || CODE_MODES[m].examples[id].frameworks.includes(fw);
// The examples of the mode on screen written for the framework chosen: what All examples reads
// (a GitHub repo's pairs and the files saved from New are not among them: they are no example's to compare)
export const idsInFramework = () => P().ids.filter(id => !P().examples[id].github && !P().examples[id].saved && writtenFor(id, S().framework));
// The framework an example opens in when nothing says otherwise: the first it is written for
export const ownFramework = (m, id) => CODE_MODES[m].examples[id]?.github?.framework
  ?? CODE_MODES[m].frameworks.find(f => writtenFor(id, f.id, m)).id;
// The framework an example is shown in: the one chosen, unless it has no tests in it (code.js show)
export const shownFramework = (m, id) => (writtenFor(id, session(m).framework, m) ? session(m).framework : ownFramework(m, id));

/* ---------- A GitHub repo's pairs: examples added while the app runs ----------
   code/github.js makes one entry per pair of a repo's code and test file,
   { name, teaches, group, frameworks, github }, under the id it is linked by,
   in the mode of its language. Its files keep their own names, side by side as the
   runner has them ("app.py", "test_app.py"), and `github.load` fetches them.
   Nothing about them is stored: a reload forgets them, and a link fetches
   the repo again. */
const base = path => path.slice(path.lastIndexOf('/') + 1);
// Whether example `id` of code mode `m` is in the language it is in now: a
// GitHub pair of JS/TS is JavaScript or TypeScript, so the picker lists it in one
// A GitHub pair's language, as the setup chip lists it: Python, JavaScript or TypeScript
export const langOfPair = gh => LANGS.find(l => (l.lang ?? 'python') === gh.lang);
// Every pair of the repos opened, in both modes, in the order they were added: { m, id, gh }
export const githubPairs = () => ['python', 'javascript'].flatMap(m => (CODE_MODES[m]?.ids ?? [])
  .filter(id => CODE_MODES[m].examples[id].github).map(id => ({ m, id, gh: CODE_MODES[m].examples[id].github })));
// (a file saved from New too: it is in the language it was saved in)
export const inLang = (m, id) => {
  const ex = CODE_MODES[m]?.examples[id], own = ex?.github ?? ex?.saved;
  return !own || own.lang === 'python' || own.lang === session(m).lang;
};
export function addExamples(m, entries){
  const p = CODE_MODES[m];
  if (!p.ownFiles){
    p.ownFiles = p.files;
    p.files = (id, ...rest) => {
      const gh = p.examples[id]?.github, sv = p.examples[id]?.saved;
      // A saved file keeps New's names, so the imports written in it still work;
      // one shared from a GitHub pair, the pair's
      if (sv) return sv.fileNames ? { ...sv.fileNames } : p.ownFiles(NEW, rest[0], sv.lang);
      return gh ? { code: base(gh.code), tests: base(gh.tests) } : p.ownFiles(id, ...rest);
    };
  }
  for (const [id, entry] of entries){
    if (p.examples[id]) continue;
    p.examples[id] = entry;
    p.ids.push(id);
  }
}
export function removeExample(m, id){
  const p = CODE_MODES[m];
  delete p.examples[id];
  const i = p.ids.indexOf(id);
  if (i >= 0) p.ids.splice(i, 1);
}

/* ---------- What the runtime says, and what a job asks it ----------
   Each panel names the messages it handles when it loads, as it would add a
   listener; code/run.js hands every message of the mode on screen to its handler.
   `request` is what every job sends: both files as the editors hold them, and
   what to run them with (and where, for a Real world example), plus the job's
   own fields. */
const handlers = {};
export const onWorker = (types, fn) => { for (const t of types) handlers[t] = fn; };
export const handlerOf = type => handlers[type];
export const request = extra => {
  const f = files(), s = S();
  return { files: { [f.code]: codeEd.value, [f.tests]: testsEd.value }, target: f.tests, cover: f.code, framework: s.framework, lang: s.lang,
    installed: P().examples[exampleOf(active)]?.installed ?? null, ...extra };
};

/* ---------- The two editors ---------- */
function makeEditor(root){
  const ta = root.querySelector('textarea'), hl = root.querySelector('.hl'), gutter = root.querySelector('.gutter');
  // `painted`, while set, colours lines by its own classes instead of `bad`;
  // `mutants` are the lines a mutation survived on (shaded red, a bug) and was
  // killed on (a check), the icons in a lane the gutter makes left of the
  // numbers while there are any
  let bad = new Set(), painted = null, mutants = { survived: new Set(), killed: new Set() };
  const sync = () => { hl.scrollTop = ta.scrollTop; hl.scrollLeft = ta.scrollLeft; gutter.scrollTop = ta.scrollTop; };
  const render = () => {
    const lines = active ? P().highlight(ta.value) : ta.value.split('\n').map(escH);
    const cls = i => (painted ? painted.get(i) || '' : bad.has(i) ? 'bad' : '');
    const { survived, killed } = mutants, also = i => (survived.has(i) ? ' survived' : '') + (killed.has(i) ? ' killed' : '');
    hl.innerHTML = lines.map((l, i) => `<span class="l ${cls(i)}${also(i)}">${l || ' '}</span>`).join('');
    gutter.innerHTML = lines.map((_, i) => `<div class="${cls(i)}${also(i)}">${i + 1}</div>`).join('');
    root.classList.toggle('has-mutants', survived.size + killed.size > 0);
    sync();
  };
  ta.addEventListener('scroll', sync);
  commentKey(ta, () => P().comment);
  undoable(ta);
  caretLine(ta, hl);
  gutterSelect(ta, gutter);
  // An edit makes the marks from the last run point at the wrong lines
  ta.addEventListener('input', () => { bad = new Set(); render(); });
  // Tab indents by the language's step, and Enter keeps the indent, one step
  // deeper after a line that opens a block
  ta.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const { selectionStart: a, selectionEnd: b, value } = ta;
    if (e.key === 'Tab' && !e.shiftKey){
      e.preventDefault(); indentTab(ta, P().indent);
    } else if (e.key === 'Enter' && !e.shiftKey){
      const line = value.slice(value.lastIndexOf('\n', a - 1) + 1, a);
      const indent = /^\s*/.exec(line)[0] + (P().opensBlock.test(line) ? P().indent : '');
      e.preventDefault(); ta.setRangeText('\n' + indent, a, b, 'end');
    } else return;
    // what the other edits say with their input event; it is how undo hears of it
    ta.dispatchEvent(new Event('input'));
  });
  return {
    ta, render,
    get value(){ return ta.value; },
    set value(v){ ta.value = v; bad = new Set(); ta.scrollTop = 0; render(); },
    mark(lines){ bad = lines; render(); },
    paint(classes){ painted = classes; render(); },
    mutants(lines){ mutants = lines; render(); },
    // Select a line, counted from 0, and scroll it a third of the way down
    jump(line){
      const lines = ta.value.split('\n');
      if (!(line >= 0 && line < lines.length)) return;
      // A folded panel opens to show it (code/code.js)
      ta.dispatchEvent(new CustomEvent('livetest:jump', { bubbles: true }));
      const pos = lines.slice(0, line).reduce((n, l) => n + l.length + 1, 0);
      ta.focus({ preventScroll: true });
      ta.setSelectionRange(pos + lines[line].search(/\S|$/), pos + lines[line].length);
      ta.scrollTop = Math.max(0, line * (parseFloat(getComputedStyle(ta).lineHeight) || 20) - ta.clientHeight / 3);
    }
  };
}
export const testsEd = makeEditor($id('codeTestsEd')), codeEd = makeEditor($id('codeEd'));
// The bar under the Results and Output head, which every job fills
export const progressEl = $id('codeProgress');

/* ---------- Examples ---------- */
// What an edit is kept under: the code per language, the tests per framework too
export const key = ({ id, lang, framework, create }, which) => (which === 'code' ? `${id}/${lang}` : `${create ? 'create:' : ''}${id}/${lang}/${framework}`);
// Every code mode ships the same way: examples/<mode>/<id>/ holds the code,
// and a folder per framework the tests (Practice's answer beside them); the
// tests in the framework chosen, unless `fw` names another
export async function shipped(id, which, fw = S().framework){
  if (id === NEW) return '';
  const gh = P().examples[id]?.github, sv = P().examples[id]?.saved;
  if (gh) return gh.load(which === 'code' ? 'code' : 'tests');
  if (sv) return sv.load(which === 'code' ? 'code' : 'tests');
  const s = S(), f = P().files(id, fw, s.lang);
  // A lesson whose answer is the code fixed ships it beside the code
  const fixed = which === 'answer' && P().examples[id]?.answer === 'code';
  const file = which === 'code' ? f.code : fixed ? P().answer : `${fw}/${which === 'answer' ? P().answer : f.tests}`;
  const r = await fetch(new URL(`../../examples/${P().dir || active}/${id}/${file}`, import.meta.url));
  if (!r.ok) throw new Error(`${id}: ${r.status}`);
  return r.text();
}

