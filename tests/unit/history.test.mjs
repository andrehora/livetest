// Run history: what makes two runs the same test, which is what the flaky badge
// is counted over. Editing a test has to start a fresh history, or a badge
// would be about a test nobody is looking at any more.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './env.mjs';

const { testKey, recordHistory, runHistory } = await load('src/html/history.js');
const { validate } = await load('src/html/parse.js');

const testsOf = text => validate(text).spec.tests;

test('the same title and the same steps are the same test', () => {
  const a = testsOf('test: T\nsteps:\n  - click: A\n')[0];
  const b = testsOf('test: T\nsteps:\n  - click: A\n')[0];
  assert.equal(testKey(a, 'login'), testKey(b, 'login'));
});

test('where a step was written is not part of what the test is', () => {
  // The same test with a comment above it is the same test.
  const a = testsOf('test: T\nsteps:\n  - click: A\n')[0];
  const b = testsOf('# a note\n\ntest: T\nsteps:\n  - click: A\n')[0];
  assert.equal(testKey(a, 'login'), testKey(b, 'login'));
});

test('editing a step starts a fresh history', () => {
  const a = testsOf('test: T\nsteps:\n  - click: A\n')[0];
  const b = testsOf('test: T\nsteps:\n  - click: B\n')[0];
  assert.notEqual(testKey(a, 'login'), testKey(b, 'login'));
});

test('renaming a test starts a fresh history', () => {
  const a = testsOf('test: One\nsteps:\n  - click: A\n')[0];
  const b = testsOf('test: Two\nsteps:\n  - click: A\n')[0];
  assert.notEqual(testKey(a, 'login'), testKey(b, 'login'));
});

test('the same test on two sites is two tests', () => {
  const t = testsOf('test: T\nsteps:\n  - click: A\n')[0];
  assert.notEqual(testKey(t, 'login'), testKey(t, 'signup'));
  assert.match(testKey(t, 'login'), /^login:/, 'the key says which site it is about');
});

test('a run is remembered, and only the last twenty', () => {
  const key = 'fixture:only';
  for (let i = 0; i < 25; i++) recordHistory(key, i % 2 === 0);
  assert.equal(runHistory[key].length, 20);
  assert.deepEqual(runHistory[key].slice(-2), [0, 1], 'the newest runs are the ones kept');
});

/* ---------- The badge ---------- */

const { paintHistory } = await load('src/html/history.js');
// A test's section, as the Results panel draws it, with a history of its own
const section = (runs, state = 'passed') => {
  const key = `fixture:${Math.random()}`;
  for (const ok of runs) recordHistory(key, ok);
  const sec = document.createElement('section');
  sec.dataset.key = key; sec.dataset.state = state;
  sec.innerHTML = '<span class="flaky" hidden>flaky</span><span class="hist"></span>';
  paintHistory(sec);
  return sec;
};
const dots = sec => [...sec.querySelectorAll('.hist i')].map(i => i.className);

test('the history shows the last ten runs, a dot each, and says how many passed', () => {
  const sec = section([0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0].map(Boolean));
  assert.deepEqual(dots(sec), [...Array(9).fill('h-pass'), 'h-fail']);
  assert.equal(sec.querySelector('.hist').title, 'Passed 9 of the last 10 runs');
});

test('a test that passed and failed unchanged is flaky; always one way, or once, is not', () => {
  assert.equal(section([true, false, true]).querySelector('.flaky').hidden, false);
  assert.equal(section([true, true]).querySelector('.flaky').hidden, true);
  assert.equal(section([false, false]).querySelector('.flaky').hidden, true);
  assert.equal(section([true]).querySelector('.flaky').hidden, true);
  const none = section([]);
  assert.equal(none.querySelector('.hist').title, '');
  assert.deepEqual(dots(none), []);
});

test('a test failing now is failing, not flaky', () => {
  assert.equal(section([true, false], 'failed').querySelector('.flaky').hidden, true);
});
