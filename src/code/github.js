import { $id } from '../dom.js';
import { setMode } from '../modes.js';
import { applyFramework } from '../share.js';
import { mode } from '../state.js';
import { toast } from '../ui.js';
import { holdWidth } from '../util.js';
import { selectExample } from './code.js';
import { CODE_MODES, addExamples, codeModeOf, inLang, isCodeMode, isPractice, session } from './core.js';
import { detectFramework, githubId, pairFiles, parseRepo, rewriteImports } from './repo.js';
import { LOGOS } from './logos.js';

/* ---------- A GitHub repo's code and tests, as examples ----------
   The bar's Open (picker.js) asks for "owner/name". The repo's files are
   listed with GitHub's API (two requests, of the 60 an hour it allows
   without a token), each test file is paired with its code by name
   (code/repo.js), and every pair is an example of the mode of its language,
   in a group named after the repo. A file is fetched the first time its
   example shows, from raw.githubusercontent.com, which has no such limit.
   Python and JS/TS: E2E has nothing to pair. For the tab's session, the
   repos opened and the files fetched are kept in sessionStorage
   (`live-test-runner:github`), so a reload opens them again without asking
   GitHub; closing the tab, or Reset, forgets them. */

const API = 'https://api.github.com/repos/', RAW = 'https://raw.githubusercontent.com/';
// The mode each language's pairs go to
const MODE_OF = { python: 'python', js: 'javascript', ts: 'javascript' };

// What went wrong, worded for the person who typed the name
export class RepoError extends Error {}
// Loading stopped by the person who started it (the form's Stop)
export class Stopped extends Error {}
const halt = signal => { if (signal?.aborted) throw new Stopped(); };
async function get(url, repo, as = 'json', signal = null){
  let r;
  try { r = await fetch(url, { signal }); }
  catch { halt(signal); throw new RepoError('GitHub did not answer. Check your connection, then try again.'); }
  if (r.status === 404) throw new RepoError(`No public repo ${repo} on GitHub. Check the spelling.`);
  if (r.status === 403 || r.status === 429) throw new RepoError("GitHub's limit of 60 requests an hour was reached. Try again later.");
  if (!r.ok) throw new RepoError(`GitHub answered ${r.status}. Try again later.`);
  return as === 'json' ? r.json() : r.text();
}
const encodePath = p => p.split('/').map(encodeURIComponent).join('/');
// The owner's picture, small, as a data URL: the page shows inline images
// only. None if it does not load; the repo opens without it
async function avatarOf(info, signal){
  const url = info.owner?.avatar_url;
  if (typeof url !== 'string' || !url.startsWith('https://avatars.githubusercontent.com/')) return null;
  try {
    const r = await fetch(`${url}${url.includes('?') ? '&' : '?'}s=32`, { signal });
    const blob = r.ok && await r.blob();
    if (!blob || !blob.type.startsWith('image/') || blob.size > 20000) return null;
    return await new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result); fr.onerror = reject;
      fr.readAsDataURL(blob);
    });
  } catch { return null; }
}

/* ---------- Kept for the session ---------- */
export const GITHUB = 'live-test-runner:github';
// { v, repos: [{ repo, branch, avatar, pairs: [{ lang, code, tests, framework }], total }], files: { "<repo>@<branch>:<path>": text } },
// `pairs` the ones that passed, and `files` theirs alone. What an older LiveTest kept (another `v`) is
// left: its pairs were never run, so the repo is loaded and checked again.
const V = 3;
const fileKey = (repo, branch, path) => `${repo}@${branch}:${path}`;
let kept = { v: V, repos: [], files: {} };
try {
  const k = JSON.parse(sessionStorage.getItem(GITHUB) || 'null');
  if (k?.v === V && Array.isArray(k.repos) && k.files && typeof k.files === 'object') kept = k;
  // Files of pairs that did not pass, as a LiveTest before this one kept them, go
  const theirs = new Set(kept.repos.flatMap(r => (r.pairs || []).flatMap(p => [fileKey(r.repo, r.branch, p.code), fileKey(r.repo, r.branch, p.tests)])));
  for (const at of Object.keys(kept.files)) if (!theirs.has(at)) delete kept.files[at];
} catch {}
// A full sessionStorage keeps what it has: the file is fetched again next time
const keep = () => { try { sessionStorage.setItem(GITHUB, JSON.stringify(kept)); } catch {} };
// Reset forgets every repo kept (main.js); those open stay until a reload
export function forgetRepos(){
  kept = { v: V, repos: [], files: {} };
  try { sessionStorage.removeItem(GITHUB); } catch {}
}

// One pair's entry: its files fetched once, the test file's imports pointed
// at the code beside it, and its framework read off the test file. Its files
// are kept for the session only once it passed (`passed`, or keepFiles()).
// `signal` stops its fetches while it is checked
function entryOf(repo, branch, pair, passed = false, signal = null){
  const cache = {}, texts = {};
  const at = which => fileKey(repo, branch, pair[which]);
  const fetchFile = which => (cache[which] ||= (async () => {
    if (typeof kept.files[at(which)] === 'string') return kept.files[at(which)];
    const text = texts[which] = await get(`${RAW}${repo}/${encodePath(branch)}/${encodePath(pair[which])}`, repo, 'text', signal);
    if (passed){ kept.files[at(which)] = text; keep(); }
    return text;
  })().catch(e => { delete cache[which]; throw e; }));
  const entry = { name: pair.tests, teaches: '', group: repo, flaky: false, frameworks: null, installed: null };
  entry.github = {
    repo, branch, ...pair,
    framework: pair.framework ?? null, // known once the test file is read
    url: which => `https://github.com/${repo}/blob/${encodePath(branch)}/${encodePath(pair[which])}`,
    load: async which => (which === 'tests' ? rewriteImports(await fetchFile('tests'), pair) : fetchFile('code')),
    detect: async () => {
      if (entry.github.framework) return;
      const fw = detectFramework(await fetchFile('tests'), pair.lang);
      entry.github.framework = fw;
    },
    // It passed: its files, fetched while it was checked, are kept from now on
    keepFiles: () => {
      passed = true;
      for (const which of ['code', 'tests']) if (typeof texts[which] === 'string') kept.files[at(which)] = texts[which];
    }
  };
  return entry;
}

/* ---------- Checking: only the pairs that pass are listed ----------
   Once a repo is listed, every pair's files are fetched and its tests run
   quietly, in workers of their own, so the panels stay free meanwhile. A pair
   whose tests all pass is an example; one that fails, does not load or runs
   too long is left out. */
// A repo with more pairs than this is not checked: each pair is two files
// fetched and a run, and more would take minutes
export const MAX_PAIRS = 500;
// A pair whose tests run longer than this is left out: its worker is thrown away
const TOO_LONG = { python: 30000, javascript: 10000 };
function checker(m, fw, lang, signal){
  let w, ready, answer = null;
  const boot = () => {
    w = CODE_MODES[m].worker(fw, lang);
    ready = new Promise((resolve, reject) => {
      w.onerror = e => { e.preventDefault?.(); reject(new Error('The worker did not start')); answer?.(null); };
      w.onmessage = ({ data }) => {
        if (data.type === 'ready') resolve();
        else if (data.type === 'checked') answer?.(data.results);
        else if (data.type === 'error'){ if (answer) answer(null); else reject(new Error(data.message)); }
      };
    });
    ready.catch(() => {});
  };
  boot();
  return {
    async check(msg){
      try { await ready; } catch { return null; }
      // Stopped: the answer is not waited for (checkAll throws, and closes the worker)
      return new Promise(resolve => {
        const stop = () => answer?.(null);
        const timer = setTimeout(() => { answer = null; w.terminate(); boot(); resolve(null); }, TOO_LONG[m]);
        answer = r => { clearTimeout(timer); signal?.removeEventListener('abort', stop); answer = null; resolve(r); };
        signal?.addEventListener('abort', stop);
        if (signal?.aborted) stop(); else w.postMessage(msg);
      });
    },
    close: () => w.terminate()
  };
}
const passes = results => !!results && Object.keys(results).length > 0 && Object.values(results).every(Boolean);
const base = path => path.slice(path.lastIndexOf('/') + 1);
// Each pair's files fetched, a few at a time, its framework read off its
// tests: `x.files` settles once they are in (null if they did not load, or
// it was stopped first). `boot(x)` once a pair's framework is known, so its
// runner starts while the rest are fetched.
function fetchAll(entries, signal, boot){
  const settle = entries.map(x => { let done; x.files = new Promise(r => { done = r; }); return done; });
  let i = 0;
  const one = async () => {
    while (i < entries.length && !signal?.aborted){
      const k = i++, gh = entries[k].entry.github;
      try {
        await gh.detect();
        boot(entries[k]);
        settle[k]({ code: await gh.load('code'), tests: await gh.load('tests') });
      } catch { settle[k](null); }
    }
  };
  const rest = () => settle.forEach(done => done(null));
  signal?.addEventListener('abort', rest, { once: true });     // the checks stop at once, their workers closed
  Promise.all(Array.from({ length: 8 }, one)).then(rest);
}
// Every pair checked, one after another, each once its files are in;
// `progress(done, total)` after each. Stopped (`signal`), it throws Stopped,
// its workers thrown away
async function checkAll(repo, branch, pairs, progress, signal){
  const entries = pairs.map(pair => ({ pair, entry: entryOf(repo, branch, pair, false, signal) }));
  const checkers = new Map();
  const runner = x => {
    const m = MODE_OF[x.pair.lang], fw = x.entry.github.framework, at = `${m}/${fw}/${x.pair.lang}`;
    if (!checkers.has(at) && !signal?.aborted) checkers.set(at, checker(m, fw, x.pair.lang, signal));
    return checkers.get(at);
  };
  progress(0, entries.length);
  fetchAll(entries, signal, runner);
  let done = 0;
  try {
    for (const x of entries){
      const files = await x.files;
      halt(signal);
      if (files){
        const fw = x.entry.github.framework, code = base(x.pair.code), tests = base(x.pair.tests);
        const results = await runner(x).check({ check: true, example: githubId(repo, x.pair.tests),
          files: { [code]: files.code, [tests]: files.tests }, target: tests, framework: fw });
        halt(signal);
        x.ok = passes(results);
      }
      progress(++done, entries.length);
    }
  } finally { for (const c of checkers.values()) c.close(); }
  return entries.filter(x => x.ok);
}

// Each repo listed once, by its name in any case: what it added to each
// mode, and how many of its pairs were checked and passed
const loaded = new Map();
// Stopped, it gives up at once, whatever it was waiting for
async function fetchRepo(name, progress, signal){
  const stopped = new Promise((_, reject) => signal?.addEventListener('abort', () => reject(new Stopped()), { once: true }));
  stopped.catch(() => {});
  try { return await Promise.race([fetchChecked(name, progress, signal), stopped]); }
  catch (e) { halt(signal); throw e; }               // a body cut short by Stop is Stopped too
}
async function fetchChecked(name, progress, signal){
  const info = await get(API + name, name, 'json', signal);
  const repo = info.full_name, branch = info.default_branch;
  const avatar = avatarOf(info, signal);
  const tree = await get(`${API}${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`, repo, 'json', signal);
  // GitHub lists only so many files: a repo cut short would miss pairs unsaid
  if (tree.truncated) throw new RepoError(`${repo} has too many files for GitHub to list. Try a smaller repo.`);
  const pairs = pairFiles((tree.tree || []).filter(t => t.type === 'blob').map(t => t.path));
  if (!pairs.length) throw new RepoError(`No pairs in ${repo}. A test file pairs with its code by name: app.py and test_app.py, or app.js and app.test.js.`);
  if (pairs.length > MAX_PAIRS) throw new RepoError(`${repo} has ${pairs.length} test files. LiveTest opens repos with up to ${MAX_PAIRS}. Try a smaller repo.`);
  const passed = await checkAll(repo, branch, pairs, (done, total) => progress?.(repo, done, total), signal);
  if (!passed.length) throw new RepoError(`Found ${pairs.length} ${pairs.length === 1 ? 'test file' : 'test files'} in ${repo}. None passed.`);
  // Each with its framework, so the setup chip knows it before its files are read again
  const kept1 = { repo, branch, avatar: await avatar, pairs: passed.map(x => ({ ...x.pair, framework: x.entry.github.framework })), total: pairs.length };
  kept.repos = [...kept.repos.filter(r => r.repo !== repo), kept1];
  for (const x of passed) x.entry.github.keepFiles();
  keep();
  return register(kept1, passed.map(x => x.entry));
}
// A repo's passing pairs as examples, each in the mode of its language
function register({ repo, branch, avatar, pairs, total }, entries = pairs.map(pair => entryOf(repo, branch, pair, true))){
  const added = { python: [], javascript: [] };
  const pic = typeof avatar === 'string' && avatar.startsWith('data:image/') ? avatar : null;
  for (const e of entries) e.github.avatar = pic;
  pairs.forEach((pair, i) => added[MODE_OF[pair.lang]].push([githubId(repo, pair.tests), entries[i]]));
  for (const [m, list] of Object.entries(added)) if (list.length) addExamples(m, list);
  document.dispatchEvent(new CustomEvent('livetest:examples'));
  return { repo, total: total ?? pairs.length, passed: pairs.length,
    ids: { python: added.python.map(([id]) => id), javascript: added.javascript.map(([id]) => id) } };
}

// The repos kept from earlier in the session, back as they were: main.js
// asks before it reads the link, which may name one of their pairs
export function restoreRepos(){
  for (const r of kept.repos){
    try {
      if (!parseRepo(r.repo) || typeof r.branch !== 'string' || !Array.isArray(r.pairs)) continue;
      loaded.set(r.repo.toLowerCase(), Promise.resolve(register(r)));
    } catch {}
  }
}

// Opens a repo in the code mode on screen, on `select` if it is one of its
// pairs that passed, else on its first; `hash`, a link being opened, then
// names the framework. `progress(repo, done, total)` while its pairs are checked.
// `signal` stops it: it throws Stopped, and the repo is not listed.
export async function openRepo(text, { select = null, hash = null, progress = null, signal = null } = {}){
  const name = parseRepo(text);
  if (!name) throw new RepoError('Type the repo as owner/name, for example TheAlgorithms/Python.');
  const key = name.toLowerCase();
  if (!loaded.has(key)) loaded.set(key, fetchRepo(name, progress, signal).catch(e => { loaded.delete(key); throw e; }));
  const { repo, ids, total, passed } = await loaded.get(key);
  const said = { repo, total, passed };
  let m = codeModeOf(mode);
  if (!m || isPractice(mode)) return said;
  // None in the language on screen: the one its pairs are in, as Python to JS/TS
  if (!ids[m].length){ m = m === 'python' ? 'javascript' : 'python'; setMode(m); }
  const mine = ids[m];
  // The first in the language on screen (JS/TS's JavaScript or TypeScript), if it has one
  const id = mine.includes(select) ? select : mine.find(i => inLang(m, i)) ?? mine[0];
  // Its framework is the test file's to say, before it opens
  try { await CODE_MODES[m].examples[id].github.detect(); } catch { /* show() says it did not load */ }
  if (codeModeOf(mode) !== m) return said;
  await selectExample(id);
  if (hash) applyFramework(mode, hash);
  return said;
}

// What was loaded and how many passed, the ones listed. It alone stays 10
// seconds, or until closed
const news = text => toast(text, { ms: 10000, closable: true });
// with how many passed in green
const loadedNews = ({ repo, total, passed }) => {
  const said = document.createDocumentFragment();
  const ok = Object.assign(document.createElement('span'), { className: 'toast-pass', textContent: `${passed} passed.` });
  said.append(`Found ${total} ${total === 1 ? 'test file' : 'test files'} in ${repo}. `, ok);
  return said;
};
const checking = (repo, done, total) => `Checking ${done} of ${total}…`;

/* ---------- The form, in a dialog over the page ----------
   The switch's Open opens it before a repo is open, the picker's Open
   another repo after (picker.js asks with livetest:ask-repo, and presses
   Open while it shows: livetest:repo-form); it closes back onto the
   switch's Open, or the picker that held Open another repo. */
const dlg = $id('repoDlg'), form = $id('repoForm'), input = $id('repoInput');
const errorEl = $id('repoError'), openBtn = $id('repoOpen'), help = $id('repoHelp'), statusEl = $id('repoStatus');
const askers = [$id('srcGithub'), $id('repoMore')];
let asker = askers[0];
const setError = text => {
  errorEl.textContent = text;
  if (text) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
};
function showForm(from){
  asker = from || askers[0];
  if (!dlg.open) dlg.showModal();
  showTry();
  document.dispatchEvent(new CustomEvent('livetest:repo-form', { detail: { open: true } }));
  setError('');
  if (!busy) statusEl.textContent = '';
  input.focus();
  input.select();
}
function hideForm(refocus){
  if (!dlg.open) return;
  dlg.close();
  document.dispatchEvent(new CustomEvent('livetest:repo-form', { detail: { open: false } }));
  if (refocus) asker.focus();
}
// While a repo loads, Open is Stop, as wide as it was, and the line beside it
// says how far it got. Stop, Esc or Cancel stops it.
let busy = null;                                     // the loading's AbortController
const setBusy = b => {
  busy = b;
  holdWidth(openBtn, !!b);
  openBtn.type = b ? 'button' : 'submit';            // Enter in the box does not stop it
  openBtn.classList.toggle('primary', !b);
  openBtn.textContent = b ? 'Stop' : 'Open';
  openBtn.title = b ? 'Stop (Esc)' : '';
  form.setAttribute('aria-busy', String(!!b));
  if (b) statusEl.textContent = 'Opening…';
};
const stopLoading = () => { busy?.abort(); };
// Once stopped it is Open again before the click is done: the click must not submit
openBtn.addEventListener('click', e => { if (busy){ e.preventDefault(); stopLoading(); } });
document.addEventListener('livetest:ask-repo', ({ detail }) => showForm(detail?.from));
// Cancel, or the × at the top: a repo loading stops
for (const b of ['repoCancel', 'repoClose']) $id(b).addEventListener('click', () => { stopLoading(); hideForm(true); });
form.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  e.preventDefault(); e.stopPropagation();
  if (busy) stopLoading(); else hideForm(true);
});
// The browser's own Esc, should the form not have had it
dlg.addEventListener('cancel', e => { e.preventDefault(); if (busy) stopLoading(); else hideForm(true); });
// A click on the backdrop closes it; a repo loading goes on, and says when it is in
dlg.addEventListener('click', e => { if (e.target === dlg) hideForm(false); });
// The form's ?: how pairs are found and run, in a dialog over it
$id('repoHelpBtn').addEventListener('click', () => help.showModal());
$id('repoHelpClose').addEventListener('click', () => help.close());
help.addEventListener('click', e => { if (e.target === help) help.close(); });
input.addEventListener('input', () => { setError(''); if (!busy) statusEl.textContent = ''; });
// An example to try puts its name in the box, for Open to open
form.querySelectorAll('[data-repo]').forEach(b => b.addEventListener('click', () => {
  input.value = b.dataset.repo;
  setError('');
  input.focus();
}));
// The repos to try: those in the language on screen, or with More every one;
// Fewer goes back to the language's
const more = $id('repoTryMore');
// Each language's name with its logo before it, Python's gradients renamed as the guide's are
const LOGO_OF = { python: LOGOS.python.replaceAll('python-original-', 'repo-try-python-'), js: LOGOS.javascript, ts: LOGOS.typescript };
form.querySelectorAll('.repo-try-row[data-lang] > span').forEach(s => s.insertAdjacentHTML('afterbegin', LOGO_OF[s.parentElement.dataset.lang]));
// A name cut short to fit shows whole in its tooltip
form.querySelectorAll('.repo-try-list [data-repo]').forEach(b => { b.title ||= b.dataset.repo; });
function showTry(){
  const all = more.getAttribute('aria-expanded') === 'true';
  const m = codeModeOf(mode), lang = m === 'python' ? 'python' : m && session(m).lang;
  const rows = [...form.querySelectorAll('.repo-try-row[data-lang]')];
  const mine = rows.some(r => r.dataset.lang === lang);
  rows.forEach(r => { r.hidden = !all && mine && r.dataset.lang !== lang; });
  form.querySelectorAll('[data-more]').forEach(b => { b.hidden = !all; });
  $id('repoTry').classList.toggle('all', all);
}
more.addEventListener('click', () => {
  const all = more.getAttribute('aria-expanded') !== 'true';
  more.setAttribute('aria-expanded', String(all));
  more.textContent = all ? 'Fewer' : 'More';
  showTry();
});
form.addEventListener('submit', async e => {
  e.preventDefault();
  if (busy) return;
  const stopper = new AbortController();
  setBusy(stopper);
  try {
    const said = await openRepo(input.value, { signal: stopper.signal,
      progress: (repo, done, total) => { statusEl.textContent = checking(repo, done, total); } });
    statusEl.textContent = '';
    hideForm(false);
    news(loadedNews(said));
    // Back onto the switch, the repo's first pair now showing
    if (form.contains(document.activeElement) || document.activeElement === document.body) asker.focus();
  } catch (err) {
    statusEl.textContent = err instanceof Stopped ? 'Stopped. Press Open to start again.' : '';
    if (!(err instanceof Stopped)) setError(err instanceof RepoError ? err.message : 'The repo did not open. Try again.');
    if (dlg.open) input.focus();
  } finally { setBusy(null); }
});
// Only the unit modes have pairs to show
document.addEventListener('livetest:mode', () => { if (!isCodeMode(mode)) hideForm(false); });
// A link to a pair (share.js): the repo is fetched again, then the pair opens
// detail.opened settles once the repo is in, or did not open
document.addEventListener('livetest:open-repo', ({ detail }) => { detail.opened = openLinked(detail); });
async function openLinked(detail){
  try {
    let asked = false;
    const said = await openRepo(detail.repo, { select: detail.id, hash: detail.hash, progress: (repo, done, total) => {
      asked = true;
      toast(`${repo}: ${checking(repo, done, total).toLowerCase()}`, { ms: 60000 });
    } });
    if (asked || !detail.id) news(loadedNews(said));          // what a link loaded, as Open says it
  } catch (err) { toast(err instanceof RepoError ? err.message : 'The repo did not open. Try again.'); }
}
