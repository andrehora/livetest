import { SITES, SITE_IDS } from '../examples/html/examples.js';
import { bugsFor, clearBugs, hunt, inject, renderBugs, repair, report as bugReport } from './html/bugs.js';
import { clearCatalog, harvest, snapshot } from './html/catalog.js';
import { closeCompletion, completion, context, suggest } from './html/complete.js';
import { $id, errorEl, recordBtn, reloadBtn, resetBtn, runBtn, specEl, speedMode, summaryEl } from './dom.js';
import { toCypress, toPlaywright } from './html/exports.js';
import { applyHtml, htmlDirty, htmlEdit } from './html/htmlview.js';
import { query } from './html/find.js';
import { HIST, runHistory } from './html/history.js';
import { setMode } from './modes.js';
import { codeState, resetCodeModes, selectExample, setFramework, setLang } from './code/code.js';
import { runCodeTests } from './code/run.js';
import { isCodeMode, codeModeOf } from './code/core.js';
import { clearProgress, progress } from './code/progress.js';
import { validate } from './html/parse.js';
import { renderTabs, selectSite, setView } from './picker.js';
import { createSkeleton, report as createReport, titlesOf } from './html/create.js';
import { found as smellFound, scanSites, report as smellReport, setSmellView, smellView, smelly } from './html/smells.js';
import { startRecording, stopRecording } from './html/recorder.js';
import { expandedTests, resultsTab, setResultsTab } from './html/results.js';
import { nextResolve, preview, releaseNext, run, runsDone, syncUI } from './html/run.js';
import { applyFramework, applyLang, codeExampleFromHash, holdLink, linkedMode, modeFromHash, openLinkedRepo, openShared, shareUrl, siteFromHash, syncUrl } from './share.js';
import { CREATE, SITE_KEYS, STORE, createTests, exampleTests, loadApp, persist, savedTests, siteKeys, testsFor } from './html/sites.js';
import { clearBugHtml, clearEditedHtml, editorSite, mode, previewTimer, recording, running, setEditorSite, setCodeExample, setPreviewTimer, setStopRequested } from './state.js';
import { STATUS, paintTabs, setProgress, siteStatus, toast } from './ui.js';
import './html/dialog.js';          // registers the export dialog and its Copy button
import './html/complete.js';       // registers the editor's suggestion list
import './code/complete.js';   // and the code modes' one
import './code/compare.js';    // the code modes' tests, large and side by side
import './guide.js';           // how to write a test, from each Tests panel's ?
import './menu.js';           // the app bar's menu: the theme, a link and Reset
import { forgetRepos, restoreRepos } from './code/github.js';   // and the bar's GitHub
import { deleteAllSaved, deleteSaved, restoreSaved, saveNew, savedFiles } from './code/saved.js';   // and New's Save
import { setTheme, theme } from './theme.js';

/* ---------- Wiring ---------- */
// The code editors are under 16px on a phone, and iOS zooms in on focusing
// one. maximum-scale stops that; iOS still lets the user pinch, so only it gets it.
if (/iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)){
  const vp = document.querySelector('meta[name=viewport]');
  vp?.setAttribute('content', vp.content + ', maximum-scale=1');
}
specEl.addEventListener('input', () => {
  clearTimeout(previewTimer);
  setPreviewTimer(setTimeout(() => {
    preview(); persist();
  }, 400));
});
document.addEventListener('keydown', e => {
  if (isCodeMode(mode)) return;            // code/run.js has the keys there
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter'){ e.preventDefault(); if (nextResolve) releaseNext(); else run(); }
  if (e.key === 'Escape' && running) stop();
});
$id('snapBack').addEventListener('click', () => loadApp());
// One button: Run tests, then Stop while they run (Next step when going step by step)
const stop = () => { setStopRequested(true); releaseNext(); };
runBtn.addEventListener('click', () => { if (nextResolve) releaseNext(); else if (running) stop(); else run(); });
$id('speed').addEventListener('change', () => { if (speedMode() !== 'step') releaseNext(); else syncUI(); });
recordBtn.addEventListener('click', () => recording ? stopRecording() : startRecording());
// Reset = a clean slate for every example, not only the one showing: the example
// tests back, and every site's saved data, run history, last result, catalog and
// edited markup cleared, with nothing of ours left in storage.
async function resetAll(){
  const site = editorSite;
  // the example pages' own data: the keys they reported writing, plus any they are known to use
  const keys = new Set();
  for (const id of SITE_IDS){
    for (const k of siteKeys[id] || []) keys.add(k);
    for (const k of SITES[id].storageKeys || []) keys.add('local:' + k);
    clearCatalog(id);            // what a page offers depends on the data it kept
    clearEditedHtml(id);         // and on the markup, which goes back to the file
    clearBugs(id);               // and a bug score was about a hunt of those tests
    clearBugHtml(id);            // and no bug is left on any page
    delete savedTests[id];
    delete createTests[id];      // and what you had written of this example yourself
    if (window.__trMem) delete window.__trMem[id];
  }
  for (const k of keys){
    const i = k.indexOf(':'), area = k.slice(0, i), key = k.slice(i + 1);
    try { (area === 'session' ? sessionStorage : localStorage).removeItem(key); } catch {}
  }
  // the runner's own data about every site
  for (const o of [siteKeys, runHistory, siteStatus]) for (const k of Object.keys(o)) delete o[k];
  expandedTests.clear();
  try { for (const k of [STORE, CREATE, SITE_KEYS, HIST, STATUS]) localStorage.removeItem(k); } catch {}
  clearProgress();                   // the guided path starts over
  forgetRepos();                     // and the GitHub repos kept for the session
  deleteAllSaved();                  // and the files saved from New
  resetCodeModes();                  // and the code modes' files back as they ship
  specEl.value = mode === 'create' ? await createSkeleton(site) : await exampleTests(site);
  errorEl.textContent = ''; summaryEl.textContent = ''; summaryEl.className = ''; setProgress(null);
  // deliberately no persist(): after Reset nothing of ours is in storage until you type
  // the picker is the code mode's while one is showing
  if (!isCodeMode(mode)) setView(site);
  paintTabs(); preview(); renderBugs(); loadApp(); syncUI();
  toast('Code reset and cache cleared');
}
resetBtn.addEventListener('click', () => {
  if (running || recording) return;
  resetAll();
});
// Test LiveTest = the picker's LiveTest category, LiveTest's own tests run on a
// copy of it in the site's frame: a shortcut to its first site, in E2E mode.
$id('selfTest').addEventListener('click', async () => {
  if (running || recording) return;
  if (mode !== 'explore') setMode('explore');
  await selectSite(SITE_IDS.find(id => SITES[id].category === 'LiveTest'));
});
// Reload = this site's page again from the start, keeping the tests, saved data
// and history. Edited markup is still the page; Reset is what brings the file back.
reloadBtn.addEventListener('click', () => {
  if (running || recording) return;
  loadApp();
});
// The tests back as they ship (in Create, back to the names), written as an
// edit, so undo takes it back
$id('resetSpec').addEventListener('click', async () => {
  if (running || recording) return;
  const site = editorSite, m = mode;
  const text = m === 'create' ? await createSkeleton(site) : await exampleTests(site);
  if (!text){ toast('The example did not load. Reload the page to try again.'); return; }
  if (editorSite !== site || mode !== m || running || recording) return;
  if (specEl.value !== text){
    specEl.setRangeText(text, 0, specEl.value.length, 'start');
    specEl.dispatchEvent(new Event('input'));
    specEl.scrollTop = 0;
  }
  toast('Tests reset');
});
// A link like "#e2e#coupon-code" names the mode and the example to open; with
// no hash the page opens home
// The GitHub repos opened earlier in the session, before the link, which may name one of their pairs
restoreRepos();
// and the files saved from New, which it may name too
restoreSaved();
// A saved file's link with its code and tests in it is saved here, and the link becomes its short one
await openShared();
holdLink();                 // a repo's link stays as typed while it loads
const linked = siteFromHash(), opening = linkedMode(), linkedCodeExample = codeExampleFromHash(), bootHash = location.hash;
if (linked) setEditorSite(linked);
if (linkedCodeExample) setCodeExample(codeModeOf(opening), linkedCodeExample);
renderTabs();
setView(editorSite);
// The link says the mode, and a bare "/" is home, Python: every other mode is in
// the hash, so a reload stays where it was. It is applied before the file loads,
// because which file the editor holds is the mode's to say.
applyLang(opening); applyFramework(opening);
setMode(opening, { initial: true });
syncUrl(editorSite);
specEl.value = await testsFor(editorSite) ?? await createSkeleton(editorSite);
renderBugs();
preview(); loadApp(); syncUI();
// A link to a GitHub repo's pair: the mode opened on its first example; the
// repo is fetched now, and the pair opens once it is in (code/github.js)
openLinkedRepo(bootHash);

// LiveTest's own tests drive the app through this.
window.livetest = {
  selectSite, validate, toPlaywright, toCypress, SITES, SITE_IDS,
  catalog: { harvest, snapshot, clear: clearCatalog },
  bugs: { report: bugReport, list: bugsFor, hunt, inject, repair, render: renderBugs },
  modes: { set: setMode, get: () => mode },
  theme: { set: setTheme, get: theme },
  tabs: { set: setResultsTab, get: () => resultsTab },
  runs: () => runsDone,
  smells: {
    report: smellReport, scan: scanSites, sites: () => [...smelly],
    view: setSmellView, viewing: smellView, found: id => smellFound.get(id) || []
  },
  create: { report: createReport, skeleton: createSkeleton, titles: titlesOf },
  share: { url: shareUrl, linked: siteFromHash, linkedMode: modeFromHash },
  complete: { suggest, context, showing: completion, close: closeCompletion },
  html: { markup: () => htmlEdit.value, apply: applyHtml, edited: () => htmlDirty() },
  code: { select: selectExample, framework: setFramework, lang: setLang, state: codeState, run: runCodeTests },
  progress,
  saved: { list: savedFiles, save: saveNew, remove: deleteSaved, removeAll: deleteAllSaved },
  query
};
// Booted: in a frame (a LiveTest site), the catalog reads the page from now
// on, not the labels the boot replaced. A code mode says so once its first
// example is on screen (code/code.js).
if (!isCodeMode(mode)) document.documentElement.dataset.settled = '';
