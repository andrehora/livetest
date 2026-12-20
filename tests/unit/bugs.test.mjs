// The site modes' Mutation tab: a mutation is one patch on the page's source,
// a hunt scores what the tests made of each, and the tab lists them by how
// they stand. Putting one on the page loads it in the frame, which only a
// browser does: injecting, repairing and hunting are bugs.spec's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, spec } from './env.mjs';

const { bugsFor, clearBugs, hunt, inject, patch, percent, renderBugs, report } = await load('src/html/bugs.js');
const { setEditorSite, setRunning } = await load('src/state.js');

const SITE = 'coupon-code';
const list = await bugsFor(SITE);
const $ = id => document.getElementById(id);
const groups = () => [...$('bugs').querySelectorAll('.bug-group')].map(g => [g.dataset.state, g.querySelector('.list-n').textContent]);

test('a mutation replaces text found exactly once, and nothing else', () => {
  assert.equal(patch('a=1;b=2;', { find: 'b=2', replace: 'b=3' }), 'a=1;b=3;');
  assert.equal(patch('a=1;', { find: 'b=2', replace: 'b=3' }), null);
  assert.equal(patch('b=2;b=2;', { find: 'b=2', replace: 'b=3' }), null);
});

test('a site\'s mutations are read once; a site with none, or no such site, has none', async () => {
  assert.equal(list.length, 8);
  assert.equal(await bugsFor(SITE), list);
  assert.deepEqual(await bugsFor('login'), []);
  assert.deepEqual(await bugsFor('no-such-site'), []);
});

test('before a hunt, every mutation is unchecked and nothing is scored', () => {
  const r = report(SITE);
  assert.deepEqual({ total: r.total, caught: r.caught, escaped: r.escaped, stale: r.stale, unchecked: r.unchecked, scored: r.scored, score: r.score },
    { total: 8, caught: 0, escaped: 0, stale: 0, unchecked: 8, scored: 0, score: 0 });
  assert.ok(r.items.every(i => i.state === 'unchecked' && !i.live));
  assert.equal(percent({ score: 2 / 3 }), 67);
});

test('a mutation that no longer matches the page is not put on it, and is not scored', async () => {
  setEditorSite(SITE);
  assert.equal(await inject(SITE, { ...list[0], find: 'nothing on this page' }), false);
  const r = report(SITE);
  assert.equal(r.stale, 1);
  assert.equal(r.items[0].state, 'stale');
  assert.equal(r.scored, 0);
  assert.equal(r.unchecked, 7);
});

test('the tab lists them by how they stand, the ones to look at first, each with its button', () => {
  setEditorSite(SITE);
  renderBugs();
  assert.deepEqual(groups(), [['stale', '1'], ['unchecked', '7']]);
  assert.equal($('bugScore').textContent, '8 mutations');
  assert.equal($('hunt').disabled, false);
  const btn = $('bugs').querySelector('.bug-btn');
  assert.equal(btn.textContent, 'Inject');
  assert.equal(btn.getAttribute('aria-label'), `Inject: ${list[0].title}`);
  // Nothing is on the page, so nothing says it is broken
  assert.equal($('bugbar').hidden, true);
  assert.equal($('htmlBar').hidden, true);
  // A run going on: no hunt
  setRunning(true);
  renderBugs();
  assert.equal($('hunt').disabled, true);
  setRunning(false);
  clearBugs(SITE);
  renderBugs();
  assert.deepEqual(groups(), [['unchecked', '8']]);
});

test('a site with none says it is reading them, then that it ships none', async () => {
  setEditorSite('signup');
  renderBugs();
  assert.equal($('bugs').textContent, 'Reading this example’s mutations…');
  assert.equal($('hunt').disabled, true);
  await new Promise(r => setTimeout(r, 20));
  assert.match($('bugs').textContent, /^This example ships no mutations yet\./);
  assert.equal($('bugScore').textContent, '');
  assert.equal($('hunt').disabled, true);
});

test('a hunt needs mutations, a test, and a file that parses, and says which is missing', async () => {
  const told = () => $('toast').textContent;
  setEditorSite('signup');
  await hunt();
  assert.equal(told(), 'This example has no mutations to try yet');
  setEditorSite(SITE);
  await spec('test: [');
  await hunt();
  assert.equal(told(), 'Fix the problems in the file first');
  // A file with no test, a blank one included, has nothing to fix: it needs a test
  for (const text of ['beforeEach:\n  - click: Apply\n', '']){
    await spec(text);
    await hunt();
    assert.equal(told(), 'Write a test first: a mutation needs a test to catch it', JSON.stringify(text));
  }
  // A file with a test and a mistake has something to fix
  await spec('test: t\nsteps:\n  - nope: x\n');
  await hunt();
  assert.equal(told(), 'Fix the problems in the file first');
  await spec('');
});
