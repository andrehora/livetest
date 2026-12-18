import { repair } from './html/bugs.js';
import { enterCreate, leaveCreate } from './html/create.js';
import { reclamp } from './layout.js';
import { chooseFramework, chooseLang, enterCodeMode, leaveCodeMode, selectExample, setCodeView } from './code/code.js';
import { LESSON_OF } from '../examples/practice.js';
import { resultsTab, setResultsTab } from './html/results.js';
import { CODE_MODES, LANGS, githubPairs, isCodeMode, isCodeCreate, isPractice, codeModeOf, exampleOf, langOfPair } from './code/core.js';
import { syncUrl } from './share.js';
import { mode, setAppMode, setCodeExample } from './state.js';

/* ---------- Modes: what the whole app is for right now ----------

   A mode is which panels the left column has, and what its editor holds.

   **Explore** is the examples and their tests: read them, watch them run.
   **Create** takes the file away and asks you to write it back from the titles
   alone. Create is chosen as a tab, the last of the Results panel (the code
   modes' too), and any other tab there is Explore. The two that judge what you
   ended up with are tabs beside Results: **Mutation** asks whether the tests
   would notice the page going wrong, and **Smells** reads the tests themselves
   and names what is wrong with them.

   Create is the one mode that changes what the editor holds, so it keeps its
   own file per site and hands the other one back on the way out. Nothing you
   wrote in either is ever lost to a change of mode.

   **Python** and **JS/TS** are experiments that leave the sites altogether:
   unit tests on a module, run in the browser, each with examples of its own
   (code/code.js).

   The bar asks Code or Site, and the Results panel's Create tab Explore or
   Create. In Code, which language (Python, JavaScript or TypeScript) is the
   Tests panel's switch. They are still one value here, so the stylesheet
   reads it as one (links write JS/TS's TypeScript as "#typescript",
   share.js): "python" and "python-create" are Python's two (code/code.js),
   "explore" and "create" the sites'. Changing either keeps the side you were
   on, and Code comes back to the language you left.

   **Practice**, "python-practice", is a Python example's lesson: its idea on
   new code, whose tests you finish. The Results panel's last tab, Practice,
   opens it from its example; the bar's switch leaves it (Examples, New or
   Open…, picker.js). The picker lists the lessons meanwhile, and the language
   chip stays on Python and pytest. It is a code mode with a profile of its own
   (code/python/practice.js), and no Create; its Goal tab grades it
   (code/practice.js).                                                      */

// In the bar's order, and the first is home: "/" opens Python on its first example.
export const MODES = ['python', 'python-create', 'javascript', 'javascript-create', 'explore', 'create', 'python-practice'];

const areaOf = m => codeModeOf(m) || 'html';
const sideOf = m => (m === 'create' || isCodeCreate(m) ? 'create' : 'explore');
const canCreate = area => area === 'html' || !!CODE_MODES[area]?.create;
// The mode a language and a side make, Explore where the language has no Create
const modeFor = (area, side) => (area === 'html' ? side : side === 'create' && canCreate(area) ? `${area}-create` : area);
let side = 'explore';                 // the side chosen, kept through a language without Create
let lastCode = 'python';              // the code mode Code comes back to
const barOf = area => (area === 'html' ? 'html' : 'code');

// `initial` is boot applying the mode the browser remembered. There is nothing
// to come from and nothing on screen yet, so the handovers below would only
// stash an empty editor over whichever file they were handed.
export function setMode(m, { initial = false } = {}){
  const next = MODES.includes(m) ? m : 'explore';
  const was = mode;
  setAppMode(next);
  // On <html>, so the stylesheet can both hide the panel and start the column
  // at heights four panels fit in. index.html ships the attribute already set
  // to Explore, so the bugs panel cannot flash before this module runs.
  document.documentElement.dataset.mode = next;
  // A code mode's runtime is only downloaded once somebody comes to it, and
  // from then on kept.
  if (isCodeMode(next)) enterCodeMode(next); else leaveCodeMode();
  // The list the picker offers is the mode's, so it is told rather than asked.
  document.dispatchEvent(new CustomEvent('livetest:mode'));
  const area = areaOf(next), can = canCreate(area);
  if (can) side = sideOf(next);
  if (area !== 'html' && !isPractice(area)) lastCode = area;
  document.querySelectorAll('.area-seg [data-area]')
    .forEach(b => b.setAttribute('aria-pressed', String(b.dataset.area === barOf(area))));
  // The Create tab says which side this is: on it in Create, off it otherwise
  if (area === 'html'){
    if (next === 'create') setResultsTab('create');
    else if (resultsTab === 'create') setResultsTab('results');
  }
  if (!initial){
    // A page left broken on purpose must not outlive the mode it was broken in.
    if (was !== next) repair();
    // The editor belongs to the mode in Create, so the swap happens here, after
    // the mode is set: each side saves what it holds before the other loads.
    if (was !== 'create' && next === 'create') enterCreate(was);
    else if (was === 'create' && next !== 'create') leaveCreate();
  }
  syncUrl();                 // the mode is half the link, so the bar says so
  reclamp();           // a panel arriving or leaving changes what fits
}

// Code or Site, and a language, keep the side you are on; a side keeps the language
const go = m => { if (m !== mode) setMode(m); };

/* ---------- Practice: in and out of a lesson (the bar's switch, picker.js) ---------- */
// Out of the lesson, onto a Python example: its own, New or a repo's pair
function leavePractice(id){
  if (mode === 'python') return selectExample(id);
  setCodeExample('python', id);
  go('python');
}
document.addEventListener('livetest:leave-practice', e => leavePractice(e.detail.example));
// The Results panel's Practice: the example's lesson, locked on one with none
const practiceTab = document.querySelector('.code-seg [data-codetab="practice"]');
practiceTab.addEventListener('click', () => {
  const lesson = codeModeOf(mode) === 'python' && LESSON_OF[exampleOf(mode)];
  if (!lesson) return;
  setCodeExample('python-practice', lesson);
  go('python-practice');
});
function syncPracticeTab(){
  const lesson = codeModeOf(mode) === 'python' && LESSON_OF[exampleOf(mode)];
  practiceTab.disabled = !lesson;
  practiceTab.title = lesson ? 'Practise this idea on new code' : 'No lesson for this example yet';
}
document.addEventListener('livetest:code-example', syncPracticeTab);
// A lesson is Python and pytest: the language chip waits, as Open large does
function syncPractice(){
  const on = isPractice(mode);
  for (const el of LESSON_LOCKS()) el.disabled = on;
  const chip = document.querySelector('.appbar .code-switches');
  if (on) chip.title = LEAVE; else chip.removeAttribute('title');
}
export const LEAVE = 'Lessons are in Python and pytest';
const LESSON_LOCKS = () => ['setupBtn', 'codeTestsOpen'].map(id => document.getElementById(id));
document.addEventListener('livetest:mode', () => { syncPractice(); syncPracticeTab(); });
document.querySelectorAll('.area-seg [data-area]')
  .forEach(b => b.addEventListener('click', () => {
    const area = b.dataset.area;
    if (area === barOf(areaOf(mode))) return;
    go(modeFor(area === 'code' ? lastCode : 'html', side));
  }));
// A repo's pair, in whichever code mode it is: its language and framework
// follow it (code.js show). Open… and the setup chip go to one (picker.js)
// Entering the mode brings the example on screen along, so the pair is chosen after
function openPair(m, id){
  go(modeFor(m, side));
  selectExample(id);
}
document.addEventListener('livetest:open-pair', e => openPair(e.detail.mode, e.detail.example));
// A row of the setup chip's list: its language and framework at once. With a
// repo's pair showing, the rows are the repo's: one opens its first pair there
document.getElementById('setupList').addEventListener('click', e => {
  const row = e.target.closest('[data-lang][data-fw]');
  const l = LANGS.find(x => x.id === row?.dataset.lang);
  if (!l) return;
  const m = codeModeOf(mode), gh = m && !isPractice(mode) && CODE_MODES[m].examples[exampleOf(m)]?.github;
  if (gh){
    if (langOfPair(gh).id === l.id && gh.framework === row.dataset.fw) return;
    const to = githubPairs().find(x => x.gh.repo === gh.repo && langOfPair(x.gh).id === l.id && x.gh.framework === row.dataset.fw);
    if (to) return openPair(to.m, to.id);
  }
  if (l.lang) chooseLang(l.mode, l.lang);
  chooseFramework(l.mode, row.dataset.fw);
  go(modeFor(l.mode, side));
});
// The Create tab is Create, and every other tab is Explore. The tab's own
// module has already shown it; this makes the mode, and the editor, follow.
const sideOfTab = t => (t === 'create' ? 'create' : 'explore');
document.querySelectorAll('.res-seg [data-resview]').forEach(b => b.addEventListener('click', () => {
  go(modeFor('html', sideOfTab(b.dataset.resview)));
  setResultsTab(b.dataset.resview);
}));
document.querySelectorAll('.code-seg [data-codetab]:not([data-codetab="practice"])').forEach(b => b.addEventListener('click', () => {
  go(modeFor(areaOf(mode), sideOfTab(b.dataset.codetab)));
  setCodeView(b.dataset.codetab);
}));
