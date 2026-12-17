// Small helpers every mode shares. What the Results head says at the end of a
// run is one of them, so the site modes and the code modes say it alike.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './env.mjs';

const { middleEllipsis, runSummary } = await load('src/util.js');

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
