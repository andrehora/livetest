import { NEW, exampleOf, isCodeCreate, isPractice } from './core.js';
import { mode } from '../state.js';

/* ---------- Progress: how each example's last run went ----------
   As a site's last run is kept (ui.js), each code example keeps how its last
   whole run went, 'pass' or 'fail', and each lesson whether its last whole run
   met its goals (code/practice.js). Kept by id alone, no scores. The picker
   shows a green ✓ or a red ✕. Python and JS/TS have the same examples, so the
   mark is the example's, in either. Reset clears it. A GitHub repo's pair
   (code/github.js) keeps its mark until a reload: it is never stored. A file
   saved from New (code/saved.js) keeps it as long as the file is kept.     */
export const PROGRESS = 'live-test-runner:progress';
const status = {};
try {
  const kept = JSON.parse(localStorage.getItem(PROGRESS) || '{}')?.status || {};
  for (const [id, s] of Object.entries(kept)) if (s === 'pass' || s === 'fail') status[id] = s;
} catch {}

export const statusOf = id => status[id] || null;
export const progress = () => ({ ...status });
export function setStatus(id, ok){
  const s = ok ? 'pass' : 'fail';
  if (status[id] === s) return;
  status[id] = s;
  write();
}
const write = () => {
  const kept = Object.fromEntries(Object.entries(status).filter(([k]) => !k.startsWith('github:')));
  try { localStorage.setItem(PROGRESS, JSON.stringify({ status: kept })); } catch {}
  document.dispatchEvent(new CustomEvent('livetest:progress'));
};
// A file saved from New, deleted, takes its mark with it (code/saved.js)
export function forgetStatus(id){
  if (!(id in status)) return;
  delete status[id];
  write();
}
export function clearProgress(){
  for (const id of Object.keys(status)) delete status[id];
  try { localStorage.removeItem(PROGRESS); } catch {}
  document.dispatchEvent(new CustomEvent('livetest:progress'));
}

// A whole run of an example says how it went; a lesson's, whether its goals were met
document.addEventListener('livetest:code-ran', ({ detail }) => {
  if (!detail.whole || isCodeCreate(mode) || isPractice(mode)) return;
  const id = exampleOf(mode);
  if (id !== NEW) setStatus(id, detail.ok);
});
document.addEventListener('livetest:lesson-ran', ({ detail }) => setStatus(detail.id, detail.met));
