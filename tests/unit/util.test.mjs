// Small helpers every mode shares. What the Results head says at the end of a
// run is one of them, so the site modes and the code modes say it alike.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './env.mjs';

const { band, escRe, holdWidth, middleEllipsis, norm, clean, plural, runSummary, sleep } = await load('src/util.js');

test('a run that passed says how many tests and how long', () => {
  assert.deepEqual(runSummary({ ran: 4, passed: 4, secs: '0.3' }), { text: 'All 4 tests passed in 0.3s', ok: true });
  assert.deepEqual(runSummary({ ran: 1, passed: 1, secs: '0.1' }), { text: 'The test passed in 0.1s', ok: true });
});

test('a run that failed says how many of how many', () => {
  assert.deepEqual(runSummary({ ran: 4, passed: 3, secs: '0.3' }), { text: '1 of 4 tests failed (0.3s)', ok: false });
  assert.deepEqual(runSummary({ ran: 1, passed: 0, secs: '2.0' }), { text: '1 of 1 test failed (2.0s)', ok: false });
});

test('a stopped run says how far it got', () => {
  assert.deepEqual(runSummary({ ran: 3, passed: 2, secs: '1.0', stopped: true }), { text: 'Stopped. 2 of 3 tests passed.', ok: false });
  assert.deepEqual(runSummary({ ran: 1, passed: 0, secs: '1.0', stopped: true }), { text: 'Stopped. 0 of 1 test passed.', ok: false });
});

test('a long path loses whole folders from its middle, its last ones kept', () => {
  assert.equal(middleEllipsis('tests/test_cart.py'), 'tests/test_cart.py');
  assert.equal(middleEllipsis('packages/core/src/very/deep/folder/tests/test_utilities.py'), '…/folder/tests/test_utilities.py');
  // pytest's and unittest's files of an example still differ once cut
  assert.equal(middleEllipsis('examples/python/average/unittest/test_average.py'), '…/average/unittest/test_average.py');
  assert.equal(middleEllipsis('examples/python/average/pytest/test_average.py'), '…/average/pytest/test_average.py');
  assert.equal(middleEllipsis('examples/python/age-input/unittest/test_age_input.py'), '…/unittest/test_age_input.py');
});

test('a name with no folders to lose is cut by characters, more of its end kept', () => {
  assert.equal(middleEllipsis('abcdefghij', 5), 'a…hij');
  assert.equal(middleEllipsis('a/an_extremely_long_file_name_for_a_test.py', 20), 'a/an_ex…or_a_test.py');
});

test('a name exactly as long as the limit is kept, and a cut exactly as long is taken', () => {
  assert.equal(middleEllipsis('abcde', 5), 'abcde');
  assert.equal(middleEllipsis('aaaa/bbbb/c.py', 11), '…/bbbb/c.py');
});

test('a path keeps its first folders when they fit, and only its last part when nothing else does', () => {
  assert.equal(middleEllipsis('ab/cdefgh/ij/k.py', 12), 'ab/…/ij/k.py');
  assert.equal(middleEllipsis('aaaaaaaa/bbbbbbbb/c.py', 10), '…/c.py');
});

test('norm makes text one-spaced, trimmed and lowercase; clean keeps the case; nothing is empty', () => {
  assert.equal(norm('  Log   In \n'), 'log in');
  assert.equal(clean('  Log   In \n'), 'Log In');
  assert.equal(norm(undefined), '');
  assert.equal(clean(null), '');
});

test('plural adds an s, or the plural given, unless there is one', () => {
  assert.equal(plural(1, 'test'), '1 test');
  assert.equal(plural(3, 'test'), '3 tests');
  assert.equal(plural(0, 'smell'), '0 smells');
  assert.equal(plural(2, 'mouse', 'mice'), '2 mice');
});

test('escRe makes text match only itself', () => {
  assert.equal(escRe('a.b*c'), 'a\\.b\\*c');
  const re = new RegExp(`^${escRe('(1+1)? [x]{2} ^$ a|b \\')}$`);
  assert.ok(re.test('(1+1)? [x]{2} ^$ a|b \\'));
  assert.ok(!new RegExp(escRe('a.c')).test('abc'));
});

test('a score is ok at 100, warn from 60, bad below', () => {
  assert.deepEqual([100, 99, 60, 59, 0].map(band), ['ok', 'warn', 'warn', 'bad', 'bad']);
});

test('sleep waits, then resolves', async () => {
  const start = Date.now(), p = sleep(20);
  assert.ok(p instanceof Promise);
  await p;
  assert.ok(Date.now() - start >= 15);
});

test('a button held keeps the width it had, and lets go when released', () => {
  const btn = document.createElement('button');
  Object.defineProperty(btn, 'offsetWidth', { value: 0, configurable: true });
  holdWidth(btn, true);
  assert.equal(btn.style.minWidth, '', 'with no width to keep, nothing is held');
  Object.defineProperty(btn, 'offsetWidth', { value: 80 });
  holdWidth(btn, true);
  assert.equal(btn.style.minWidth, '80px');
  btn.style.minWidth = '90px';
  holdWidth(btn, true);
  assert.equal(btn.style.minWidth, '90px', 'a width already held stays');
  holdWidth(btn, false);
  assert.equal(btn.style.minWidth, '');
});
