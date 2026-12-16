// Each code example's last run, pass or fail: kept by id, and cleared. The
// picker's ✓ and ✕, in a browser, are practice.spec.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { env, load } from './env.mjs';

// A broken stored value, before the module reads it
await env();
localStorage.setItem('live-test-runner:progress', 'not json');
const { PROGRESS, clearProgress, progress, setStatus, statusOf } = await load('src/code/progress.js');
const { LESSON_OF } = await load('examples/practice.js');

test('a broken stored value reads as nothing run', () => {
  assert.deepEqual(progress(), {});
  assert.equal(statusOf('counter'), null);
});

test('the last run is kept by id alone, pass or fail, and cleared', () => {
  let told = 0;
  document.addEventListener('livetest:progress', () => told++);
  setStatus('counter', true); setStatus('counter', true); setStatus(LESSON_OF.calculator, false);
  assert.equal(statusOf('counter'), 'pass');
  assert.equal(statusOf(LESSON_OF.calculator), 'fail');
  assert.equal(told, 2);
  // The last run wins
  setStatus('counter', false);
  assert.equal(statusOf('counter'), 'fail');
  assert.deepEqual(JSON.parse(localStorage.getItem(PROGRESS)), { status: { counter: 'fail', [LESSON_OF.calculator]: 'fail' } });
  clearProgress();
  assert.equal(statusOf('counter'), null);
  assert.equal(localStorage.getItem(PROGRESS), null);
});
