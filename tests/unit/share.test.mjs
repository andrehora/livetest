// Shareable links: a site's hash is the mode, then the site, left out when it
// is the first; a unit one is every part: language and side, framework, example. Reading a hash and writing one are both string work, so
// they are read here; that a pasted link really opens that example in that mode
// is what modes.spec and app.spec drive in a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './env.mjs';

const { githubFromHash, sharedFromHash, siteFromHash, modeFromHash, linkedMode, codeExampleFromHash, frameworkFromHash, langFromHash, shareUrl } = await load('src/share.js');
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

test('a unit link is the language and side, the framework, then the example', () => {
  for (const m of ['python', 'python-create']) {
    const hash = `#${m}#unittest#${PY_IDS[2]}`;
    assert.equal(modeFromHash(hash), m);
    assert.equal(langFromHash(hash), null);
    assert.equal(frameworkFromHash(hash), 'unittest');
    assert.equal(codeExampleFromHash(hash), PY_IDS[2]);
  }
  for (const [side, m] of [['', 'javascript'], ['-create', 'javascript-create']])
    for (const [word, lang] of [['javascript', 'js'], ['typescript', 'ts']]) {
      const hash = `#${word}${side}#mocha#${JS_IDS[2]}`;
      assert.equal(modeFromHash(hash), m, hash);
      assert.equal(langFromHash(hash), lang, hash);
      assert.equal(frameworkFromHash(hash), 'mocha', hash);
      assert.equal(codeExampleFromHash(hash), JS_IDS[2], hash);
    }
  assert.equal(modeFromHash(`#python-practice#pytest#${PRACTICE_IDS[1]}`), 'python-practice');
  assert.equal(codeExampleFromHash(`#python-practice#pytest#${PRACTICE_IDS[1]}`), PRACTICE_IDS[1]);
  assert.equal(siteFromHash(`#python#pytest#${OTHER}`), null, 'a site is not a Python example');
});

test('a part left out or wrong is the default: the example\'s own framework, the first example', () => {
  assert.equal(modeFromHash('#e2e#create'), 'explore');
  assert.equal(siteFromHash('#e2e#create'), null);
  for (const hash of ['#python', '#python#cobol', '#python#pytest']) {
    assert.equal(modeFromHash(hash), 'python', hash);
    assert.equal(codeExampleFromHash(hash), null, hash);
  }
  assert.equal(modeFromHash('#javascript#jasmine#no-such-example'), 'javascript');
  assert.equal(codeExampleFromHash('#javascript#jasmine#no-such-example'), null);
  assert.equal(frameworkFromHash(`#python#jasmine#${PY_IDS[0]}`), null, 'not a Python framework');
});

test('a slash after the hash and stray space are ignored', () => {
  assert.equal(siteFromHash(`#/e2e#${OTHER}`), OTHER);
  assert.equal(siteFromHash(`#e2e#${OTHER} `), OTHER);
});

test('any other hash names nothing, and opens home', () => {
  for (const hash of ['', '#', `#${OTHER}`, '#explore', '#create', `#create#${OTHER}`, '#html', '#html-create',
    `#${PY_IDS[2]}`, '#mutation', '#smells', '#brainstorm', `#${OTHER}#e2e`,
    '#unit', `#unit#python#pytest#${PY_IDS[2]}`, '#cobol', '#python-explore', '#typescript-practice']) {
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

test('home is Python on its first example: "/" or written out in full', () => {
  assert.equal(MODES[0], 'python');
  assert.equal(new URL(shareUrl(HOME, 'python', PY_IDS[0])).hash, `#python#pytest#${PY_IDS[0]}`);
  assert.equal(linkedMode(''), 'python');
  assert.equal(linkedMode('#python'), 'python');
});

test('a site link names the site unless it is the first; a unit link names every part', () => {
  assert.equal(new URL(shareUrl(OTHER, 'explore')).hash, `#e2e#${OTHER}`);
  assert.equal(new URL(shareUrl(HOME, 'explore')).hash, '#e2e');
  assert.equal(new URL(shareUrl(HOME, 'create')).hash, '#e2e-create');
  assert.equal(new URL(shareUrl(OTHER, 'create')).hash, `#e2e-create#${OTHER}`);
  assert.equal(new URL(shareUrl(OTHER, 'python', PY_IDS[2])).hash, `#python#pytest#${PY_IDS[2]}`);
  assert.equal(new URL(shareUrl(OTHER, 'python-create', PY_IDS[0], 'unittest')).hash, `#python-create#unittest#${PY_IDS[0]}`);
  assert.equal(new URL(shareUrl(OTHER, 'javascript', JS_IDS[0])).hash, `#javascript#jasmine#${JS_IDS[0]}`);
  assert.equal(new URL(shareUrl(OTHER, 'javascript-create', JS_IDS[2], 'mocha')).hash, `#javascript-create#mocha#${JS_IDS[2]}`);
  assert.equal(new URL(shareUrl(OTHER, 'python-practice', PRACTICE_IDS[0])).hash, `#python-practice#pytest#${PRACTICE_IDS[0]}`);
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
      assert.equal(codeExampleFromHash(hash), ex, `${m} ${ex}`);
    }
  }
  for (const ex of [PRACTICE_IDS[0], PRACTICE_IDS[2]]) {
    const { hash } = new URL(shareUrl(OTHER, 'python-practice', ex));
    assert.equal(linkedMode(hash), 'python-practice');
    assert.equal(codeExampleFromHash(hash), ex);
  }
  for (const [m, ex, fw] of [['python', PY_IDS[0], 'unittest'], ['javascript', JS_IDS[2], 'mocha']]) {
    const { hash } = new URL(shareUrl(OTHER, m, ex, fw));
    assert.equal(codeExampleFromHash(hash), ex);
    assert.equal(frameworkFromHash(hash), fw);
  }
});

/* ---------- The modes themselves ---------- */

test('the modes run in the order the bar shows them', () => {
  assert.deepEqual(MODES, ['python', 'python-create', 'javascript', 'javascript-create', 'explore', 'create', 'python-practice']);
  assert.equal(MODES[0], 'python', 'the default, so the one "/" opens');
});

test('a saved file\'s link may carry its code and tests as a last part', () => {
  assert.deepEqual(sharedFromHash('#python#pytest#saved:bank#eJxLz'), { m: 'python', lang: null, framework: 'pytest', data: 'eJxLz', link: 'python' });
  assert.deepEqual(sharedFromHash('#typescript#mocha#saved:bank#abc'), { m: 'javascript', lang: 'ts', framework: 'mocha', data: 'abc', link: 'typescript' });
  for (const hash of ['#python#pytest#saved:bank', '#python#pytest#counter#abc', '#python-create#pytest#saved:bank#abc',
    '#python-practice#pytest#saved:bank#abc', '#e2e#saved:bank#abc', '#python#pytest#saved:bank#abc#more', ''])
    assert.equal(sharedFromHash(hash), null, hash);
});

test('a link whose later hashes were written "%23" on the way reads the same', () => {
  assert.deepEqual(sharedFromHash('#python%23pytest%23saved:bank%23eJxLz'), sharedFromHash('#python#pytest#saved:bank#eJxLz'));
  assert.equal(codeExampleFromHash('#python%23pytest%23stack'), 'stack');
  assert.equal(siteFromHash(`#e2e%23${OTHER}`), OTHER);
});

test('a GitHub link names the repo, and the pair when it names one, in its first two parts only', () => {
  assert.deepEqual(githubFromHash('#python#pytest#github:owner/repo:tests/test_app.py'), { repo: 'owner/repo', id: 'github:owner/repo:tests/test_app.py' });
  assert.deepEqual(githubFromHash('#python#github:owner/repo'), { repo: 'owner/repo', id: null });
  assert.deepEqual(githubFromHash('#typescript#mocha#github:o/r:src/a.test.ts'), { repo: 'o/r', id: 'github:o/r:src/a.test.ts' });
  for (const hash of ['#python#pytest#stack#github:o/r', '#nope#github:o/r', '#e2e#github:o/r', '#python#pytest#stack'])
    assert.equal(githubFromHash(hash), null, hash);
});

test('a saved file\'s id is lowercase words only, and its data is kept as written when it cannot be decoded', () => {
  for (const hash of ['#python#pytest#xsaved:bank#abc', '#python#pytest#saved:bankX#abc']) assert.equal(sharedFromHash(hash), null, hash);
  assert.equal(sharedFromHash('#python#pytest#saved:bank#%E0abc').data, '%E0abc');
  assert.equal(sharedFromHash('#python#pytest#saved:bank# %E0 ').data, '%E0');
});

test('an empty part between hashes is skipped', () => {
  assert.equal(siteFromHash(`#e2e##${OTHER}`), OTHER);
});

test('a framework with no example is checked against the first example', () => {
  assert.equal(frameworkFromHash('#python#unittest'), 'unittest');
});

test('the link drops index.html from a subfolder too, and keeps the folder', () => {
  try {
    history.replaceState(null, '', '/app/index.html');
    assert.equal(shareUrl(OTHER, 'explore'), `http://localhost/app/#e2e#${OTHER}`);
    history.replaceState(null, '', '/index.html');
    assert.equal(shareUrl(OTHER, 'explore'), `http://localhost/#e2e#${OTHER}`);
  } finally { history.replaceState(null, '', '/'); }
});

test('a unit link with no example given names the one on screen', () => {
  assert.equal(new URL(shareUrl(OTHER, 'python')).hash, `#python#pytest#${PY_IDS[0]}`);
});

/* ---------- Opening a link, and the address following the screen ---------- */

const { copySharedLink, holdLink, openLinkedRepo, openShared, syncUrl } = await load('src/share.js');
const { packFile, savedFile } = await load('src/code/saved.js');
const { setAppMode, setCodeExample } = await load('src/state.js');
const told = () => document.getElementById('toast').firstChild?.textContent ?? '';
const go = hash => history.replaceState(null, '', `/${hash}`);

test('a GitHub link asks for its repo and pair; any other link asks for nothing', async () => {
  const asked = [];
  const ask = e => asked.push(e.detail);
  document.addEventListener('livetest:open-repo', ask);
  try {
    assert.equal(openLinkedRepo('#python#pytest#stack'), false);
    const hash = '#python#pytest#github:ana/shop:tests/test_cart.py';
    assert.equal(openLinkedRepo(hash), true);
    assert.deepEqual(asked, [{ repo: 'ana/shop', id: 'github:ana/shop:tests/test_cart.py', hash }]);
    // Until the repo opens, the address keeps the link as typed
    go(hash);
    holdLink(hash);
    syncUrl(HOME, 'explore');
    assert.equal(location.hash, hash);
  } finally { document.removeEventListener('livetest:open-repo', ask); }
  // Opened, it says what is on screen
  await new Promise(r => setTimeout(r, 0));
  syncUrl(HOME, 'explore');
  assert.equal(location.hash, '#e2e');
});

test('the address follows the screen, and is left as typed when it already says it', () => {
  go('');
  syncUrl(OTHER, 'explore');
  assert.equal(location.hash, `#e2e#${OTHER}`);
  syncUrl(HOME, 'create');
  assert.equal(location.hash, '#e2e-create');
  // The first site, named or not, is the same place: what was typed stays
  go(`#e2e#${HOME}`);
  syncUrl(HOME, 'explore');
  assert.equal(location.hash, `#e2e#${HOME}`);
  // index.html is still dropped
  history.replaceState(null, '', `/index.html#e2e#${OTHER}`);
  syncUrl(OTHER, 'explore');
  assert.equal(location.pathname, '/');
  assert.equal(location.hash, `#e2e#${OTHER}`);
});

test('a link carrying a file saves it, then becomes its short link', async () => {
  const data = await packFile({ name: 'Bank', code: 'x = 1\n', tests: 'def test_x():\n    pass\n' });
  assert.equal(await openShared(`#python#pytest#saved:bank#${data}`), true);
  assert.equal(location.hash, '#python#pytest#saved:bank');
  assert.equal(told(), 'Saved as Bank');
  assert.equal(savedFile('python', 'saved:bank').code, 'x = 1\n');
  // Opened again, it is the same file, saved once, with nothing to say
  document.getElementById('toast').textContent = '';
  assert.equal(await openShared(`#python#pytest#saved:bank#${data}`), true);
  assert.equal(told(), '');
});

test('a link whose file cannot be read opens home, and says to ask for a new one', async () => {
  assert.equal(await openShared('#python#pytest#saved:bank#notdata'), false);
  assert.equal(location.hash, '');
  assert.equal(told(), 'This link’s file couldn’t be opened. Ask for a new link.');
  assert.equal(await openShared('#python#pytest#stack'), false, 'no file in it');
});

test('Share on a saved file copies a link that carries it, and reads back the same', async () => {
  setAppMode('python');
  setCodeExample('python', 'saved:bank');
  const url = await copySharedLink(HOME, 'python');
  assert.equal(told(), 'Link copied! Anyone who opens it gets this file.');
  const hash = url.slice(url.indexOf('#'));
  assert.match(hash, /^#python#pytest#saved:bank#[\w-]+$/);
  assert.deepEqual(sharedFromHash(hash), { m: 'python', lang: null, framework: 'pytest', data: hash.split('#')[4], link: 'python' });
  // Neither a saved file nor a pair: no link
  setCodeExample('python', 'stack');
  assert.equal(await copySharedLink(HOME, 'python'), null);
  setCodeExample('python', 'saved:bank');
  assert.equal(await copySharedLink(HOME, 'python-create'), null);
  assert.equal(await copySharedLink(HOME, 'explore'), null);
});

test('a file too big for a link says to make it shorter', async () => {
  let seed = 7;
  const random = Array.from({ length: 12000 }, () => String.fromCharCode(33 + ((seed = (seed * 1103515245 + 12345) % 2147483648) >> 16) % 94)).join('');
  const { importShared } = await load('src/code/saved.js');
  const { id } = importShared({ m: 'python', lang: null, framework: 'pytest', name: 'Long', code: random, tests: '' });
  setCodeExample('python', id);
  assert.equal(await copySharedLink(HOME, 'python'), null);
  assert.equal(told(), 'This file is too big to share. Make its code and tests shorter, then try again.');
  setAppMode('explore');
});
