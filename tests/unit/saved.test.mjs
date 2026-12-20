// Files saved from New: the id a name is saved under, what is wrong with a
// name, and what a stored value holds. Saving, reopening and deleting one is
// what python.spec drives in a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { env, load } from './env.mjs';

// A broken stored value, before the module reads it
await env();
localStorage.setItem('live-test-runner:saved', 'not json');
const { MAX_LINK, MAX_NAME, checkName, importShared, packFile, parseKept, savedFiles, slugOf, unpackFile } = await load('src/code/saved.js');

test('a broken stored value reads as no files', () => {
  assert.deepEqual(savedFiles(), []);
});

test('a name is saved under its words, and a number when taken', () => {
  assert.equal(slugOf('Bank account'), 'saved:bank-account');
  assert.equal(slugOf('  Café: v2! '), 'saved:cafe-v2');
  assert.equal(slugOf('???'), 'saved:file');
  assert.equal(slugOf('Bank', ['saved:bank']), 'saved:bank-2');
  assert.equal(slugOf('Bank', ['saved:bank', 'saved:bank-2']), 'saved:bank-3');
  assert.ok(slugOf('a'.repeat(100)).length <= 'saved:'.length + MAX_NAME);
});

test('a name says how to fix it: empty, too long, or taken in any case', () => {
  assert.equal(checkName('Bank'), '');
  assert.match(checkName('   '), /Type a name/);
  assert.match(checkName('a'.repeat(MAX_NAME + 1)), new RegExp(`${MAX_NAME} characters or fewer`));
  assert.match(checkName(' bank ', ['Bank']), /already called bank\. Choose another name/);
});

test('a stored value keeps only the files whole, once each', () => {
  const ok = { id: 'saved:bank', name: 'Bank', m: 'python', lang: 'python', framework: 'pytest', code: 'x = 1\n', tests: '' };
  const ts = { ...ok, id: 'saved:stack', m: 'javascript', lang: 'ts', framework: 'mocha' };
  const kept = parseKept(JSON.stringify({ v: 1, files: [ok, ts, { ...ok }, { ...ok, id: 'Bank' }, { ...ok, id: 'saved:x', lang: 'js' },
    { ...ok, id: 'saved:y', code: null }, { ...ok, id: 'saved:z', name: ' ' }, null] }));
  assert.deepEqual(kept, [ok, ts]);
  assert.deepEqual(parseKept(JSON.stringify({ v: 2, files: [ok] })), []);
  assert.deepEqual(parseKept('{'), []);
  assert.deepEqual(parseKept(null), []);
});

/* ---------- Shared by a link ---------- */

test('a file packed for a link reads back the same, accents and an empty test file too', async () => {
  const f = { name: 'Café', code: 'def f():\n    return "ü → ✓"\n', tests: '' };
  const data = await packFile(f);
  assert.match(data, /^[\w-]+$/);
  assert.deepEqual(await unpackFile(data), f);
});

test('a broken, cut or too big link reads as nothing', async () => {
  const data = await packFile({ name: 'Bank', code: 'x = 1\n'.repeat(50), tests: '' });
  assert.equal(await unpackFile('not a link!'), null);
  assert.equal(await unpackFile('AAAA'), null);
  assert.equal(await unpackFile(data.slice(0, data.length >> 1)), null);
  assert.equal(await unpackFile(await packFile({ name: 'Big', code: 'x'.repeat(300_000), tests: '' })), null);
  // A link over the cap is refused whatever it holds
  let seed = 1;
  const random = Array.from({ length: 12000 }, () => String.fromCharCode(33 + ((seed = (seed * 1103515245 + 12345) % 2147483648) >> 16) % 94)).join('');
  const long = await packFile({ name: 'Long', code: random, tests: '' });
  assert.ok(long.length > MAX_LINK);
  assert.equal(await unpackFile(long), null);
  assert.equal(await unpackFile(await packFile({ name: ' ', code: '', tests: '' })), null);
  assert.equal(await unpackFile(null), null);
});

test('a shared file is saved once, a taken name with a number after it', () => {
  const bank = { m: 'python', lang: null, framework: 'pytest', name: 'Bank', code: 'x = 1\n', tests: '' };
  assert.deepEqual(importShared(bank), { id: 'saved:bank', added: true });
  assert.deepEqual(importShared(bank), { id: 'saved:bank', added: false });
  assert.deepEqual(importShared({ ...bank, code: 'x = 2\n' }), { id: 'saved:bank-2', added: true });
  assert.deepEqual(savedFiles().map(f => f.name), ['Bank', 'Bank 2']);
  assert.match(importShared({ ...bank, framework: 'nope' }).error, /Ask for a new link/);
  assert.match(importShared({ ...bank, m: 'nope' }).error, /Ask for a new link/);
});

test('a pair shared by a link keeps its own file names, and is another file than one without them', async () => {
  const pair = { name: 'test_cart.py', code: 'x = 1\n', tests: 'from cart import x\n', fileNames: { code: 'cart.py', tests: 'test_cart.py' } };
  assert.deepEqual(await unpackFile(await packFile(pair)), pair);
  for (const fileNames of [{ code: '../cart.py', tests: 'test_cart.py' }, { code: 'cart.py', tests: 'cart.py' }, { code: 'cart.rb', tests: 'test_cart.py' }, 'cart.py'])
    assert.equal(await unpackFile(await packFile({ ...pair, fileNames })), null);
  const at = { m: 'python', lang: null, framework: 'pytest' };
  assert.deepEqual(importShared({ ...at, ...pair }), { id: 'saved:test-cart-py', added: true });
  assert.deepEqual(importShared({ ...at, ...pair }), { id: 'saved:test-cart-py', added: false });
  const { fileNames, ...plain } = pair;
  assert.deepEqual(importShared({ ...at, ...plain }).added, true);
  const kept = parseKept(localStorage.getItem('live-test-runner:saved')).filter(f => f.name.startsWith('test_cart'));
  assert.deepEqual(kept.map(f => f.fileNames), [fileNames, undefined]);
});

/* ---------- Saving New, keeping its edits, deleting ---------- */

const core = await load('src/code/core.js');
const { setAppMode, setCodeExample } = await load('src/state.js');
const { deleteAllSaved, deleteSaved, saveNew, savedFile } = await load('src/code/saved.js');
const { setStatus, statusOf } = await load('src/code/progress.js');
// The worker: it takes messages and says nothing, so opening a file starts no runtime
Object.assign(core.session('python'), { worker: { postMessage(){}, terminate(){} }, ready: true });
setAppMode('python');
core.setActive('python');
const onNew = (code, tests) => {
  setCodeExample('python', 'new');
  core.codeEd.value = code; core.testsEd.value = tests;
};
const button = document.getElementById('saveFile');
const python = () => savedFiles().filter(f => f.m === 'python').map(f => f.id);

test('New saved under a name opens as that file, and New is blank again', async () => {
  onNew('def total(xs):\n    return sum(xs)\n', 'def test_total():\n    assert total([1]) == 1\n');
  core.S().edits.set('new/python', 'kept while typing');
  const { id, opened, error } = saveNew('  Wallet ');
  assert.equal(error, undefined);
  assert.equal(id, 'saved:wallet');
  await opened;
  assert.equal(core.exampleOf('python'), 'saved:wallet');
  assert.equal(core.codeEd.value, 'def total(xs):\n    return sum(xs)\n');
  assert.equal(location.hash, '#python#pytest#saved:wallet');
  assert.equal(savedFile('python', id).name, 'Wallet');
  assert.equal(core.S().edits.has('new/python'), false);
  // Beside the picker, Save is now Delete, and the link can be copied
  assert.equal(button.getAttribute('aria-label'), 'Delete');
  assert.equal(document.getElementById('shareFile').hidden, false);
});

test('only New is saved, under a name not taken', () => {
  assert.equal(saveNew('Other').error, 'Only New can be saved.');
  onNew('x = 1\n', '');
  assert.equal(saveNew('wallet').error, 'A file is already called wallet. Choose another name.');
  assert.match(saveNew(' ').error, /Type a name/);
  setAppMode('python-create');
  assert.equal(saveNew('Other').error, 'Only New can be saved.');
  setAppMode('python');
});

test('storage full, nothing is saved, and the error says what to do', () => {
  onNew('x = 1\n', '');
  const { setItem } = window.Storage.prototype;
  window.Storage.prototype.setItem = () => { throw new Error('quota'); };
  try {
    assert.equal(saveNew('Purse').error, 'Storage is full. Delete a saved file, then try again.');
  } finally { window.Storage.prototype.setItem = setItem; }
  assert.equal(savedFile('python', 'saved:purse'), null);
});

test('every edit to a saved file on screen is kept, the last by the time the page goes', async () => {
  await saveNew('Purse').opened;
  core.codeEd.ta.value = 'x = 2\n';
  core.codeEd.ta.dispatchEvent(new Event('input', { bubbles: true }));
  const stored = () => parseKept(localStorage.getItem('live-test-runner:saved')).find(f => f.id === 'saved:purse');
  assert.equal(stored().code, 'x = 1\n', 'written a moment after the typing stops');
  window.dispatchEvent(new Event('pagehide'));
  assert.equal(stored().code, 'x = 2\n');
  // An edit to an example that is not a saved file keeps nothing
  const before = localStorage.getItem('live-test-runner:saved');
  setCodeExample('python', 'stack');
  core.S().shown = { id: 'stack' };
  core.codeEd.ta.dispatchEvent(new Event('input', { bubbles: true }));
  window.dispatchEvent(new Event('pagehide'));
  assert.equal(localStorage.getItem('live-test-runner:saved'), before);
});

test('a saved file deleted on screen leaves for the one before it, and takes its edits and mark', async () => {
  core.S().shown = null;
  setCodeExample('python', 'saved:purse');
  setStatus('saved:purse', true);
  core.S().edits.set('saved:purse/python', 'x = 3\n');
  const list = python(), i = list.indexOf('saved:purse');
  assert.equal(deleteSaved('saved:purse'), true);
  assert.equal(core.exampleOf('python'), list[i - 1]);
  assert.equal(statusOf('saved:purse'), null);
  assert.equal(core.S().edits.has('saved:purse/python'), false);
  assert.equal(core.P().examples['saved:purse'], undefined);
  assert.equal(python().includes('saved:purse'), false);
  assert.equal(deleteSaved('saved:purse'), false);
});

test('one deleted off screen leaves the screen alone; the one a mode was showing leaves for New', () => {
  setCodeExample('python', 'stack');
  assert.equal(deleteSaved('saved:wallet'), true);
  assert.equal(core.exampleOf('python'), 'stack');
  // Not on screen, but the one Python would come back to
  setAppMode('explore');
  const [next] = python();
  setCodeExample('python', next);
  assert.equal(deleteSaved(next), true);
  assert.equal(core.exampleOf('python'), 'new');
  setAppMode('python');
});

test('Reset deletes every saved file, and the one on screen leaves for New', async () => {
  const [first] = python();
  setCodeExample('python', first);
  assert.equal(deleteAllSaved(), true);
  assert.deepEqual(savedFiles(), []);
  assert.equal(localStorage.getItem('live-test-runner:saved'), null);
  assert.equal(core.exampleOf('python'), 'new');
  assert.equal(button.getAttribute('aria-label'), 'Save');
  assert.equal(deleteAllSaved(), true, 'none left, nothing to do');
});
