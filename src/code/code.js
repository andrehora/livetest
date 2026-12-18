import { $id, KEY } from '../dom.js';
import { installedName } from '../../examples/code.js';
import { SOURCES } from '../../examples/sources.js';
import { drawChip } from './setup.js';   // the setup chip's pop-up, where these switches live
import { repoIcon } from './repo.js';
import { syncUrl } from '../share.js';
import { mode, setCodeExample } from '../state.js';
import { setProgress, toast } from '../ui.js';
import { escH, holdWidth, plural, runSummary } from '../util.js';
import { CODE_MODES, LANGS, P, S, active, codeEd, creating, exampleOf, files, handlerOf, isExample, isCodeMode, isCodeCreate, job, key, label, codeModeOf, onWorker, progressEl,
  request, rt, session, sessions, setActive, setCreating, setCurrentView, setJob, shipped, shows, testsEd, NEW, isSaved, view, writtenFor } from './core.js';
import { coverLesson, coverage, renderCoverage, setCoverage } from './coverage.js';
import { createEl, endCheck, renderCreate, resetCreate } from './create.js';
import { forgetSolved, lessonEl, renderLesson, resetLesson } from './practice.js';
import { endHunt, listMutations, markMutants, mutationEl, resetMutation } from './mutation.js';
import { endRanking, listRanking, rankEl } from './ranking.js';
import { listSmells, resetSmells, scanAll, smellView, smellsEl } from './smells.js';

/* ---------- The code modes' panels, and what runs them ----------
   code/core.js holds what every panel shares (the profiles, the sessions, the
   two editors and the state they all read); each grader's tab is its own
   module (coverage, ranking, mutation, smells, create, beside this one). This is the rest:
   Results, the console, the runtime and the jobs it runs, and moving between
   examples, frameworks and languages. */

/* ---------- Results: one row per test, as in the other modes ----------
   Before a run the rows come from reading the file; once the runner has
   collected, from the runner, so a parametrized test shows each of its cases.
   The worker reports each test as it starts and ends, which is what the rows
   and their dots follow. */
const resultsEl = $id('codeResults');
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
function readTests(){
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
function onTest(data){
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
    if (!t) return;
    if (data.type === 'start'){
      t.state = 'running';
      // The head counts the run the way the site modes' does, every repetition in it
      const n = runIds?.length || 1, before = (rep - 1) * n;
      summaryEl.textContent = `Running ${before + Math.min(++started, n)} of ${n * reps}` + (reps > 1 ? ` · repetition ${rep} of ${reps}` : '');
      setProgress((before + started - 1) / (n * reps), null, progressEl);
    }
    else {
      t.state = data.outcome; t.ms = data.ms;
      t.fail = data.outcome === 'passed' ? null : { message: data.message, frames: data.frames };
      ran.push(data.outcome);
      if (data.outcome !== 'skipped'){ if (!tally.has(t.id)) tally.set(t.id, []); tally.get(t.id).push(data.outcome); }
      const n = runIds?.length || 1;
      setProgress(((rep - 1) * n + ran.length) / (n * reps), null, progressEl);
    }
  }
  renderResults();
}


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


/* ---------- The console ---------- */
const consoleEl = $id('codeConsole'), summaryEl = $id('codeSummary'), stateEl = $id('codeState');
const runBtn = $id('codeRun');
let out = [];
function print(line, cls = P().consoleClass(line)){
  out.push(line);
  // Follow the output only while you are already at the bottom of it
  const atEnd = consoleEl.scrollHeight - consoleEl.scrollTop - consoleEl.clientHeight < 40;
  consoleEl.querySelector('.empty')?.remove();
  consoleEl.insertAdjacentHTML('beforeend', `<span class="l ${cls}">${escH(line) || ' '}</span>`);
  if (atEnd) consoleEl.scrollTop = consoleEl.scrollHeight;
}
function clearConsole(){
  out = [];
  consoleEl.innerHTML = '<span class="empty"></span>';
  idle();
  summaryEl.textContent = ''; summaryEl.className = ''; setProgress(null, null, progressEl);
}
function setState(text, bad = false){ stateEl.textContent = text; stateEl.classList.toggle('bad', bad); idle(); }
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


/* ---------- The runtime ---------- */
export function boot(m = active){
  const s = session(m), p = CODE_MODES[m];
  if (s.worker) return;
  s.ready = false;
  s.worker = p.worker(s.framework, s.lang);
  if (m === active && !s.versions) setState(`Downloading ${rt(m)}…`);
  s.worker.onmessage = ({ data }) => {
    // A worker for the mode not on screen only gets itself ready
    if (data.type === 'ready'){ s.ready = true; s.versions = data.versions; }
    if (m === active) handlerOf(data.type)?.(data);
  };
  // The worker's own script, or the runtime's, did not load: nothing to talk to
  s.worker.onerror = e => {
    e.preventDefault();
    if (m === active) fail(`${rt(m)} did not download. Check your connection, then press Run to try again.`);
    else { s.worker?.terminate(); s.worker = null; }
  };
}
onWorker(['status'], data => setState(data.text));
onWorker(['ready'], () => {
  const s = S();
  setState(label());
  if (s.pending){ t0 = performance.now(); s.worker.postMessage(s.pending); s.pending = null; }
  listMutations();
  listSmells();
  if (view === 'smells' && smellView === 'all') scanAll();
});
onWorker(['out'], data => print(data.line));
onWorker(['collected', 'collect-error', 'start', 'result'], onTest);
// Repeated, a run that ended with every test run goes again: 0 all passed, 1 some failed
onWorker(['done'], data => ((data.code === 0 || data.code === 1) && !collectError && rep < reps ? again() : finish(data.code)));
onWorker(['error'], data => fail(data.message));
// Throw the worker away; a profile whose worker is cheap starts each run on a
// fresh one, so no test can leave anything behind for the next.
function drop(m = active){
  const s = session(m);
  s.worker?.terminate(); s.worker = null; s.ready = false; s.pending = null;
}
/* ---------- Jobs: a run, the mutations, every example's coverage, or Create's check ----------
   One at a time (`job`). Each begins by saying so, which every button and
   panel reads, and sends its message to the runtime, now or once it is ready.
   It settles when it ends; a profile whose worker is cheap (`fresh`) then
   starts a new one, since a job may have run many runners in it. Stopped or
   failed, each kind ends in its own words (ENDS). */
export function begin(kind){ setJob(kind); syncButtons(); }
export function send(msg){
  const s = S();
  boot();
  if (s.ready) s.worker.postMessage(msg);
  else { s.pending = msg; if (job === 'run' && rep === 1) print(`Waiting for ${rt()} to load…`, 'muted'); }
}
export function settle(finished){
  setJob(null); syncButtons();
  if (finished && P().fresh){ drop(); boot(); }
}
const ENDS = {
  run: {
    stopped: () => { print(`Stopped. ${rt()} is starting again for the next run.`, 'muted'); finish(null); },
    failed: message => { print(message, 'bad'); finish(null, 'Did not run'); }
  },
  mutate: { stopped: () => endHunt('Stopped. The mutations not checked yet were left as they were.'), failed: message => endHunt(message) },
  cover: { stopped: () => endRanking('Stopped. Choose All examples again to measure every example.'), failed: message => endRanking(message) },
  check: { stopped: () => endCheck({ note: 'Stopped before the check finished. Press Check to start again.' }), failed: message => endCheck({ note: message }) }
};
function fail(message){
  drop();
  setState(`${rt()} is not running`, true);
  if (job) ENDS[job].failed(message);
  else toast(message);
}
// Each panel disables its own buttons while a job runs (livetest:code-job)
function syncButtons(){
  // While a job runs, Run is Stop, as wide as it was
  holdWidth(runBtn, !!job);
  runBtn.classList.toggle('primary', !job);
  runBtn.querySelector('.lbl').textContent = job ? 'Stop' : 'Run tests';
  runBtn.querySelector('.ic-play').toggleAttribute('hidden', !!job);
  runBtn.querySelector('.ic-stop').toggleAttribute('hidden', !job);
  runBtn.title = job ? 'Stop (Esc)' : `Run tests (${KEY}+Enter)`;
  listEl.querySelectorAll('.run-one').forEach(b => { b.disabled = !!job; });
  document.dispatchEvent(new CustomEvent('livetest:code-job'));
}
// The lines of `file` that the run's tracebacks went through, counted from 0
const marksIn = (fails, file) => new Set(fails.flatMap(f => f.frames || []).filter(f => f.file === file).map(f => f.line));
// The exit code: 0 all passed, 1 some failed, 5 none collected; null when it
// never finished, which `note` then says why.
function finish(code, note = 'Stopped'){
  settle(code != null);
  // What the head says is what the site modes' says: a skipped test did not run
  const secs = ((spent + performance.now() - t0) / 1000).toFixed(1);
  const counted = ran.filter(o => o !== 'skipped'), passed = counted.filter(o => o === 'passed').length;
  // Stopped, the test it stopped in counts as one that ran, as in the site modes
  const said = code == null && note === 'Stopped' ? runSummary({ ran: Math.max(counted.length, started), passed, secs, stopped: true })
    : code === 5 ? { text: 'No tests found', ok: false }
    : collectError ? { text: 'The tests did not load', ok: false }
    : code == null ? { text: note, ok: false }
    : reps > 1 ? repeated(secs)
    : runSummary({ ran: counted.length, passed, secs });
  summaryEl.textContent = said.text;
  summaryEl.className = said.ok ? 'ok' : 'bad';
  setProgress(code == null ? null : 1, said.ok ? 'ok' : 'bad', progressEl);
  const fails = [collectError, ...tests.map(t => t.fail)].filter(Boolean);
  testsEd.mark(marksIn(fails, files().tests));
  codeEd.mark(marksIn(fails, files().code));
  // A test still running when the run ended never finished
  for (const t of tests) if (t.state === 'running') t.state = 'idle';
  renderResults();
  if (!coverage) setCoverage(null, code == null ? 'The run did not finish, so nothing was measured. Run the tests again.' : '');
  // What Practice's goals are read from (code/practice.js)
  if (code != null) document.dispatchEvent(new CustomEvent('livetest:code-ran', {
    detail: { whole: runTarget === files().tests, ok: said.ok && !collectError, passed, ran: counted.length, reps }
  }));
}

// The summary counts the runs and names no test, as the site modes' does: which
// test went both ways is the row's own badge to carry
function repeated(secs){
  const all = [...tally.values()].flat(), passed = all.filter(o => o === 'passed').length;
  return { text: `${passed} of ${all.length} runs passed over ${reps} repetitions (${secs}s)`, ok: passed === all.length };
}

// The whole file, or one test by its id (what the Run on its row does), as
// many times as Repeat says
const repeatEl = $id('codeRepeat');
let ran = [];                       // how each test this repetition reported ended
let started = 0, t0 = 0;            // tests begun this repetition, and when it began
let reps = 1, rep = 1, spent = 0;   // repetitions asked for, the one running, and the time the others took
export function runCodeTests(target = files().tests){
  if (job || !active) return;
  begin('run');
  runTarget = target; reps = shows('repeat') ? Number(repeatEl.value) || 1 : 1; rep = 1; spent = 0; tally.clear();
  clearConsole(); consoleEl.innerHTML = '';
  summaryEl.textContent = 'Running…'; summaryEl.className = ''; setProgress(0, null, progressEl);
  repetition();
}
// The next repetition, on a fresh worker when the profile starts each run on one
function again(){
  spent += performance.now() - t0; rep++;
  if (P().fresh){ drop(); boot(); }
  print(`Repetition ${rep} of ${reps}`, 'muted');
  repetition();
}
function repetition(){
  const target = runTarget;
  ran = []; started = 0; t0 = performance.now();
  testsEd.mark(new Set()); codeEd.mark(new Set());
  readTests();
  if (target === files().tests){ collectError = null; for (const t of tests) Object.assign(t, { state: 'idle', ms: null, fail: null }); }
  else { const t = tests.find(x => x.id === target); if (t) Object.assign(t, { state: 'idle', ms: null, fail: null }); }
  runIds = target === files().tests ? tests.map(t => t.id) : [target];
  renderResults();
  setCoverage(null);
  send(request({ target }));
}
function stopCodeTests(){
  if (!job) return;
  const stopped = job;
  drop();
  ENDS[stopped].stopped();
  boot();
}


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
    tests = []; collectError = null; folded.clear(); runIds = null; tally.clear();
    clearConsole(); readTests(); setCoverage(null);
    resetMutation();
    resetSmells();
    if (view === 'smells' && smellView === 'all') scanAll();
    listRanking();
    renderCreate();
    resetLesson();
    if (!job) runBtn.title = `Run tests (${KEY}+Enter)`;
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
function askRun(){
  if (job || !active) return;
  runCodeTests();
}
runBtn.addEventListener('click', () => (job ? stopCodeTests() : askRun()));
document.addEventListener('keydown', e => {
  if (!isCodeMode(mode)) return;
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter'){ e.preventDefault(); askRun(); }
  if (e.key === 'Escape' && job) stopCodeTests();
});

