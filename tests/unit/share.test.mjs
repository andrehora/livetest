// Shareable links: the hash is the mode, then the example, left out when it is
// the mode's first. Reading a hash and writing one are both string work, so
// they are read here; that a pasted link really opens that example in that mode
// is what modes.spec and app.spec drive in a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './env.mjs';

const { siteFromHash, modeFromHash, linkedMode, codeExampleFromHash, shareUrl } = await load('src/share.js');
const { CODE_IDS: PY_IDS, CODE_IDS: JS_IDS } = await load('examples/code.js');
const { MODES } = await load('src/modes.js');
const { PRACTICE_IDS } = await load('examples/practice.js');
const { SITE_IDS } = await load('examples/html/examples.js');

const HOME = SITE_IDS[0];
const OTHER = SITE_IDS[1];

/* ---------- Reading a link ---------- */

test('a site is named after "#e2e", and Create after "#e2e-create"', () => {
  assert.equal(modeFromHash(`#e2e#${OTHER}`), 'explore');
  assert.equal(siteFromHash(`#e2e#${OTHER}`), OTHER);
  assert.equal(modeFromHash('#e2e'), 'explore');
  assert.equal(siteFromHash('#e2e'), null);
  assert.equal(modeFromHash(`#e2e-create#${OTHER}`), 'create');
  assert.equal(siteFromHash(`#e2e-create#${OTHER}`), OTHER);
  assert.equal(modeFromHash('#e2e-create'), 'create');
});

test('a code mode is named, then its own example', () => {
  for (const m of ['python', 'python-create']) {
    assert.equal(modeFromHash(`#${m}#${PY_IDS[2]}`), m);
    assert.equal(codeExampleFromHash(`#${m}#${PY_IDS[2]}`), PY_IDS[2]);
  }
  for (const m of ['javascript', 'javascript-create']) {
    assert.equal(modeFromHash(`#${m}#${JS_IDS[2]}`), m);
    assert.equal(codeExampleFromHash(`#${m}#${JS_IDS[2]}`), JS_IDS[2]);
  }
  assert.equal(codeExampleFromHash('#python'), null);
  assert.equal(siteFromHash(`#python#${OTHER}`), null, 'a site is not a Python example');
});

test('an example the mode does not have is its first', () => {
  assert.equal(modeFromHash('#e2e#create'), 'explore');
  assert.equal(siteFromHash('#e2e#create'), null);
  assert.equal(modeFromHash('#javascript#no-such-example'), 'javascript');
  assert.equal(codeExampleFromHash('#javascript#no-such-example'), null);
});

test('a slash after the hash and stray space are ignored', () => {
  assert.equal(siteFromHash(`#/e2e#${OTHER}`), OTHER);
  assert.equal(siteFromHash(`#e2e#${OTHER} `), OTHER);
});

test('any other hash names nothing, and opens home', () => {
  for (const hash of ['', '#', `#${OTHER}`, '#explore', '#create', `#create#${OTHER}`, '#html', '#html-create',
    `#${PY_IDS[2]}`, '#mutation', '#smells', '#brainstorm', `#${OTHER}#e2e`]) {
    assert.equal(modeFromHash(hash), null, hash);
    assert.equal(siteFromHash(hash), null, hash);
    assert.equal(codeExampleFromHash(hash), null, hash);
    assert.equal(linkedMode(hash), 'python', hash);
  }
});

test('a percent-encoded hash is decoded, and a broken one does not throw', () => {
  assert.equal(siteFromHash(`#e2e#${encodeURIComponent(OTHER)}`), OTHER);
  assert.equal(siteFromHash('#e2e#%E0%A4%A'), null);
});

/* ---------- Writing one ---------- */

test('home is Python on its first example: "/" or "#python"', () => {
  assert.equal(MODES[0], 'python');
  assert.equal(new URL(shareUrl(HOME, 'python', PY_IDS[0])).hash, '#python');
  assert.equal(linkedMode(''), 'python');
  assert.equal(linkedMode('#python'), 'python');
  assert.equal(linkedMode(`#python#${PY_IDS[0]}`), 'python');
});

test('every place names its mode, and the example unless it is the first', () => {
  assert.equal(new URL(shareUrl(OTHER, 'explore')).hash, `#e2e#${OTHER}`);
  assert.equal(new URL(shareUrl(HOME, 'explore')).hash, '#e2e');
  assert.equal(new URL(shareUrl(HOME, 'create')).hash, '#e2e-create');
  assert.equal(new URL(shareUrl(OTHER, 'create')).hash, `#e2e-create#${OTHER}`);
  assert.equal(new URL(shareUrl(OTHER, 'python', PY_IDS[2])).hash, `#python#${PY_IDS[2]}`);
  assert.equal(new URL(shareUrl(OTHER, 'python-create', PY_IDS[0])).hash, '#python-create');
  assert.equal(new URL(shareUrl(OTHER, 'javascript', JS_IDS[0])).hash, '#javascript');
  assert.equal(new URL(shareUrl(OTHER, 'javascript-create', JS_IDS[2])).hash, `#javascript-create#${JS_IDS[2]}`);
});

test('the link drops index.html', () => {
  assert.doesNotMatch(shareUrl(OTHER, 'explore'), /index\.html/);
});

test('what a link says is what reading it back gives', () => {
  for (const m of ['explore', 'create']) for (const id of [HOME, OTHER]){
    const { hash } = new URL(shareUrl(id, m));
    assert.equal(siteFromHash(hash) || HOME, id, `${m} ${id}`);
    assert.equal(linkedMode(hash), m, `${m} ${id}`);
  }
  for (const m of ['python', 'python-create', 'javascript', 'javascript-create']) {
    const ids = m.startsWith('python') ? PY_IDS : JS_IDS;
    for (const ex of [ids[0], ids[2]]) {
      const { hash } = new URL(shareUrl(OTHER, m, ex));
      assert.equal(linkedMode(hash), m, `${m} ${ex}`);
      assert.equal(codeExampleFromHash(hash) || ids[0], ex, `${m} ${ex}`);
    }
  }
  // Practice's links name a lesson, its first left out as every mode's is
  const hash = new URL(shareUrl(OTHER, 'python-practice', PRACTICE_IDS[0])).hash;
  assert.equal(hash, '#python-practice');
  assert.equal(linkedMode(hash), 'python-practice');
});

/* ---------- The modes themselves ---------- */

test('the modes run in the order the bar shows them', () => {
  assert.deepEqual(MODES, ['python', 'python-create', 'javascript', 'javascript-create', 'explore', 'create', 'python-practice']);
  assert.equal(MODES[0], 'python', 'the default, so the one "/" opens');
});
