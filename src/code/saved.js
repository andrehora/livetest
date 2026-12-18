import { $id } from '../dom.js';
import { mode, setCodeExample } from '../state.js';
import { toast } from '../ui.js';
import { selectExample } from './code.js';
import { CODE_MODES, NEW, S, active, addExamples, codeEd, codeModeOf, creating, exampleOf, inLang, isCodeCreate, isPractice,
  isSaved, removeExample, session, testsEd } from './core.js';
import { forgetStatus } from './progress.js';

/* ---------- Files saved from New ----------
   New is a blank code file and tests of your own. Its Save (beside the
   picker) names them, and they become a saved file: an example of the mode
   they were written in, listed under New in a group of its own, and linked as
   "#python#pytest#saved:bank". A saved file is in the language and the
   framework it was saved in, and keeps New's file names, so its imports still
   work. Every edit to it is kept as you type, in localStorage
   (`live-test-runner:saved`). Its Delete takes it away, and Reset every one.   */

export const SAVED = 'live-test-runner:saved';
const V = 1;
export const MAX_NAME = 40;
// The languages each code mode saves in: a saved file's `lang`, as a GitHub pair's
const LANGS_OF = { python: ['python'], javascript: ['js', 'ts'] };

// The id a name is saved under: its words, lower case, joined by "-", and a
// number after them when another file has it already
export function slugOf(name, taken = []){
  const words = name.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, MAX_NAME).replace(/-+$/, '') || 'file';
  const ids = new Set(taken);
  let id = `saved:${words}`;
  for (let n = 2; ids.has(id); n++) id = `saved:${words}-${n}`;
  return id;
}
// What is wrong with a name, worded to fix it; '' when it will do
export function checkName(name, names = []){
  const n = name.trim();
  if (!n) return 'Type a name for the file.';
  if (n.length > MAX_NAME) return `Use ${MAX_NAME} characters or fewer.`;
  if (names.some(x => x.toLowerCase() === n.toLowerCase())) return `A file is already called ${n}. Choose another name.`;
  return '';
}
// A file's own names, as a GitHub pair's shared by a link has: { code, tests },
// plain names of the language's files. Without them it has New's.
const namesFine = n => n === undefined || (!!n && typeof n === 'object'
  && [n.code, n.tests].every(x => typeof x === 'string' && /^[\w.-]{1,80}\.(py|js|ts)$/.test(x)) && n.code !== n.tests);
// The files a stored value holds: { v, files: [{ id, name, m, lang, framework, code, tests, fileNames? }] }.
// One that is broken, or of another `v`, is left out
const fine = f => namesFine(f?.fileNames) && !!f && typeof f === 'object' && typeof f.id === 'string' && /^saved:[a-z0-9-]+$/.test(f.id)
  && typeof f.name === 'string' && !!f.name.trim() && !!LANGS_OF[f.m]?.includes(f.lang)
  && typeof f.framework === 'string' && typeof f.code === 'string' && typeof f.tests === 'string';
export function parseKept(text){
  try {
    const k = JSON.parse(text || 'null');
    if (k?.v !== V || !Array.isArray(k.files)) return [];
    const ids = new Set();
    return k.files.filter(f => fine(f) && !ids.has(f.id) && !!ids.add(f.id));
  } catch { return []; }
}

/* ---------- Kept ---------- */
let files = [];
try { files = parseKept(localStorage.getItem(SAVED)); } catch {}
const FULL = 'Storage is full. Delete a saved file, then try again.';
let timer = null;
// Whether it was written
function write(){
  clearTimeout(timer); timer = null;
  try {
    if (files.length) localStorage.setItem(SAVED, JSON.stringify({ v: V, files }));
    else localStorage.removeItem(SAVED);
    return true;
  } catch { return false; }
}
// An edit is written a moment after the typing stops, and before the page goes
const later = () => { clearTimeout(timer); timer = setTimeout(() => { if (!write()) toast(FULL); }, 400); };
window.addEventListener('pagehide', () => { if (timer) write(); });

// A file's entry among its mode's examples. Its texts are read from the file
// kept, which every edit updates.
const entryOf = f => ({ name: f.name, teaches: '', group: 'Saved', flaky: false, frameworks: [f.framework], installed: null,
  saved: { lang: f.lang, framework: f.framework, fileNames: f.fileNames ?? null, load: async which => f[which] } });
function register(list){
  for (const m of Object.keys(LANGS_OF)){
    const mine = list.filter(f => f.m === m);
    if (mine.length) addExamples(m, mine.map(f => [f.id, entryOf(f)]));
  }
  document.dispatchEvent(new CustomEvent('livetest:examples'));
}
// The files kept, as examples: main.js asks before it reads the link, which may name one
export function restoreSaved(){
  files = files.filter(f => CODE_MODES[f.m]?.frameworks.some(x => x.id === f.framework));
  register(files);
}
export const savedFiles = () => files.map(({ id, name, m, lang, framework }) => ({ id, name, m, lang, framework }));

/* ---------- Shared by a link ----------
   The top bar's link on a saved file carries its name, code and tests, compressed, as
   the link's last part: "#python#pytest#saved:bank#<data>". Whoever opens it
   gets the file saved in their browser too (share.js). */

// The most a link's part may be, so the link survives being pasted anywhere
// (chat, email): about 40,000 characters of code and tests, as code packs 4–5
// times. And the most it may unpack to, so a crafted one cannot fill memory.
export const MAX_LINK = 8_000;
const LIMIT = 200_000;
const b64url = bytes => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64url = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
// The file's name, code and tests, and its own file names if it has them, as a link's part
export async function packFile({ name, code, tests, fileNames }){
  const json = new TextEncoder().encode(JSON.stringify({ v: V, name, code, tests, fileNames }));
  const packed = new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return b64url(new Uint8Array(await new Response(packed).arrayBuffer()));
}
// A link's part read back: { name, code, tests }, or null when it is broken or too big
export async function unpackFile(data){
  try {
    if (typeof data !== 'string' || !/^[\w-]+$/.test(data) || data.length > MAX_LINK) return null;
    const reader = new Blob([unb64url(data)]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const chunks = [];
    let size = 0;
    for (;;){
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > LIMIT){ reader.cancel().catch(() => {}); return null; }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let at = 0;
    for (const c of chunks){ bytes.set(c, at); at += c.length; }
    const f = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (f?.v !== V || typeof f.name !== 'string' || !f.name.trim() || f.name.trim().length > MAX_NAME
      || typeof f.code !== 'string' || typeof f.tests !== 'string' || !namesFine(f.fileNames ?? undefined)) return null;
    const file = { name: f.name.trim(), code: f.code, tests: f.tests };
    if (f.fileNames) file.fileNames = { code: f.fileNames.code, tests: f.fileNames.tests };
    return file;
  } catch { return null; }
}
// A saved file, by its mode and id; null when there is none
export const savedFile = (m, id) => files.find(f => f.m === m && f.id === id) ?? null;
// A shared file saved here: { id, added }, or { error } saying how to fix it.
// One already saved with the same code and tests is that one, whatever its name;
// a name already taken gets a number after it, "Bank 2".
export function importShared({ m, lang, framework, name, code, tests, fileNames }){
  lang ??= LANGS_OF[m]?.[0];
  if (!LANGS_OF[m]?.includes(lang) || !CODE_MODES[m]?.frameworks.some(x => x.id === framework))
    return { error: 'This link’s file couldn’t be opened. Ask for a new link.' };
  const named = f => `${f.fileNames?.code ?? ''}/${f.fileNames?.tests ?? ''}`;
  const same = files.find(f => f.m === m && f.lang === lang && f.framework === framework && f.code === code && f.tests === tests
    && named(f) === named({ fileNames }));
  if (same) return { id: same.id, added: false };
  const names = files.filter(f => f.m === m && f.lang === lang).map(f => f.name);
  let n = name;
  for (let i = 2; checkName(n, names); i++){
    const tail = ` ${i}`;
    n = name.slice(0, MAX_NAME - tail.length).trimEnd() + tail;
  }
  const f = { id: slugOf(n, files.map(x => x.id)), name: n, m, lang, framework, code, tests };
  if (fileNames) f.fileNames = { code: fileNames.code, tests: fileNames.tests };
  files.push(f);
  if (!write()){ files.pop(); return { error: FULL }; }
  register([f]);
  return { id: f.id, added: true };
}

// New on screen, saved as `name`, and opened: { id }, or { error } saying how to fix it
export function saveNew(name){
  const m = codeModeOf(mode);
  if (!m || isPractice(mode) || isCodeCreate(mode) || exampleOf(mode) !== NEW) return { error: 'Only New can be saved.' };
  const s = session(m), lang = s.lang ?? 'python';
  // A name is taken only among the files listed with it: its mode's, in its language
  const error = checkName(name, files.filter(f => f.m === m && f.lang === lang).map(f => f.name));
  if (error) return { error };
  const f = { id: slugOf(name, files.map(x => x.id)), name: name.trim(), m, lang, framework: s.framework,
    code: codeEd.value, tests: testsEd.value };
  files.push(f);
  if (!write()){ files.pop(); return { error: FULL }; }
  register([f]);
  const opened = selectExample(f.id);
  // New is blank again for the next one
  for (const k of [...s.edits.keys()]) if (k.startsWith(`${NEW}/`)) s.edits.delete(k);
  return { id: f.id, opened };
}

// A saved file taken away. On screen, the next one in the list shows, or else New.
export function deleteSaved(id){
  const f = files.find(x => x.id === id);
  if (!f) return false;
  const was = files;
  files = files.filter(x => x !== f);
  if (!write()){ files = was; return false; }
  const m = f.m, s = session(m);
  if (codeModeOf(mode) === m && exampleOf(mode) === id && !isPractice(mode)){
    const list = CODE_MODES[m].ids.filter(i => isSaved(m, i) && inLang(m, i)), i = list.indexOf(id);
    selectExample(list[i + 1] ?? list[i - 1] ?? NEW);
  } else if (exampleOf(m) === id) setCodeExample(m, NEW);
  for (const k of [...s.edits.keys()]) if (k.startsWith(`${id}/`)) s.edits.delete(k);
  removeExample(m, id);
  forgetStatus(id);
  document.dispatchEvent(new CustomEvent('livetest:examples'));
  return true;
}

// Every saved file taken away (Reset everything, main.js). One on screen leaves for New.
export function deleteAllSaved(){
  if (!files.length) return true;
  const was = files;
  files = [];
  if (!write()){ files = was; return false; }
  const m = codeModeOf(mode);
  if (m && !isPractice(mode) && isSaved(m, exampleOf(mode))) selectExample(NEW);
  for (const f of was){
    if (exampleOf(f.m) === f.id) setCodeExample(f.m, NEW);
    const s = session(f.m);
    for (const k of [...s.edits.keys()]) if (k.startsWith(`${f.id}/`)) s.edits.delete(k);
    removeExample(f.m, f.id);
    forgetStatus(f.id);
  }
  document.dispatchEvent(new CustomEvent('livetest:examples'));
  return true;
}

// Every edit to a saved file on screen is kept. Listened for on the way down,
// as the edits the app makes itself (a snippet, Reset file) do not bubble.
document.addEventListener('input', e => {
  if (e.target !== codeEd.ta && e.target !== testsEd.ta) return;
  if (!active || creating) return;
  const f = files.find(x => x.id === S().shown?.id && x.m === active);
  if (!f) return;
  f.code = codeEd.value; f.tests = testsEd.value;
  later();
}, true);

/* ---------- Save and Delete, beside the picker ----------
   Save on New, Delete on a saved file; neither anywhere else. Each asks in a
   dialog over the page: Save for a name, Delete whether you are sure. */
const btn = $id('saveFile'), dlg = $id('saveDlg'), form = $id('saveForm'), input = $id('saveInput');
const errorEl = $id('saveError'), okBtn = $id('saveOk');
let deleting = null;                  // the file Delete asks about, or null for Save
function paint(){
  const m = codeModeOf(mode), id = m && exampleOf(mode), sv = !!m && isSaved(m, id);
  btn.hidden = !m || isPractice(mode) || isCodeCreate(mode) || !(id === NEW || sv);
  btn.querySelector('.save-i').toggleAttribute('hidden', sv);
  btn.querySelector('.del-i').toggleAttribute('hidden', !sv);
  btn.setAttribute('aria-label', sv ? 'Delete' : 'Save');
  btn.title = sv ? 'Delete this saved file' : 'Save your code and tests';
  // The link, on a saved file and on a GitHub pair (share.js)
  const gh = !!m && !!CODE_MODES[m].examples[id]?.github;
  $id('shareFile').hidden = !(sv || gh) || isPractice(mode) || isCodeCreate(mode);
  if (btn.hidden && dlg.open) dlg.close();
}
document.addEventListener('livetest:mode', paint);
document.addEventListener('livetest:code-example', paint);
document.addEventListener('livetest:examples', paint);

const setError = text => {
  errorEl.textContent = text;
  if (text) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
};
function openDialog(){
  const m = codeModeOf(mode), id = exampleOf(mode);
  deleting = isSaved(m, id) ? id : null;
  const f = files.find(x => x.id === deleting);
  $id('saveHead').textContent = f ? `Delete ${f.name}?` : 'Save as';
  $id('saveText').textContent = f ? 'Its code and tests are deleted. This can’t be undone.' : '';
  input.hidden = !!f;
  okBtn.textContent = f ? 'Delete' : 'Save';
  input.value = ''; setError('');
  dlg.showModal();
  (f ? $id('saveCancel') : input).focus();
}
const closeDialog = () => { if (dlg.open) dlg.close(); if (!btn.hidden) btn.focus(); };
btn.addEventListener('click', openDialog);
$id('saveCancel').addEventListener('click', closeDialog);
$id('saveClose').addEventListener('click', closeDialog);
dlg.addEventListener('cancel', e => { e.preventDefault(); closeDialog(); });
dlg.addEventListener('click', e => { if (e.target === dlg) closeDialog(); });
input.addEventListener('input', () => setError(''));
form.addEventListener('submit', e => {
  e.preventDefault();
  if (deleting){
    const name = files.find(x => x.id === deleting)?.name;
    const ok = deleteSaved(deleting);
    closeDialog();
    toast(ok ? `Deleted ${name}` : 'The file was not deleted. Try again.');
    return;
  }
  const said = saveNew(input.value);
  if (said.error){ setError(said.error); input.focus(); return; }
  closeDialog();
  toast(`Saved as ${input.value.trim()}`);
});
