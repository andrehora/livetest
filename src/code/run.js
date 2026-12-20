import { $id, KEY } from '../dom.js';
import { mode } from '../state.js';
import { setProgress, toast } from '../ui.js';
import { holdWidth, runSummary } from '../util.js';
import { CODE_MODES, P, S, active, files, handlerOf, isCodeMode, job, label, onWorker, progressEl, request, rt, session, setJob, shows, view } from './core.js';
import { coverage, setCoverage } from './coverage.js';
import { endCheck } from './create.js';
import { endHunt, listMutations } from './mutation.js';
import { endRanking } from './ranking.js';
import { clearConsole, didNotLoad, endRun, onTest, print, ranWhole, runSize, setState, startRepetition, startRun, tallied } from './results.js';
import { listSmells, scanAll, smellView } from './smells.js';

/* ---------- The code modes' runtime, and the jobs it runs ----------
   Each mode's worker (code/python/worker.js, code/js/worker.js), started
   and thrown away here, and what it is asked: a run, repeated or of one
   test, or a grader's job. The rows and the console are code/results.js's. */
const summaryEl = $id('codeSummary'), runBtn = $id('codeRun');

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
onWorker(['collected', 'collect-error', 'start', 'result'], data => {
  if (!onTest(data)) return;
  const n = runSize(), before = (rep - 1) * n;
  if (data.type === 'start'){
    // The head counts the run the way the site modes' does, every repetition in it
    summaryEl.textContent = `Running ${before + Math.min(++started, n)} of ${n * reps}` + (reps > 1 ? ` · repetition ${rep} of ${reps}` : '');
    setProgress((before + started - 1) / (n * reps), null, progressEl);
  } else {
    ran.push(data.outcome);
    setProgress((before + ran.length) / (n * reps), null, progressEl);
  }
});
// Repeated, a run that ended with every test run goes again: 0 all passed, 1 some failed
onWorker(['done'], data => ((data.code === 0 || data.code === 1) && !didNotLoad() && rep < reps ? again() : finish(data.code)));
onWorker(['error'], data => fail(data.message));
// Throw the worker away; a profile whose worker is cheap starts each run on a
// fresh one, so no test can leave anything behind for the next.
export function drop(m = active){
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
  document.dispatchEvent(new CustomEvent('livetest:code-job'));
}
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
    : didNotLoad() ? { text: 'The tests did not load', ok: false }
    : code == null ? { text: note, ok: false }
    : reps > 1 ? repeated(secs)
    : runSummary({ ran: counted.length, passed, secs });
  summaryEl.textContent = said.text;
  summaryEl.className = said.ok ? 'ok' : 'bad';
  setProgress(code == null ? null : 1, said.ok ? 'ok' : 'bad', progressEl);
  endRun();
  if (!coverage) setCoverage(null, code == null ? 'The run did not finish, so nothing was measured. Run the tests again.' : '');
  // What Practice's goals are read from (code/practice.js)
  if (code != null) document.dispatchEvent(new CustomEvent('livetest:code-ran', {
    detail: { whole: ranWhole(), ok: said.ok && !didNotLoad(), passed, ran: counted.length, reps }
  }));
}

// The summary counts the runs and names no test, as the site modes' does: which
// test went both ways is the row's own badge to carry
function repeated(secs){
  const all = tallied(), passed = all.filter(o => o === 'passed').length;
  return { text: `${passed} of ${all.length} runs passed over ${reps} repetitions (${secs}s)`, ok: passed === all.length };
}

// The whole file, or one test by its id (what the Run on its row does), as
// many times as Repeat says
const repeatEl = $id('codeRepeat');
let runTarget = null;
let ran = [];                       // how each test this repetition reported ended
let started = 0, t0 = 0;            // tests begun this repetition, and when it began
let reps = 1, rep = 1, spent = 0;   // repetitions asked for, the one running, and the time the others took
export function runCodeTests(target = files().tests){
  if (job || !active) return;
  begin('run');
  runTarget = target; reps = shows('repeat') ? Number(repeatEl.value) || 1 : 1; rep = 1; spent = 0;
  startRun(target, reps);
  clearConsole(true);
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
  ran = []; started = 0; t0 = performance.now();
  startRepetition();
  setCoverage(null);
  send(request({ target: runTarget }));
}
export function stopCodeTests(){
  if (!job) return;
  const stopped = job;
  drop();
  ENDS[stopped].stopped();
  boot();
}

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
