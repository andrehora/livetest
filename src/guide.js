import { $id } from './dom.js';
import { escH } from './util.js';
import { mode } from './state.js';
import { S, isCodeMode } from './code/core.js';
import { GUIDE, ORDER, SECTIONS } from './code/guide.js';
import { YAML_GUIDE } from './html/guide.js';

/* ---------- The basics: how to write a test, with links to the real docs ----------
   The app bar's ? opens it, before GitHub. In the unit modes it opens on the framework
   in use, with a row of tabs for the frameworks (code/guide.js) and one for the
   ideas: an idea's tab shows that idea in every framework, to compare them. One
   tab of the two rows is selected. In E2E it shows how to write the YAML
   (html/guide.js), with no tabs. The tab shown is not stored. */

// `code` in a section's text is code
const inline = text => escH(text).replace(/`([^`]+)`/g, '<code>$1</code>');
const link = ({ label, url }) => `<a href="${escH(url)}" target="_blank" rel="noopener">${escH(label)}</a>`;

// A section's idea, its code coloured, and its docs, under `heading`.
// A section with `more` shows another example after the first, each with its own idea.
function section(g, s, heading){
  const sample = ({ text, code }) => `<p>${inline(text)}</p>\n<pre class="code-view guide-code">${g.hl(code).join('\n')}</pre>`;
  return `<section class="guide-sec">
<h3>${escH(heading)}</h3>
${[s, ...(s.more ?? [])].map(sample).join('\n')}
<p class="guide-links">Docs: ${s.links.map(link).join(' · ')}</p>
</section>`;
}

// One guide's page, as HTML: each section, numbered, and its docs
export function renderGuide(g){
  return g.sections.map((s, i) => section(g, s, `${i + 1}. ${s.title}`)).join('')
    + `<p class="guide-more">More: ${link({ label: g.docs.replace(/^https:\/\/|\/$/g, ''), url: g.docs })}</p>`;
}

// The idea `i` in every framework, each under its name
export function renderIdea(i){
  return ORDER.map(fw => section(GUIDE[fw], GUIDE[fw].sections[i], GUIDE[fw].label)).join('');
}

const dlg = $id('guide'), tabs = $id('guideTabs'), ideas = $id('guideIdeas'), body = $id('guideBody');
// Select tab `id` (none in E2E) and show `html`, named by the tab or by `label`
function show(html, id, label){
  for (const list of [tabs, ideas]){
    const all = [...list.children], has = all.some(b => b.id === id);
    all.forEach((b, i) => {
      const on = b.id === id;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on || (!has && i === 0) ? 0 : -1;
    });
  }
  if (id){ body.setAttribute('role', 'tabpanel'); body.setAttribute('aria-labelledby', id); body.removeAttribute('aria-label'); }
  else { body.removeAttribute('role'); body.removeAttribute('aria-labelledby'); body.setAttribute('aria-label', label); }
  body.innerHTML = html;
  body.scrollTop = 0;
}
const fwId = fw => `guideTab-${fw}`, ideaId = i => `guideIdea-${i}`;
const showFw = fw => show(renderGuide(GUIDE[fw]), fwId(fw));
const showIdea = i => show(renderIdea(i), ideaId(i));
// A row of tabs; the arrows move along it, round its ends
function row(list, keys, id, fill, open){
  keys.forEach((k, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.id = id(k);
    b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'guideBody');
    fill(b, k);
    b.addEventListener('click', () => open(k));
    b.addEventListener('keydown', e => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const next = keys[(i + step + keys.length) % keys.length];
      open(next); $id(id(next)).focus();
    });
    list.appendChild(b);
  });
}
row(tabs, ORDER, fwId, (b, fw) => { b.innerHTML = GUIDE[fw].logo; b.append(GUIDE[fw].label); }, showFw);
row(ideas, SECTIONS.map((_, i) => i), ideaId, (b, i) => { b.textContent = SECTIONS[i]; }, showIdea);

// The unit modes' guide, on framework `fw`; or, outside them, the YAML's
export function openGuide(fw = isCodeMode(mode) ? S()?.framework : null){
  const unit = isCodeMode(mode);
  $id('guideTitle').textContent = unit ? 'Testing framework basics' : 'E2E testing basics';
  tabs.hidden = ideas.hidden = !unit;
  dlg.showModal();
  if (!unit){ show(renderGuide(YAML_GUIDE), null, 'YAML basics'); body.focus(); return; }
  const f = GUIDE[fw] ? fw : ORDER[0];
  showFw(f);
  $id(fwId(f)).focus();
}
$id('guideClose').addEventListener('click', () => dlg.close());
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
// The app bar's ?, named for the guide it opens
const btn = $id('guideBtn');
btn.addEventListener('click', () => openGuide());
function name(){
  const label = isCodeMode(mode) ? 'Testing framework basics' : 'E2E testing basics';
  btn.setAttribute('aria-label', label);
  btn.title = label;
}
document.addEventListener('livetest:mode', name);
