import { $id, KEY } from '../dom.js';
import { installedName } from '../../examples/code.js';
import { SOURCES } from '../../examples/sources.js';
import { drawChip } from './setup.js';   // the setup chip's pop-up, where these switches live
import { repoIcon } from './repo.js';
import { syncUrl } from '../share.js';
import { setCodeExample } from '../state.js';
import { toast } from '../ui.js';
import { CODE_MODES, LANGS, P, S, active, codeEd, creating, exampleOf, files, isExample, isCodeCreate, job, key, label, codeModeOf,
  rt, session, sessions, setActive, setCreating, setCurrentView, shipped, shows, testsEd, NEW, isSaved, view, writtenFor } from './core.js';
import { coverLesson, renderCoverage, setCoverage } from './coverage.js';
import { createEl, renderCreate, resetCreate } from './create.js';
import { forgetSolved, lessonEl, renderLesson, resetLesson } from './practice.js';
import { listMutations, markMutants, mutationEl, resetMutation } from './mutation.js';
import { listRanking, rankEl } from './ranking.js';
import { clearConsole, clearResults, consoleEl, readTests, resultsEl, setState } from './results.js';
import { boot, drop, stopCodeTests } from './run.js';
import { listSmells, resetSmells, scanAll, smellView, smellsEl } from './smells.js';

/* ---------- The code modes' panels ----------
   code/core.js holds what every panel shares (the profiles, the sessions, the
   two editors and the state they all read); each grader's tab is its own
   module (coverage, ranking, mutation, smells, create, beside this one), as
   are Results and the console (results.js) and the runtime and its jobs
   (run.js). This is the rest: which view the panel shows, and moving between
   examples, frameworks and languages. */

/* ---------- Create, results, console, coverage, mutation, smells or goal: one panel, seven views ---------- */
export function setCodeView(v){
  // All examples is read again each time the tab opens
  if (v === 'smells' && view !== 'smells' && smellView === 'all') scanAll();
  setCurrentView(v);
  document.querySelectorAll('.code-seg [data-codetab]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.codetab === v)));
  createEl.hidden = v !== 'create';
  lessonEl.hidden = v !== 'lesson';
  resultsEl.hidden = v !== 'results';
  consoleEl.hidden = v !== 'console';
  mutationEl.hidden = v !== 'mutation';
  smellsEl.hidden = v !== 'smells';
  rankEl.hidden = v !== 'coverage';
  listMutations();
  listSmells();
  listRanking();
  renderCoverage();
  markMutants();
  renderLesson();
}
// Practice opens a lesson rather than a view (modes.js)
document.querySelectorAll('.code-seg [data-codetab]:not([data-codetab="practice"])').forEach(b => b.addEventListener('click', () => setCodeView(b.dataset.codetab)));

// Every optional part of the panels shown or not, as the mode and the example
// or lesson have it (core.js's shows); a tab gone takes its view with it
function applyTools(){
  for (const el of document.querySelectorAll('.code-panel [data-tool]')) el.hidden = !shows(el.dataset.tool);
  const tab = document.querySelector(`.code-seg [data-codetab="${view}"]`);
  if (tab?.hidden) setCodeView(P().practice ? 'lesson' : 'results');
}


/* ---------- Examples, frameworks and languages ----------
   What you typed is kept per example, and the tests per framework and
   language too, until Reset or a reload. The shipped files are fetched the
   first time each is needed. */
function stash(){
  const s = active && S();
  // Kept under what the editors hold, not what was chosen since: a switch
  // still loading has not replaced them yet
  if (!s?.shown) return;
  s.edits.set(key(s.shown, 'code'), codeEd.value);
  s.edits.set(key(s.shown, 'tests'), testsEd.value);
}
// The framework and language switches, drawn for the mode on screen
function drawSwitches(){
  const p = P(), s = S();
  // The setup chip: each language and under it its frameworks, so one click
  // sets both. A lesson shows Python and pytest chosen, locked as the bar is
  // until Practice lets go, and a repo's pair its own (modes.js)
  const lesson = !!p.practice;
  const cur = lesson ? 'python' : LANGS.find(l => l.mode === active && (l.lang ?? null) === s.lang)?.id;
  const lang = LANGS.find(l => l.id === cur);
  drawChip($id('setupPop').parentElement, {
    lang, fw: (lesson ? CODE_MODES.python.frameworks : p.frameworks).find(f => f.id === s.framework),
    pick: (l, f) => ({
      pressed: l.id === cur && f.id === s.framework,
      kept: f.id === session(l.mode).framework,
      off: lesson ? 'Lessons are in Python and pytest'
        : !fits(exampleOf(active), f.id, l.mode) && `Not written for ${f.label}`,
    }),
  });
}
// A saved file leaves for New in any other framework, so it fits them all
const fits = (id, fw, m = active) => writtenFor(id, fw, m) || isSaved(m, id);
// A file's name on top of its panel, a link to its source when it has one
function fileName(el, name, url, title = 'Open on GitHub'){
  if (!url){ el.textContent = name; return; }
  const a = Object.assign(document.createElement('a'), { href: url, target: '_blank', rel: 'noopener', textContent: name, title });
  el.replaceChildren(a);
}
// Put the example, in the framework and language chosen, into the editors.
// One written for some frameworks only opens in the first of them it has.
function show(){
  const m = active, id = exampleOf(m), s = S(), gh = P().examples[id]?.github;
  if (gh){
    // A GitHub repo's pair (code/github.js) opens in its own language, and
    // in the framework its test file is written for
    if (!gh.framework) return gh.detect().then(() => active === m && exampleOf(m) === id && show(),
      () => toast('The example did not load. Check your connection, then choose it again.'));
    if (gh.lang !== 'python' && s.lang !== gh.lang) return switchTo({ lang: gh.lang });
    if (s.framework !== gh.framework) return switchTo({ framework: gh.framework });
  }
  // A file saved from New (code/saved.js) opens in the language it was saved in
  const sv = P().examples[id]?.saved;
  if (sv && sv.lang !== 'python' && s.lang !== sv.lang) return switchTo({ lang: sv.lang });
  if (!fits(id, s.framework)) return switchTo({ framework: P().frameworks.find(f => fits(id, f.id)).id });
  const chosen = { id, lang: s.lang, framework: s.framework, create: creating };
  s.want = chosen;
  drawSwitches();
  return (async () => {
    try {
      // Create starts from the names in the example's own tests, which are
      // also what a check compares yours with
      const [code, testText, original] = await Promise.all([
        s.edits.get(key(chosen, 'code')) ?? shipped(id, 'code'),
        s.edits.get(key(chosen, 'tests')) ?? (chosen.create ? null : shipped(id, 'tests')),
        chosen.create ? shipped(id, 'tests') : null
      ]);
      if (active !== m || s.want !== chosen) return;  // something else was chosen meanwhile
      s.shown = chosen;
      resetCreate(original);
      codeEd.value = code; testsEd.value = testText ?? P().skeleton(original, files().tests);
    } catch { toast('The example did not load. Reload the page to try again.'); return; }
    const f = files();
    applyTools();
    coverLesson();
    $id('codeTitle').textContent = P().codeTitle(s.lang);
    // A Real world example's file names link to where they come from, and a GitHub pair's to its files
    const from = P().examples[id]?.installed ? SOURCES[id] : gh && { code: [gh.url('code')], tests: [gh.url('tests')] };
    fileName($id('codeFile'), P().examples[id]?.installed ? installedName(P().examples[id].installed) : f.code, from?.code[0]);
    fileName($id('codeTestsFile'), f.tests, from?.tests[0]);
    // the example's group, as a site's category is shown in the end-to-end modes;
    // a GitHub pair's is its repo, a link to it
    fileName($id('codeCat'), P().examples[id]?.group ?? '', gh && `https://github.com/${gh.repo}`, 'Open the repo on GitHub');
    if (gh) $id('codeCat').firstChild.insertAdjacentHTML('afterbegin', repoIcon(gh.avatar));
    clearResults();
    clearConsole(); readTests(); setCoverage(null);
    resetMutation();
    resetSmells();
    if (view === 'smells' && smellView === 'all') scanAll();
    listRanking();
    renderCreate();
    resetLesson();
    if (!job) $id('codeRun').title = `Run tests (${KEY}+Enter)`;
    // The page is what it will be (main.js): what a LiveTest site's catalog waits for
    document.documentElement.dataset.settled = '';
  })();
}
// The picker, the stepper and a link all come here
export function selectExample(id){
  if (!active || !isExample(active, id)) return;
  stopCodeTests();
  stash();
  setCodeExample(active, id);
  syncUrl();
  document.dispatchEvent(new CustomEvent('livetest:code-example'));
  return show();
}
// A framework or a language: `{ framework }` or `{ lang }`, one of the profile's
function switchTo(change){
  const s = S(), [[k, v]] = Object.entries(change);
  const choices = k === 'framework' ? P().frameworks : P().langs;
  if (!choices?.some(c => c.id === v) || v === s[k] || (k === 'framework' && !fits(exampleOf(active), v))) return;
  stopCodeTests(); stash();
  const was = s[k];
  s[k] = v;
  // A language changes what the picker lists (a GitHub pair's, a saved file's), so it is always told
  if (k === 'lang' ? (intoLang(active, v), true) : intoFramework(active, was, v)) document.dispatchEvent(new CustomEvent('livetest:code-example'));
  syncUrl();                         // both are written in the link
  if (P().fresh){ s.versions = null; drop(); boot(); }
  else if (s.ready) setState(label());
  return show();
}
// A GitHub pair is in one language: choosing the other leaves it for its
// twin in that language (app.test.js for app.test.ts), or the mode's first example.
// A saved file is too, and leaves for New. Whether it left.
function intoLang(m, lang){
  const id = exampleOf(m), ex = CODE_MODES[m].examples[id], own = ex?.github ?? ex?.saved;
  if (!own || own.lang === 'python' || own.lang === lang) return false;
  if (ex.saved){ setCodeExample(m, NEW); return true; }
  const twin = id.replace(/\.(js|ts)$/, `.${lang}`);
  setCodeExample(m, CODE_MODES[m].examples[twin] ? twin : CODE_MODES[m].ids[0]);
  return true;
}
// The same for a framework, when the repo has the pair's twin in it: the
// file in that framework's folder ("…/pytest/test_app.py" to
// "…/unittest/test_app.py"; "jasmine/app.spec.js" to "mocha/app.test.js").
// Without one the pair stays, and runs on that framework as it can.
// A saved file is in one framework too, and leaves for New.
function intoFramework(m, from, to){
  const id = exampleOf(m), ex = CODE_MODES[m].examples[id], gh = ex?.github;
  if (ex?.saved && ex.saved.framework !== to){ setCodeExample(m, NEW); return true; }
  if (!gh) return false;
  const at = id.indexOf(':', 7) + 1, path = id.slice(at);
  const moved = path.split('/').map((part, i, all) => (i < all.length - 1 && part === from ? to : part)).join('/');
  const suffix = { jasmine: 'spec', mocha: 'test' };
  const twins = [moved, suffix[to] ? moved.replace(/\.(spec|test)\.(js|ts)$/, `.${suffix[to]}.$2`) : null]
    .filter(t => t && t !== path).map(t => id.slice(0, at) + t);
  const twin = twins.find(t => CODE_MODES[m].examples[t]);
  if (!twin) return false;
  setCodeExample(m, twin);
  return true;
}
export const setFramework = framework => switchTo({ framework });
export const setLang = lang => switchTo({ lang });
// The language switch can name JS/TS's TypeScript from Python, so the language
// is chosen before the mode is entered, which then opens in it
export function chooseLang(m, lang){
  if (m === active) return setLang(lang);
  const s = session(m);
  if (lang === s.lang || !CODE_MODES[m].langs?.some(c => c.id === lang)) return;
  drop(m); s.lang = lang; s.versions = null;
  intoLang(m, lang);
}
// The same for a framework, which a link names: set now in the mode on
// screen, or kept for when another one opens
export function chooseFramework(m, framework){
  if (m === active) return setFramework(framework);
  const s = session(m);
  if (framework === s.framework || !CODE_MODES[m].frameworks.some(f => f.id === framework)) return;
  s.framework = framework;
  if (CODE_MODES[m].fresh){ drop(m); s.versions = null; }
}
export const codeState = () => ({ mode: active, create: creating, example: active && exampleOf(active), framework: active && S().framework, lang: active && S().lang });
// Entering a code mode is what fetches its files and starts its runtime
// downloading. Leaving one leaves its runtime loaded for coming back.
export function enterCodeMode(mode){
  const m = codeModeOf(mode), create = isCodeCreate(mode);
  if (active === m && creating === create) return;
  if (active){ stopCodeTests(); stash(); }
  // From the other language, the same example, as both modes have the same ones
  if (active && active !== m && isExample(m, exampleOf(active))) setCodeExample(m, exampleOf(active));
  // and from a saved file, New: its own files are in the language it left
  else if (active && active !== m && isSaved(active, exampleOf(active)) && isExample(m, NEW)) setCodeExample(m, NEW);
  // Create writes tests to an example's names, and New has none, nor a file saved from it
  if (create && (exampleOf(m) === NEW || isSaved(m, exampleOf(m)))){
    setCodeExample(m, CODE_MODES[m].ids[0]);
    document.dispatchEvent(new CustomEvent('livetest:code-example'));
  }
  setActive(m); setCreating(create);
  applyTools();
  // Create and Practice open on their lists; leaving them, the list goes with them
  if (creating) setCodeView('create');
  else if (P().practice) setCodeView('lesson');
  else if (view === 'create') setCodeView('results');
  // the editors keep their contents, so colour them for the language now showing
  testsEd.render(); codeEd.render();
  boot(m);
  setState(S().versions ? label() : `Downloading ${rt()}…`);
  return show();
}
export function leaveCodeMode(){
  if (!active) return;
  stopCodeTests(); stash();
  setActive(null); setCreating(false);
  codeEd.paint(null);
}
// Reset: every example of every code mode back as it ships. New is only your
// own files, so with them gone a mode on it is back on its first example, as
// it opens.
export async function resetCodeModes(){
  stopCodeTests();
  for (const s of Object.values(sessions)){ s.edits.clear(); s.shown = null; }
  forgetSolved();
  for (const m of Object.keys(CODE_MODES)) if (exampleOf(m) === NEW) setCodeExample(m, CODE_MODES[m].ids[0]);
  if (!active) return;
  syncUrl();
  document.dispatchEvent(new CustomEvent('livetest:code-example'));
  await show();
}

// One file back as it ships (in Create, the tests back to the names), written
// as an edit, so undo takes it back
async function resetFile(which){
  if (!active || job || !S().shown) return;
  const m = active, shown = S().shown, ed = which === 'code' ? codeEd : testsEd;
  let text;
  try {
    const ships = await shipped(shown.id, which === 'code' ? 'code' : 'tests');
    text = which === 'tests' && shown.create ? P().skeleton(ships, files().tests) : ships;
  } catch { toast('The example did not load. Reload the page to try again.'); return; }
  if (active !== m || S().shown !== shown || job) return;
  if (ed.value !== text){
    ed.ta.setRangeText(text, 0, ed.value.length, 'start');
    ed.ta.dispatchEvent(new Event('input'));
    ed.ta.scrollTop = 0;
  }
  toast(which === 'code' ? 'Code reset' : 'Tests reset');
}
const resetBtns = { tests: $id('codeTestsReset'), code: $id('codeReset') };
for (const [which, b] of Object.entries(resetBtns)) b.addEventListener('click', () => resetFile(which));
document.addEventListener('livetest:code-job', () => { for (const b of Object.values(resetBtns)) b.disabled = !!job; });

// Each panel folds to its head. Results and Output keep the summary and the
// circles; Tests keeps Run; the source keeps its switches. The layout reads
// the folds off #left and the source panel, and gives the room to the others.
const FOLDS = {
  results: { btn: 'foldCode', what: 'panel', on: f => { $id('left').dataset.code = f ? 'collapsed' : 'open'; } },
  tests: { btn: 'foldTests', what: 'tests', on: f => { $id('left').dataset.codetests = f ? 'collapsed' : 'open'; } },
  source: { btn: 'foldSource', what: 'code', on: f => { document.querySelector('.code-module-panel').dataset.fold = f ? 'collapsed' : 'open'; } }
};
function setFolded(which, f){
  const { btn, what, on } = FOLDS[which], b = $id(btn);
  on(f);
  b.setAttribute('aria-expanded', String(!f));
  b.setAttribute('aria-label', `${f ? 'Expand' : 'Collapse'} the ${what}`);
  b.title = f ? 'Expand' : 'Collapse';
  b.querySelector('path').setAttribute('d', f ? 'M7 9l5-5 5 5M7 15l5 5 5-5' : 'M7 4l5 5 5-5M7 20l5-5 5 5');
}
for (const [which, { btn }] of Object.entries(FOLDS))
  $id(btn).addEventListener('click', e => setFolded(which, e.currentTarget.getAttribute('aria-expanded') === 'true'));
// Going to a line opens the panel it is in
$id('codeTestsEd').addEventListener('livetest:jump', () => setFolded('tests', false));
$id('codeEd').addEventListener('livetest:jump', () => setFolded('source', false));
