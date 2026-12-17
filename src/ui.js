import { $id, tabsEl } from './dom.js';
import { siteBtn } from './picker.js';
import { currentSite } from './state.js';

/* ---------- Progress, toast, tab status ---------- */
export const progressEl = $id('progress');
// The thin bar under a Results head: how far the run has got, then how it went.
// The site modes' bar unless another is given.
export function setProgress(frac, state, el = progressEl){
  el.hidden = frac == null;
  el.className = 'progress' + (state ? ' ' + state : '');
  if (frac != null) el.firstElementChild.style.width = `${Math.round(frac * 100)}%`;
}
// A short message at the bottom, gone after `ms`. A closable one, for news
// worth reading (Open's, for a GitHub repo), has a Close button and stays until then.
// msg is text, or nodes to show as they are
export function toast(msg, { ms = 3000, closable = false } = {}){
  const t = $id('toast');
  const hide = () => {
    clearTimeout(toast.timer);
    t.classList.remove('show');
    t.querySelector('.toast-close')?.remove();     // out of the tab order once gone
  };
  t.replaceChildren(msg);
  t.classList.toggle('closable', closable);
  if (closable){
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'ghost toast-close', title: 'Close' });
    b.setAttribute('aria-label', 'Close');
    b.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    b.addEventListener('click', hide);
    t.append(b);
  }
  t.classList.add('show');
  clearTimeout(toast.timer); toast.timer = setTimeout(hide, ms);
}
export const STATUS = 'live-test-runner:status';
export let siteStatus = {};
try { siteStatus = JSON.parse(localStorage.getItem(STATUS) || '{}') || {}; } catch {}
export function paintTabs(){
  const s = siteStatus[currentSite];
  if (s) siteBtn.dataset.status = s; else delete siteBtn.dataset.status;
  tabsEl.querySelectorAll('.tab').forEach(b => {
    const s = siteStatus[b.dataset.site];
    if (s) b.dataset.status = s; else delete b.dataset.status;
    b.title = s === 'pass' ? 'Last run passed' : s === 'fail' ? 'Last run had failures' : 'Not run yet';
  });
}
export function setSiteStatus(site, ok){
  siteStatus[site] = ok ? 'pass' : 'fail';
  try { localStorage.setItem(STATUS, JSON.stringify(siteStatus)); } catch {}
  paintTabs();
}
