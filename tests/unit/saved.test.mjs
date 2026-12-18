// Files saved from New: the id a name is saved under, what is wrong with a
// name, and what a stored value holds. Saving, reopening and deleting one is
// what python.spec drives in a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { env, load } from './env.mjs';

// A broken stored value, before the module reads it
await env();
localStorage.setItem('live-test-runner:saved', 'not json');
const { MAX_NAME, checkName, parseKept, savedFiles, slugOf } = await load('src/code/saved.js');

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
