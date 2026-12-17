import { $id } from './dom.js';
import { escH } from './util.js';
import { mode } from './state.js';
import { S, isCodeMode } from './code/core.js';
import { GUIDE, ORDER } from './code/guide.js';
import { YAML_GUIDE } from './html/guide.js';

/* ---------- The basics: how to write a test, with links to the real docs ----------
   The app bar's ?, before GitHub, opens it. In the unit modes it opens on the framework
   in use, with tabs for the others (code/guide.js); in E2E it shows how to
   write the YAML (html/guide.js), with no tabs. The tab shown is not stored. */

// `code` in a section's text is code
const inline = text => escH(text).replace(/`([^`]+)`/g, '<code>$1</code>');
const link = ({ label, url }) => `<a href="${escH(url)}" target="_blank" rel="noopener">${escH(label)}</a>`;

// One guide's page, as HTML: each section's idea, numbered, its code coloured, and its docs.
// A section with `more` shows another example after the first, each with its own idea.
export function renderGuide(g){
  const sample = ({ text, code }) => `<p>${inline(text)}</p>\n<pre class="code-view guide-code">${g.hl(code).join('\n')}</pre>`;
  return g.sections.map((s, i) => `<section class="guide-sec">
<h3>${i + 1}. ${escH(s.title)}</h3>
${[s, ...(s.more ?? [])].map(sample).join('\n')}
<p class="guide-links">Docs: ${s.links.map(link).join(' · ')}</p>
</section>`).join('') + `<p class="guide-more">More: ${link({ label: g.docs.replace(/^https:\/\/|\/$/g, ''), url: g.docs })}</p>`;
}

const dlg = $id('guide'), tabs = $id('guideTabs'), body = $id('guideBody');
function show(g, tab){
  [...tabs.children].forEach(b => {
    const on = b.id === tab;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
  });
  if (tab){ body.setAttribute('role', 'tabpanel'); body.setAttribute('aria-labelledby', tab); body.removeAttribute('aria-label'); }
  else { body.removeAttribute('role'); body.removeAttribute('aria-labelledby'); body.setAttribute('aria-label', `${g.label} basics`); }
  body.innerHTML = renderGuide(g);
  body.scrollTop = 0;
}
const tabId = fw => `guideTab-${fw}`;
ORDER.forEach((fw, i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.id = tabId(fw);
  b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'guideBody');
  b.innerHTML = GUIDE[fw].logo;
  b.append(GUIDE[fw].label);
  b.addEventListener('click', () => show(GUIDE[fw], b.id));
  b.addEventListener('keydown', e => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = ORDER[(i + step + ORDER.length) % ORDER.length];
    show(GUIDE[next], tabId(next)); $id(tabId(next)).focus();
  });
  tabs.appendChild(b);
});

// The unit modes' guide, on framework `fw`; or, outside them, the YAML's
export function openGuide(fw = isCodeMode(mode) ? S()?.framework : null){
  const unit = isCodeMode(mode);
  $id('guideTitle').textContent = unit ? 'Framework basics' : 'YAML test basics';
  tabs.hidden = !unit;
  dlg.showModal();
  if (!unit){ show(YAML_GUIDE, null); body.focus(); return; }
  const f = GUIDE[fw] ? fw : ORDER[0];
  show(GUIDE[f], tabId(f));
  $id(tabId(f)).focus();
}
$id('guideClose').addEventListener('click', () => dlg.close());
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
// The app bar's ?, named for the guide it opens
const btn = $id('guideBtn');
btn.addEventListener('click', () => openGuide());
function name(){
  const label = isCodeMode(mode) ? 'Framework basics' : 'YAML test basics';
  btn.setAttribute('aria-label', label);
  btn.title = label;
}
document.addEventListener('livetest:mode', name);
