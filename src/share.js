import { SITES, SITE_IDS } from '../examples/html/examples.js';
import { $id } from './dom.js';
import { MODES, setMode } from './modes.js';
import { selectSite } from './picker.js';
import { chooseFramework, chooseLang, selectExample } from './code/code.js';
import { CODE_MODES, exampleOf, codeModeOf, isExample, isPractice, ownFramework, session, shownFramework, writtenFor } from './code/core.js';
import { editorSite, mode, recording, running } from './state.js';
import { toast } from './ui.js';

/* ---------- Shareable links: the mode and the example are the URL's hash ----
   ".../livetest/#e2e-create#coupon-code" opens that example in that mode, so a link
   points at what you were doing as well as what you were looking at — which is
   what makes an exercise something you can hand to somebody. The hash is used
   rather than a query so the link still works from a subfolder on GitHub Pages,
   with no server rule behind it.

   A site's link is the mode, then the site, left out when it is the first:
   "#e2e", "#e2e-create#coupon-code". A unit link always says every part: the
   language ("python", "javascript" or "typescript", the `link` its profile
   gives it) with the side after it as the sites' is ("-create", "-practice"),
   the framework, and the example or lesson: "#python#pytest#stack",
   "#typescript-create#mocha#stack", "#python-practice#pytest#username".
   A shorter one still opens, filling in the example's own framework and the
   first example, and is then written out in full.
   Home is "/": Python on its first example, kept as typed. Any other hash is home.
   A GitHub repo's pair (code/github.js) is linked by its id,
   "#python#pytest#github:owner/repo:tests/test_app.py": opening the link fetches
   the repo again, then opens the pair. A repo alone, "#python#github:owner/repo",
   opens it on its first pair.  */

// The parts of the fragment, in the order they are written. A fragment is
// everything after the first "#", so the second one is just a separator.
const parts = (hash = location.hash) => hash.replace(/^#\/?/, '').split('#')
  .map(p => { try { return decodeURIComponent(p.trim()); } catch { return p.trim(); } })
  .filter(Boolean);

// The sites' modes by their own words
const SITE_LINKS = { explore: 'e2e', create: 'e2e-create' };
const SITE_MODE = Object.fromEntries(Object.entries(SITE_LINKS).map(([m, l]) => [l, m]));
// A code mode by each language it has, the profile's `link`, and its side
const sideOf = m => (isPractice(m) ? '-practice' : m.endsWith('-create') ? '-create' : '');
const langsOf = area => CODE_MODES[area].langs || [{ id: null, link: CODE_MODES[area].link }];
const UNIT = {};                     // "<language><side>" -> { mode, lang }
for (const m of MODES){
  const area = codeModeOf(m);
  if (area) for (const l of langsOf(area)) UNIT[l.link + sideOf(m)] = { mode: m, lang: l.id };
}
const isFramework = (area, fw) => CODE_MODES[area].frameworks.some(f => f.id === fw);
// What a hash says: the mode, the language a code mode is in, and the site, or
// the code mode's example and the framework, one the example is written for.
// What it leaves out or gets wrong is null.
const read = (hash = location.hash) => {
  const [first, ...rest] = parts(hash);
  if (SITE_MODE[first]) return { mode: SITE_MODE[first], lang: null, site: SITES[rest[0]] ? rest[0] : null, codeExample: null, framework: null };
  const at = UNIT[first];
  if (!at) return { mode: null, lang: null, site: null, codeExample: null, framework: null };
  const area = codeModeOf(at.mode), [fw, ex] = rest;
  const codeExample = isExample(area, ex) ? ex : null;
  const fits = isFramework(area, fw) && writtenFor(codeExample ?? CODE_MODES[area].ids[0], fw, area);
  return { mode: at.mode, lang: at.lang, site: null, codeExample, framework: fits ? fw : null };
};
// The GitHub repo a unit link names, and its pair if it names one, not
// opened yet: { repo, id }, id null for the repo alone; or null
export const githubFromHash = (hash = location.hash) => {
  const [first, ...rest] = parts(hash), at = UNIT[first];
  const ex = rest.slice(0, 2).find(p => p.startsWith('github:'));
  const m = at && ex && /^github:([\w.-]+\/[\w.-]+?)(?::(.+))?$/.exec(ex);
  if (!m || (m[2] && isExample(codeModeOf(at.mode), ex))) return null;
  return { repo: m[1], id: m[2] ? ex : null };
};
// The link of a repo still being fetched and checked: the address keeps it as
// typed until the repo opens, then says the pair it opened
let linking = null;
// Keeps a repo's link in the address from the start, before the repo is asked for
export const holdLink = (hash = location.hash) => { if (githubFromHash(hash)) linking = hash; };
// Asks code/github.js to fetch the repo a link names and open its pair
export const openLinkedRepo = (hash = location.hash) => {
  const gh = githubFromHash(hash);
  if (!gh) return false;
  const detail = { ...gh, hash };
  linking = hash;
  document.dispatchEvent(new CustomEvent('livetest:open-repo', { detail }));
  Promise.resolve(detail.opened).finally(() => {
    if (linking !== hash) return;
    linking = null;
    syncUrl();
  });
  return true;
};
export const siteFromHash = hash => read(hash).site;
export const codeExampleFromHash = hash => read(hash).codeExample;
export const modeFromHash = hash => read(hash).mode;
// The language a link names, for a code mode that has languages; null otherwise
export const langFromHash = hash => read(hash).lang;
// The framework a link names; null when it names none the example is written for
export const frameworkFromHash = hash => read(hash).framework;
// Sets the language a link names before its mode opens, so it opens in it
export const applyLang = (m, hash) => { const l = langFromHash(hash); if (l) chooseLang(codeModeOf(m), l); };
// Sets the framework a link names, or the example's own: once the example is chosen,
// as which frameworks there are to choose from is the example's to say
export const applyFramework = (m, hash) => {
  const area = codeModeOf(m);
  if (area) chooseFramework(area, frameworkFromHash(hash) || ownFramework(area, exampleOf(m)));
};
// The mode a link opens: the one it names, else home's
export const linkedMode = hash => modeFromHash(hash) || MODES[0];
// "/index.html" and "/" are the same page, and the shorter one is the link worth
// sharing, so the file name is dropped: ".../#e2e#newsletter-signup".
const homePath = () => location.pathname.replace(/(^|\/)index\.html$/, '$1');
// The hash for a place: a site's mode and site, the first left out; a code
// mode's every part, the framework the one the example shows in
const hashOf = (id, m, codeExample = codeModeOf(m) && exampleOf(m), framework) => {
  const area = codeModeOf(m);
  if (!area) return `#${SITE_LINKS[m]}${id === SITE_IDS[0] ? '' : '#' + id}`;
  const lang = langsOf(area).find(l => l.id === session(area).lang) || langsOf(area)[0];
  return `#${lang.link}${sideOf(m)}#${framework ?? shownFramework(area, codeExample)}#${codeExample}`;
};
export const shareUrl = (id = editorSite, m = mode, codeExample, framework) =>
  `${location.origin}${homePath()}${location.search}${hashOf(id, m, codeExample, framework)}`;
// Whether the address already says this place: a unit place written out in
// full, a site with or without the first site named, or "/" for home, Python
// on its first example in its own framework
const says = (id, m) => {
  const hash = hashOf(id, m);
  if (location.hash && !codeModeOf(m)) return modeFromHash() === m && (siteFromHash() || SITE_IDS[0]) === id && parts().length <= 2;
  if (location.hash) return location.hash === hash;
  const home = MODES[0], first = CODE_MODES[codeModeOf(home)].ids[0];
  return m === home && hash === hashOf(id, home, first, ownFramework(codeModeOf(home), first));
};

// Walking the 100 examples would fill the back button with steps nobody took on
// purpose, so the URL is replaced rather than pushed. An address that already
// says what is showing is left as typed; "index.html" is still dropped.
export function syncUrl(id = editorSite, m = mode){
  if (applying || (linking && location.hash === linking)) return;
  if (location.pathname === homePath() && says(id, m)) return;
  try { history.replaceState(null, '', says(id, m) ? location.href.replace(/index\.html(?=[?#]|$)/, '') : shareUrl(id, m)); } catch {}
}
export async function copyLink(id = editorSite, m = mode){
  const url = shareUrl(id, m);
  try { await navigator.clipboard.writeText(url); }
  catch {
    const t = document.createElement('textarea');
    t.value = url; document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); } catch {}
    t.remove();
  }
  toast('Link copied!');
  return url;
}
$id('share').addEventListener('click', () => copyLink(editorSite));
// Someone pasting a link into the bar, or going back, changes the mode and the
// example too. The mode goes first: it decides which file the example's editor
// is about to be handed.
// While a pasted link is applied, the address is the link: the steps on the
// way (the mode, then the example) must not write a half of it back over it.
let applying = false;
window.addEventListener('hashchange', () => {
  if (running || recording) return;
  // A GitHub pair not opened yet: its mode now, the pair once the repo is in
  const hash = location.hash, gh = githubFromHash(hash);
  if (gh){
    applying = true;
    try { applyLang(linkedMode(hash), hash); if (linkedMode(hash) !== mode) setMode(linkedMode(hash)); }
    finally { applying = false; }
    openLinkedRepo(hash);
    return;
  }
  // An emptied hash is home: Python, on its first example.
  const m = linkedMode();
  const id = siteFromHash() || SITE_IDS[0];
  const ex = codeModeOf(m) && (codeExampleFromHash() || CODE_MODES[codeModeOf(m)].ids[0]);
  applying = true;
  try {
    applyLang(m);                    // the language, before the mode opens in it
    if (m !== mode) setMode(m);      // first: it decides which file the example gets
    if (ex){ if (ex !== exampleOf(m)) selectExample(ex); applyFramework(m); }
    else if (id !== editorSite) selectSite(id);
  } finally { applying = false; }
  syncUrl(id, m);                    // a link in no known shape becomes home's
});
