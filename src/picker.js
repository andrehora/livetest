import { SITES, SITE_IDS } from '../examples/html/examples.js';
import { PRACTICE, PRACTICE_IDS } from '../examples/practice.js';
import { $id, errorEl, resultsEl, specEl, tabsEl } from './dom.js';
import { createSkeleton } from './html/create.js';
import { catIconSvg } from './html/icons.js';
import { selectExample } from './code/code.js';
import { CODE_MODES, NEW, exampleOf, codeModeOf, githubPairs, inLang, isCodeCreate, isPractice, session, shipped, shownFramework } from './code/core.js';
import { statusOf } from './code/progress.js';
import { preview } from './html/run.js';
import { syncUrl } from './share.js';
import { exampleTests, loadApp, persist, stashEditor, testsFor } from './html/sites.js';
import { editorSite, mode, previewTimer, recording, running, setCurrentSite, setEditorSite } from './state.js';
import { paintTabs } from './ui.js';
import { middleEllipsis, plural } from './util.js';

// An example's name, cut in the middle when it is too long (a GitHub repo's
// path), the bar's shorter than the list's: the whole of it on hover and for a screen reader
function setName(el, name, max){
  const short = middleEllipsis(name, max);
  if (short === name){ el.textContent = name; el.removeAttribute('title'); return; }
  el.title = name;
  el.innerHTML = '<span aria-hidden="true"></span><span class="sr-only"></span>';
  el.firstChild.textContent = short;
  el.lastChild.textContent = name;
}

/* ---------- Site picker: the examples, grouped ---------- */
export const CATEGORIES = [...new Set(SITE_IDS.map(id => SITES[id].category))];
export const siteBtn = $id('siteBtn'), sitePop = $id('sitePop');
// A code mode lists its own examples, in the order they are written to be met;
// Practice its lessons, in their examples' order
const listMode = () => codeModeOf(mode);
const profile = () => CODE_MODES[listMode()];
// Python and JS/TS have the same examples, so they show them alike: code, in one colour
const CODE_ACCENT = '#306998';
const current = () => (profile() ? exampleOf(mode) : editorSite);
// A lesson left for a Python example, New or a repo's pair (modes.js)
const leave = id => document.dispatchEvent(new CustomEvent('livetest:leave-practice', { detail: { example: id } }));
const pick = id => selectExample(id);
// New is beside the list, not in it: a blank file and tests in the Tests panel's language
const NEW_EXAMPLE = { name: 'New', teaches: 'Your own code and tests' };

/* ---------- Where the code comes from ----------
   Unit mode's three ways in, the switch before the picker: Examples, New and
   Open (a GitHub repo). Which is pressed is read off what is showing, never
   kept: New is New, a GitHub repo's pair is Open, anything else Examples (a
   lesson too, opened from the Results panel's Practice: modes.js). Open is
   pressed while its form is open as well. The picker, its count and its
   arrows keep to that one's examples, a lesson's to the lessons; New lists
   the examples, the way out. */
const srcBtns = { examples: $id('srcExamples'), github: $id('srcGithub'), new: $id('srcNew') };
const repoMore = $id('repoMore');
const sourceOf = (id, m = listMode()) => (id === NEW ? 'new' : CODE_MODES[m]?.examples[id]?.github ? 'github' : 'examples');
const source = () => (isPractice(mode) ? 'practice' : sourceOf(current()));
// The examples a source lists, in the language on screen; a lesson's, every lesson
const idsOf = (src, m = listMode()) => (src === 'practice' ? PRACTICE_IDS
  : CODE_MODES[m].ids.filter(id => inLang(m, id) && sourceOf(id, m) === src));
// The example last shown from each source, per code mode, for the switch to go back to
const lastShown = {};
let asking = false;                   // Open's form is open (code/github.js)
function paintSource(){
  if (!profile()) return;
  const src = source();
  if (src !== 'new') (lastShown[listMode()] ||= {})[src] = current();
  const pressed = asking ? 'github' : src === 'practice' ? 'examples' : src;
  for (const [s, b] of Object.entries(srcBtns)) b.setAttribute('aria-pressed', String(s === pressed));
  // Create needs an example's names, so has no New
  srcBtns.new.disabled = isCodeCreate(mode);
  srcBtns.new.title = isCodeCreate(mode) ? 'Create starts from an example' : 'Blank code and tests';
  srcBtns.examples.title = src === 'practice' ? `Back to ${CODE_MODES.python.examples[PRACTICE[exampleOf(mode)].from].name}` : 'Examples that each teach one idea';
  // New has no neighbours to step to
  for (const b of [$id('prevSite'), $id('nextSite')]) b.hidden = src === 'new';
  repoMore.hidden = src !== 'github';
}
document.addEventListener('livetest:repo-form', ({ detail }) => { asking = detail.open; paintSource(); });
// Back to the one last shown from a source, if it is still listed, else its first
const backTo = (src, m = listMode()) => {
  const ids = idsOf(src, m), last = lastShown[m]?.[src];
  return ids.includes(last) ? last : ids[0];
};
// Examples from a lesson goes back to the lesson's own example
srcBtns.examples.addEventListener('click', () => {
  if (isPractice(mode)) return leave(PRACTICE[exampleOf(mode)].from);
  if (source() === 'examples') return;
  closePicker(); pick(backTo('examples'));
});
srcBtns.new.addEventListener('click', () => {
  if (source() === 'new') return;
  closePicker();
  if (isPractice(mode)) leave(NEW); else pick(NEW);
});
// Open, before a repo is open in this language, goes to one open in the other
// (the last shown, else the first); before any, it asks for one (code/github.js).
// A lesson is left first, for Python: a repo opens in the mode on screen.
const askRepo = from => document.dispatchEvent(new CustomEvent('livetest:ask-repo', { detail: { from } }));
srcBtns.github.addEventListener('click', () => {
  if (source() === 'github') return;
  closePicker();
  const lesson = isPractice(mode), id = backTo('github', lesson ? 'python' : listMode());
  if (lesson) leave(id || PRACTICE[exampleOf(mode)].from);
  if (id){ if (!lesson) pick(id); return; }
  const all = !lesson && githubPairs(), other = all && (all.find(x => lastShown[x.m]?.github === x.id) || all[0]);
  if (other) document.dispatchEvent(new CustomEvent('livetest:open-pair', { detail: { mode: other.m, example: other.id } }));
  else askRepo(srcBtns.github);
});
repoMore.addEventListener('click', () => { closePicker(); askRepo(siteBtn); });
function renderExampleTabs(){
  const p = profile();
  tabsEl.innerHTML = '';
  // A heading wherever the group changes (Basics, Fixtures, …)
  let group, title;
  const startGroup = title => {
    group = document.createElement('div'); group.className = 'pop-group';
    const head = document.createElement('div'); head.className = 'pop-cat';
    // Every code example is code, so its groups need no icon to say so
    head.innerHTML = '<span></span>';
    head.lastChild.textContent = title;
    head.style.setProperty('--cat', CODE_ACCENT);
    group.appendChild(head);
    tabsEl.appendChild(group);
  };
  for (const id of p.ids){
    if (!group || p.examples[id].group !== title) startGroup(title = p.examples[id].group);
    const b = document.createElement('button');
    // What it teaches first, the name after it: a student looks for the idea
    b.type = 'button'; b.className = 'tab ex-tab'; b.dataset.site = id;
    b.innerHTML = '<span class="tnum" aria-hidden="true"></span><span class="tsub"></span><span class="tres"></span><span class="tname"></span><span class="tcount"></span>';
    b.querySelector('.tnum').textContent = numberIn(listed(), id) || '';
    setName(b.querySelector('.tname'), p.examples[id].name);
    // A GitHub repo's pair is its test file's path alone (code/github.js)
    if (p.examples[id].teaches) b.querySelector('.tsub').textContent = p.examples[id].teaches;
    else { b.querySelector('.tsub').remove(); b.classList.add('ex-path'); }
    b.addEventListener('click', () => { closePicker(true); pick(id); });
    group.appendChild(b);
  }
  paintStatus();
}
// How each example's last run went (code/progress.js), as a site's does: a
// green ✓ or a red ✕, in the list and on the button for the one showing. A
// lesson open, the button says how its own went.
const setStatus = (el, s) => { if (s) el.dataset.status = s; else delete el.dataset.status; };
function paintStatus(){
  if (!profile()) return;
  setStatus(siteBtn, statusOf(current()));
  tabsEl.querySelectorAll('.ex-tab').forEach(b => {
    const s = statusOf(b.dataset.site);
    setStatus(b, s);
    b.querySelector('.tres').innerHTML = s ? `<span class="sr-only">${s === 'pass' ? 'passed' : 'failed'}</span>` : '';
    b.title = s === 'pass' ? 'Last run passed' : s === 'fail' ? 'Last run had failures' : 'Not run yet';
  });
}
document.addEventListener('livetest:progress', paintStatus);
// A lightbulb marks a lesson
const BULB = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/></svg>';
function setExampleView(id){
  // A lesson open, the button names it, and the list is the lessons
  const lesson = isPractice(mode) ? PRACTICE[id] : null;
  const ex = lesson || profile().examples[id] || NEW_EXAMPLE;
  tabsEl.querySelectorAll('.tab').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.site === id)));
  $id('siteSwatch').innerHTML = lesson ? BULB : '';
  $id('siteSwatch').style.removeProperty('--cat');
  setName($id('siteName'), ex.name, 28);   // the bar has less room than the list
  // What the example teaches, before its name, as in the list
  $id('siteGoal').textContent = ex.teaches;
  siteBtn.classList.add('leads-goal');
  $id('siteName').before($id('siteGoal'));
  paintStatus();
  if (lesson) siteBtn.setAttribute('aria-label', `Practice: ${ex.teaches} ${ex.name}`);
  else siteBtn.removeAttribute('aria-label');
  siteBtn.title = lesson ? 'Choose a lesson' : 'Choose an example';
  setCount(id);
}
document.addEventListener('livetest:code-example', () => { setExampleView(current()); paintSource(); });
export function renderTabs(){
  if (profile()) return renderExampleTabs();
  tabsEl.innerHTML = '';
  for (const cat of CATEGORIES){
    const group = document.createElement('div'); group.className = 'pop-group';
    const head = document.createElement('div'); head.className = 'pop-cat';
    head.innerHTML = catIconSvg(cat) + '<span></span>';
    // The accent still carries the grouping; the icon is what makes it readable.
    head.style.setProperty('--cat', SITES[SITE_IDS.find(id => SITES[id].category === cat)].accent);
    head.lastChild.textContent = cat;
    group.appendChild(head);
    for (const id of SITE_IDS.filter(i => SITES[i].category === cat)){
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tab'; b.dataset.site = id;
      b.innerHTML = '<span class="tnum" aria-hidden="true"></span><span class="tname"></span><span class="tcount"></span><span class="tres" aria-hidden="true"></span>';
      b.querySelector('.tnum').textContent = SITE_IDS.indexOf(id) + 1;
      b.querySelector('.tname').textContent = SITES[id].name;
      b.addEventListener('click', () => { closePicker(true); selectSite(id); });
      group.appendChild(b);
    }
    tabsEl.appendChild(group);
  }
  paintTabs();
}
export function setView(id){
  setCurrentSite(id);
  tabsEl.querySelectorAll('.tab').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.site === id)));
  const swatch = $id('siteSwatch');
  swatch.innerHTML = catIconSvg(SITES[id].category);
  swatch.style.setProperty('--cat', SITES[id].accent);
  setName($id('siteName'), SITES[id].name);
  siteBtn.removeAttribute('aria-label');
  $id('siteGoal').textContent = '';
  siteBtn.classList.remove('leads-goal');
  $id('siteName').after($id('siteGoal'));
  $id('sitePanelName').textContent = SITES[id].name;
  const cat = $id('siteCat');
  cat.innerHTML = catIconSvg(SITES[id].category) + '<span></span>';
  cat.lastChild.textContent = SITES[id].category;
  cat.style.setProperty('--cat', SITES[id].accent);
  siteBtn.title = 'Choose an example';
  setCount(id);
  paintTabs();
}
// "2 of 100", or of however many the mode is offering
function setCount(id){
  const list = listed(), i = list.indexOf(id);
  if (i < 0){ $id('siteCount').textContent = ''; return; }
  $id('siteCount').textContent = `${i + 1} of ${list.length}`;
}
// Every example, in every mode. Smells mode once narrowed this to the examples
// that have a smell, which hid the ones worth comparing them with: an example
// whose tests are clean is the answer to the one that is not, and a list that
// changes length when the mode changes is a list you cannot keep your place in.
// The All examples tab in the panel is where "which examples have one" is
// answered now, and it names them.
// A GitHub repo's JS and TS pairs are listed in their own language alone.
// The unit modes list the source on screen's alone, New the examples (the switch above).
export const listed = () => (profile() ? idsOf(source() === 'new' ? 'examples' : source()) : SITE_IDS);
// An example's number in the list. A GitHub repo's pairs are counted from 1
// within their repo's group, apart from the shipped examples.
const numberIn = (list, id) => {
  const ex = profile().examples, gh = ex[id].github;
  return (gh ? list.filter(i => ex[i].github?.repo === gh.repo) : list).indexOf(id) + 1;
};
// Only the examples the mode lists, and only the groups that have one
function showListed(){
  const list = listed(), inList = new Set(list), numbered = !!profile();
  tabsEl.querySelectorAll('.pop-group').forEach(g => {
    let any = false;
    g.querySelectorAll('.tab').forEach(b => {
      const hit = inList.has(b.dataset.site);
      b.hidden = !hit; if (hit) any = true;
      if (hit && numbered) b.querySelector('.tnum').textContent = numberIn(list, b.dataset.site);
    });
    g.hidden = !any;
  });
}
// The count and the stepper follow the list. A code mode has a list of its
// own, so crossing into one or out of it draws the other list.
let listedFor = null;                 // the code mode the list is of, or null for the sites
const relist = () => {
  const now = listMode();
  if (now !== listedFor){
    listedFor = now;
    renderTabs();
    if (!now) setView(editorSite);
  }
  // In and out of a lesson the list stays, but the example may not
  if (now) setExampleView(current()); else setCount(current());
  paintSource();
  if (!sitePop.hidden) showListed();
};
document.addEventListener('livetest:mode', relist);
// A GitHub repo opened adds its pairs to the list (code/github.js)
document.addEventListener('livetest:examples', () => {
  if (!profile()) return;
  renderExampleTabs();
  setExampleView(current());
  paintSource();
  if (!sitePop.hidden) showListed();
});
/* ---------- How many tests each example has ----------
   "n tests" after each name: the tests the example ships with (a site's
   tests.yaml, a code example's test file in the framework it opens in: the
   one chosen, or its own when it has none in it), found as the editors find
   them before a run. Fetched as the list opens, once each. */
const COUNTS = new Map();
function testCount(id){
  const m = listMode();
  let key, count;
  if (m){
    const s = session(m), p = profile(), fw = shownFramework(m, id);
    key = `${m}/${fw}/${s.lang}/${id}`;
    count = async () => p.testsIn(await shipped(id, 'tests', fw), p.files(id, fw, s.lang).tests, fw).length;
  } else {
    key = `site/${id}`;
    count = async () => (await exampleTests(id)).split('\n').filter(l => /^test\s*:/.test(l)).length;
  }
  if (!COUNTS.has(key)) COUNTS.set(key, count().catch(() => null));
  return COUNTS.get(key);
}
// A lesson starts with few tests or none, on purpose, so it shows no count
function paintCounts(){
  if (isPractice(mode)) return;
  for (const b of shownTabs()){
    const el = b.querySelector('.tcount');
    testCount(b.dataset.site).then(n => { el.textContent = n ? plural(n, 'test') : ''; });
  }
}
function openPicker(){
  // The room below the picker, which a narrow screen's list keeps to (app.css)
  sitePop.style.setProperty('--pop-room', `${Math.round(innerHeight - siteBtn.getBoundingClientRect().bottom - 12)}px`);
  sitePop.hidden = false; siteBtn.setAttribute('aria-expanded', 'true');
  showListed();
  paintCounts();
  showCurrent();
  // Focus on the example showing, or else the first, for the arrows to walk from
  const items = shownTabs();
  (items.find(b => b.getAttribute('aria-pressed') === 'true') || items[0])?.focus({ preventScroll: true });
}
const shownTabs = () => [...tabsEl.querySelectorAll('.tab:not([hidden])')].filter(b => !b.closest('.pop-group').hidden);
// The example showing, in the middle of the list
function showCurrent(){
  const cur = tabsEl.querySelector('.tab[aria-pressed="true"]');
  if (cur) tabsEl.scrollTop = cur.offsetTop - tabsEl.clientHeight / 2;
}
export function closePicker(refocus){
  if (sitePop.hidden) return;
  sitePop.hidden = true; siteBtn.setAttribute('aria-expanded', 'false');
  if (refocus) siteBtn.focus({ preventScroll: true });
}
siteBtn.addEventListener('click', () => sitePop.hidden ? openPicker() : closePicker());
document.addEventListener('pointerdown', e => { if (!sitePop.hidden && !e.target.closest('.picker')) closePicker(); });
sitePop.addEventListener('keydown', e => {
  const items = shownTabs();
  if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); closePicker(true); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){
    if (!items.length) return;
    e.preventDefault();
    const i = items.indexOf(document.activeElement);
    const next = e.key === 'ArrowDown' ? Math.min(i + 1, items.length - 1) : Math.max(i - 1, 0);
    items[next].focus();
  }
});
function stepSite(d){
  if (running || recording) return;
  const list = listed();
  if (list.length < 2) return;
  // From New, the arrows go to the list's ends
  const i = list.indexOf(current()), next = i < 0 ? list.at(d > 0 ? 0 : -1) : list[(i + d + list.length) % list.length];
  if (profile()) pick(next); else selectSite(next);
  if (!sitePop.hidden) showCurrent();
}
$id('prevSite').addEventListener('click', () => stepSite(-1));
$id('nextSite').addEventListener('click', () => stepSite(1));
// Each site keeps its own tests, so switching back and forth keeps edits
export async function selectSite(id){
  // A pending save from the editor belongs to the site we are leaving, and the
  // tests below are fetched, so it has to be settled before the site changes.
  clearTimeout(previewTimer);
  stashEditor();
  // The URL changes with the visible example, before the fetch below, so the
  // address bar is never a step behind what the app bar says.
  setEditorSite(id); setView(id); syncUrl(id);
  specEl.value = await testsFor(id) ?? await createSkeleton(id);
  errorEl.textContent = '';
  // Mutations belong to the example, and the Mutation tab may be on screen the
  // whole time: it is told the example changed rather than being reached into.
  document.dispatchEvent(new CustomEvent('livetest:site'));
  persist(); preview(); loadApp();
  resultsEl.scrollTop = 0; specEl.scrollTop = 0;
}
