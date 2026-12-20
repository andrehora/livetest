import { $id } from '../dom.js';
import { setProgress } from '../ui.js';
import { escH, plural } from '../util.js';
import { P, S, active, codeEd, files, job, progressEl, rt, testsEd } from './core.js';
import { runCodeTests } from './run.js';

/* ---------- Results: one row per test, as in the other modes ----------
   Before a run the rows come from reading the file; once the runner has
   collected, from the runner, so a parametrized test shows each of its cases.
   The worker reports each test as it starts and ends, which is what the rows
   and their dots follow; code/run.js passes them on (onTest) and counts the
   run itself. */
export const resultsEl = $id('codeResults');
resultsEl.innerHTML = '<p class="code-note" hidden></p><div class="code-list"></div>';
const noteEl = resultsEl.firstChild, listEl = resultsEl.lastChild;
const countEl = $id('codeCount');
let tests = [], collectError = null, runTarget = null;
// The tests the last run covered, in order, for its progress; null until a
// run, and again once the file is edited
let runIds = null;
// How each test ended in every repetition of the last run, for its row's bars
// and the flaky badge; only drawn when that run was repeated
const tally = new Map();
let reps = 1;
function paintTally(sec, id){
  const h = reps > 1 ? tally.get(id) || [] : [];
  const box = sec.querySelector('.hist');
  for (const o of h) box.appendChild(document.createElement('i')).className = o === 'passed' ? 'h-pass' : 'h-fail';
  const passes = h.filter(o => o === 'passed').length;
  box.title = h.length ? `Passed ${passes} of ${h.length} runs` : '';
  // As in the site modes: the badge is for a test that went both ways, not one failing now
  sec.querySelector('.flaky').hidden = !(passes > 0 && passes < h.length) || sec.dataset.state === 'failed';
}
const folded = new Set();           // failures you closed; a failure starts open
const CHEV = '<svg class="i" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>';
const editorFor = file => (file === files().code ? codeEd : file === files().tests ? testsEd : null);
// Why a test did not pass, and a link to where: the deepest line of ours the
// traceback went through, which is where the cause usually is.
function detail(sec, { message, frames = [] }){
  const { file, line } = frames.at(-1) || {};
  const d = document.createElement('div');
  d.className = 'code-detail';
  const err = document.createElement('span');
  err.className = 'err'; err.textContent = message || 'Failed';
  d.append(err);
  if (editorFor(file) && line >= 0){
    const at = document.createElement('button');
    at.type = 'button'; at.className = 'ghost small code-at';
    at.textContent = `${file}, line ${line + 1}`;
    at.title = 'Go to the line';
    at.addEventListener('click', () => editorFor(file).jump(line));
    d.append(at);
  }
  sec.append(d);
}
function row(t){
  const sec = document.createElement('section');
  sec.className = 'test';
  sec.dataset.state = t.state;
  sec.innerHTML = `<div class="test-head"><button type="button" class="chev">${CHEV}</button><span class="tstate" aria-hidden="true"></span><h3><button type="button" class="code-name"></button><span class="flaky" hidden title="Passed and failed without changes">flaky</span></h3><span class="hist"></span><span class="ms"></span><button type="button" class="run-one">Run</button></div>`;
  const name = sec.querySelector('.code-name');
  name.textContent = t.name;
  name.title = 'Go to the test';
  name.addEventListener('click', () => testsEd.jump(t.line));
  if (t.ms != null && t.state !== 'running') sec.querySelector('.ms').textContent = `${t.ms} ms`;
  paintTally(sec, t.id);
  const one = sec.querySelector('.run-one');
  one.setAttribute('aria-label', `Run only ${t.name}`);
  one.disabled = !!job;
  one.addEventListener('click', () => runCodeTests(t.id));
  const chev = sec.querySelector('.chev');
  if (t.fail){
    detail(sec, t.fail);
    const fold = c => {
      sec.classList.toggle('collapsed', c);
      chev.setAttribute('aria-expanded', String(!c));
      chev.setAttribute('aria-label', c ? 'Show why' : 'Hide why');
    };
    fold(folded.has(t.id));
    chev.addEventListener('click', () => {
      const c = !sec.classList.contains('collapsed');
      if (c) folded.add(t.id); else folded.delete(t.id);
      fold(c);
    });
  } else chev.classList.add('blank');
  return sec;
}
// Each row's Run is off while a job runs
document.addEventListener('livetest:code-job', () => listEl.querySelectorAll('.run-one').forEach(b => { b.disabled = !!job; }));
// The file's count until every test has run; then grey turns green when all
// passed, red when any failed, and the words say which
let fileCount = 0;
function renderCount(){
  const n = fileCount, states = tests.map(t => t.state);
  const failed = states.filter(x => x === 'failed' || x === 'error').length;
  const passed = states.filter(x => x === 'passed').length;
  const done = states.length && states.every(x => ['passed', 'failed', 'error', 'skipped'].includes(x));
  let text = n ? plural(n, 'test') : 'No tests', cls = 'file-status';
  if (collectError){ text = 'Did not load'; cls += ' bad'; }
  else if (failed){ text = `${failed} of ${states.length} failed`; cls += ' bad'; }
  else if (done && passed){ text = `${passed} passed`; cls += ' good'; }
  countEl.textContent = text;
  countEl.className = cls;
}
function renderResults(){
  renderCount();
  listEl.innerHTML = '';
  if (collectError){
    const sec = document.createElement('section');
    sec.className = 'test'; sec.dataset.state = 'error';
    sec.innerHTML = '<div class="test-head"><span class="chev blank"></span><span class="tstate" aria-hidden="true"></span><h3></h3></div>';
    sec.querySelector('h3').textContent = `${files().tests} did not load. The Output tab has the whole error.`;
    detail(sec, collectError);
    listEl.append(sec);
  }
  if (!tests.length && !collectError) listEl.innerHTML = `<p class="empty">No tests yet. ${P().emptyText(S().framework)}</p>`;
  for (const t of tests) listEl.append(row(t));
}
// What the file defines now, keeping what the last run said about each test
export function readTests(){
  if (!active) return;                // an edit's late re-read, after leaving the mode
  const was = new Map(tests.map(t => [t.id, t]));
  tests = P().testsIn(testsEd.value, files().tests, S().framework).map(t => ({ state: 'idle', ...was.get(t.id), ...t }));
  fileCount = tests.length;
  renderResults();
}
let readTimer;
testsEd.ta.addEventListener('input', () => {
  runIds = null;                      // that run was of that file
  clearTimeout(readTimer); readTimer = setTimeout(readTests, 300);
});
// `line` is where a test is defined; `fail` is where and why it did not pass.
// Whether it was a test of the list starting or ending, which the run counts.
export function onTest(data){
  if (data.type === 'collected'){
    // A run of the whole file replaces the list with what the runner found, in
    // the file's order (unittest runs them alphabetically). A runner that does
    // not know where a test is written leaves that to the file.
    if (runTarget === files().tests){
      const lines = new Map(P().testsIn(testsEd.value, files().tests, S().framework).map(t => [t.id, t.line]));
      tests = data.tests.map(t => ({ ...t, line: t.line ?? lines.get(t.id) ?? 0, state: 'idle' })).sort((x, y) => x.line - y.line);
      runIds = tests.map(t => t.id);
    }
  } else if (data.type === 'collect-error') collectError = data;
  else {
    const t = tests.find(x => x.id === data.id);
    if (!t) return false;
    if (data.type === 'start') t.state = 'running';
    else {
      t.state = data.outcome; t.ms = data.ms;
      t.fail = data.outcome === 'passed' ? null : { message: data.message, frames: data.frames };
      if (data.outcome !== 'skipped'){ if (!tally.has(t.id)) tally.set(t.id, []); tally.get(t.id).push(data.outcome); }
    }
    renderResults();
    return true;
  }
  renderResults();
  return false;
}

/* ---------- A run, as the rows see it ---------- */
// Another example on screen: no rows from a run, and nothing folded
export function clearResults(){ tests = []; collectError = null; folded.clear(); runIds = null; tally.clear(); }
// A run of the whole file or of one test by its id, `times` over
export function startRun(target, times){ runTarget = target; reps = times; tally.clear(); }
// Each repetition starts from the rows it runs back to idle
export function startRepetition(){
  const target = runTarget;
  testsEd.mark(new Set()); codeEd.mark(new Set());
  readTests();
  if (target === files().tests){ collectError = null; for (const t of tests) Object.assign(t, { state: 'idle', ms: null, fail: null }); }
  else { const t = tests.find(x => x.id === target); if (t) Object.assign(t, { state: 'idle', ms: null, fail: null }); }
  runIds = target === files().tests ? tests.map(t => t.id) : [target];
  renderResults();
}
// How many tests a repetition runs
export const runSize = () => runIds?.length || 1;
export const didNotLoad = () => !!collectError;
export const ranWhole = () => runTarget === files().tests;
// How every test ended, over all the repetitions
export const tallied = () => [...tally.values()].flat();
// The lines of `file` that the run's tracebacks went through, counted from 0
const marksIn = (fails, file) => new Set(fails.flatMap(f => f.frames || []).filter(f => f.file === file).map(f => f.line));
// The run over: where it failed marked in the editors, and a test still
// running when it ended never finished
export function endRun(){
  const fails = [collectError, ...tests.map(t => t.fail)].filter(Boolean);
  testsEd.mark(marksIn(fails, files().tests));
  codeEd.mark(marksIn(fails, files().code));
  for (const t of tests) if (t.state === 'running') t.state = 'idle';
  renderResults();
}


/* ---------- The console ---------- */
export const consoleEl = $id('codeConsole');
const summaryEl = $id('codeSummary'), stateEl = $id('codeState');
export function print(line, cls = P().consoleClass(line)){
  // Follow the output only while you are already at the bottom of it
  const atEnd = consoleEl.scrollHeight - consoleEl.scrollTop - consoleEl.clientHeight < 40;
  consoleEl.querySelector('.empty')?.remove();
  consoleEl.insertAdjacentHTML('beforeend', `<span class="l ${cls}">${escH(line) || ' '}</span>`);
  if (atEnd) consoleEl.scrollTop = consoleEl.scrollHeight;
}
// Empty, it says what the runtime is doing; for a run, it is left blank
export function clearConsole(forRun = false){
  consoleEl.innerHTML = '<span class="empty"></span>';
  idle();
  summaryEl.textContent = ''; summaryEl.className = ''; setProgress(null, null, progressEl);
  if (forRun) consoleEl.innerHTML = '';
}
export function setState(text, bad = false){ stateEl.textContent = text; stateEl.classList.toggle('bad', bad); idle(); }
// An empty console says what the runtime is doing, since the first download
// takes a few seconds and Run would otherwise seem to do nothing.
function idle(){
  if (!active) return;
  const { worker, ready } = S();
  const waiting = `Downloading ${rt()}. This takes a few seconds the first time...`;
  const down = `${rt()} is not running. Press Run to try again.`;
  // Results says so only when the runtime is down; a download it leaves to
  // Output and the toolbar. A fresh worker starting for the next run
  // downloads nothing it has not already.
  const known = ready || !!S().versions;
  noteEl.hidden = known || !!worker;
  noteEl.textContent = down;
  const el = consoleEl.querySelector('.empty');
  if (!el) return;
  el.textContent = known ? 'Press Run to run the tests.' : worker ? waiting : down;
  el.classList.toggle('loading', !!worker && !known);
}
