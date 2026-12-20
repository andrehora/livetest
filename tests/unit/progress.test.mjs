// Each code example's last run, pass or fail: kept by id, and cleared. The
// picker's ✓ and ✕, in a browser, are practice.spec.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { env, load } from './env.mjs';

// A broken stored value, before the module reads it
await env();
localStorage.setItem('live-test-runner:progress', 'not json');
const { PROGRESS, clearProgress, forgetStatus, progress, setStatus, statusOf } = await load('src/code/progress.js');
const { setAppMode, setCodeExample } = await load('src/state.js');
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

test('a GitHub pair keeps its mark for the session, and is never stored', () => {
  setStatus('github:ana/shop:tests/test_cart.py', true);
  setStatus('counter', true);
  assert.equal(statusOf('github:ana/shop:tests/test_cart.py'), 'pass');
  assert.deepEqual(JSON.parse(localStorage.getItem(PROGRESS)), { status: { counter: 'pass' } });
  clearProgress();
});

test('a deleted saved file takes its mark with it; one never run changes nothing', () => {
  let told = 0;
  const count = () => told++;
  document.addEventListener('livetest:progress', count);
  setStatus('saved:bank', false);
  forgetStatus('saved:bank');
  assert.equal(statusOf('saved:bank'), null);
  assert.equal(told, 2);
  forgetStatus('saved:never');
  assert.equal(told, 2);
  document.removeEventListener('livetest:progress', count);
  clearProgress();
});

test('a whole run of an example marks it; a part of one, Create\'s, Practice\'s or New\'s does not', () => {
  const ran = detail => document.dispatchEvent(new CustomEvent('livetest:code-ran', { detail }));
  setAppMode('python');
  setCodeExample('python', 'stack');
  ran({ whole: true, ok: true });
  assert.equal(statusOf('stack'), 'pass');
  ran({ whole: false, ok: false });
  assert.equal(statusOf('stack'), 'pass', 'one test run alone is not the example\'s run');
  for (const m of ['python-create', 'python-practice']){
    setAppMode(m);
    ran({ whole: true, ok: false });
    assert.equal(statusOf('stack'), 'pass', m);
  }
  setAppMode('python');
  setCodeExample('python', 'new');
  ran({ whole: true, ok: true });
  assert.equal(statusOf('new'), null);
  clearProgress();
});

test('a lesson is marked by whether its goals were met', () => {
  const ran = detail => document.dispatchEvent(new CustomEvent('livetest:lesson-ran', { detail }));
  ran({ id: LESSON_OF.calculator, met: false });
  assert.equal(statusOf(LESSON_OF.calculator), 'fail');
  ran({ id: LESSON_OF.calculator, met: true });
  assert.equal(statusOf(LESSON_OF.calculator), 'pass');
  clearProgress();
});
