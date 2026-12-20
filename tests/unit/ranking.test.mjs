// The Coverage tab's scores and ranking: what a file scores from what the
// worker measured, the lines and branches it lists, and the order All examples
// sorts the files in. The worker is a stand-in that only takes messages; its
// answers go through the module's own handler. Real runs, in a browser, are
// python.spec and javascript.spec.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { env, load } from './env.mjs';

await env();
const core = await load('src/code/core.js');
const { setCoverage } = await load('src/code/coverage.js');
const { rankEl, renderRanking } = await load('src/code/ranking.js');

core.setActive('python');
core.setCurrentView('coverage');
const allBox = rankEl.querySelector('[data-codecov="all"]');
const cell = (tr, c) => tr.querySelector(`.rank-${c}`);
const rows = () => [...rankEl.querySelectorAll('.rank-row')];
const notes = () => [...rankEl.querySelectorAll('.list-note')].map(n => n.textContent);
const groups = () => [...rankEl.querySelectorAll('.rank-missed .bug-group')].map(g => ({
  title: g.querySelector('.list-title').textContent,
  n: g.querySelector('.list-n').textContent,
  rows: [...g.querySelectorAll('.smell-line')].map(b => [b.querySelector('.smell-what').textContent, b.querySelector('.smell-m').textContent])
}));
// A run's coverage, in the shape coverage.js keeps it
const measured = (lines, hit, branches = null) => setCoverage({ file: 'counter.py', lines, hit: new Set(hit),
  branches: branches && new Map(branches.map(([l, of, taken]) => [l, [of, taken]])), flows: [] });

const CODE = ['def f(x):', '    if x:', '        return 1', '    y = 2', '', '    z = 3', '    w = 4', '', '    if y:', '        return w'].join('\n');
core.codeEd.value = CODE;

/* ---------- This example ---------- */

test('with nothing measured, the panel says why, and shows no table', () => {
  setCoverage(null);
  renderRanking();
  assert.deepEqual(notes(), ['Run the tests to see which lines of this example they run.']);
  assert.equal(rankEl.querySelector('.rank-table').hidden, true);
  setCoverage(null, 'counter.py could not be measured, so it ran as written.');
  renderRanking();
  assert.deepEqual(notes(), ['counter.py could not be measured, so it ran as written.']);
  core.setJob('run');
  renderRanking();
  assert.deepEqual(notes(), ['Running the tests…']);
  core.setJob(null);
});

test('a file scores the share of its lines and of its branches that ran, rounded down', () => {
  // 4 of 7 lines, 3 of 6 ways
  measured([0, 1, 3, 5, 6, 8, 9], [0, 1, 6, 8], [[1, 2, 1], [3, 2, 0], [8, 2, 2]]);
  const [tr] = rows();
  assert.equal(rows().length, 1);
  assert.equal(tr.querySelector('.rank-line').textContent, 'counter.py');
  assert.equal(cell(tr, 'lines').textContent, '57%');
  assert.equal(cell(tr, 'lines').dataset.band, 'bad');
  assert.equal(cell(tr, 'branches').textContent, '50%');
  assert.equal(cell(tr, 'branches').dataset.band, 'bad');
  assert.equal(rankEl.querySelector('.rank-table').hidden, false);
  // This example's heads are plain text, not sort buttons
  assert.equal(rankEl.querySelectorAll('.rank-sort').length, 0);
  assert.equal(rankEl.querySelector('th[data-col="lines"]').hasAttribute('aria-sort'), false);
});

test('lines that never ran are listed together while no line of code ran between them', () => {
  measured([0, 1, 3, 5, 6, 8, 9], [0, 1, 6, 8], [[1, 2, 1], [3, 2, 0], [8, 2, 2]]);
  const [uncovered, partial] = groups();
  // 3 and 5 have only a blank line (4) between them; 9 comes after 6 and 8, which ran
  assert.deepEqual(uncovered, { title: 'Uncovered', n: '2', rows: [['lines 4–6', 'y = 2'], ['line 10', 'return w']] });
  // A branch on a line that never ran is not one taken one way: line 4's is left out
  assert.deepEqual(partial, { title: 'Branch partially covered', n: '1', rows: [['line 2', '1 of 2 ways · if x:']] });
});

test('a listed line goes to that line of the code', () => {
  measured([0, 1, 3, 5, 6, 8, 9], [0, 1, 6, 8]);
  const go = [...rankEl.querySelectorAll('.rank-missed .smell-line')].at(-1);
  assert.equal(go.getAttribute('aria-label'), 'Go to line 10');
  go.click();
  const { selectionStart, selectionEnd, value } = core.codeEd.ta;
  assert.equal(value.slice(selectionStart, selectionEnd), 'return w');
});

test('every line run and every branch both ways scores 100%, and says so', () => {
  measured([0, 1, 2], [0, 1, 2], [[1, 2, 2]]);
  const [tr] = rows();
  assert.equal(cell(tr, 'lines').textContent, '100%');
  assert.equal(cell(tr, 'lines').dataset.band, 'ok');
  assert.equal(cell(tr, 'branches').textContent, '100%');
  assert.deepEqual(groups(), []);
  assert.deepEqual(notes(), ['Every line ran, and every branch went both ways.']);
});

test('a file with no branch has no branch score, and one with no line of code is all covered', () => {
  measured([0, 3], [0]);
  let [tr] = rows();
  assert.equal(cell(tr, 'lines').textContent, '50%');
  assert.equal(cell(tr, 'branches').textContent, '–');
  assert.equal(cell(tr, 'branches').title, 'No branches');
  assert.equal(cell(tr, 'branches').dataset.band, undefined);
  measured([0], [0], []);
  assert.equal(cell(rows()[0], 'branches').textContent, '–');
  measured([], []);
  [tr] = rows();
  assert.equal(cell(tr, 'lines').textContent, '100%');
});

test('an edit to the code makes the measure stale until the next run', () => {
  measured([0, 1], [0, 1]);
  core.codeEd.ta.value = CODE + '\n';
  core.codeEd.ta.dispatchEvent(new Event('input'));
  assert.equal(rows().length, 0);
  assert.deepEqual(notes(), ['The code changed after the last run. Run the tests to measure it again.']);
  core.codeEd.value = CODE;
  measured([0, 1], [0, 1]);
});

/* ---------- All examples ---------- */

// The worker: it keeps what it is sent, and is always ready
const posted = [];
Object.assign(core.session('python'), { worker: { postMessage: m => posted.push(m), terminate(){} }, ready: true });
// Every example's files, as edits kept in the session, so none is fetched
for (const id of core.idsInFramework()){
  const at = { id, lang: core.S().lang, framework: core.S().framework, create: false };
  core.S().edits.set(core.key(at, 'code'), 'x = 1\n');
  core.S().edits.set(core.key(at, 'tests'), 'def test_x():\n    pass\n');
}
const answer = data => core.handlerOf('measured')(data);
const until = async cond => { for (let i = 0; !cond() && i < 500; i++) await new Promise(r => setTimeout(r, 5)); assert.ok(cond()); };
const score = () => rankEl.querySelector('.rank-score').textContent;
const files = () => rows().map(tr => tr.querySelector('.rank-line').textContent);
const head = col => rankEl.querySelector(`th[data-col="${col}"]`);

// Five files, in the catalogue's order: lines and branches covered, in percent
// (null: no branch). c and e tie on both, so they keep that order.
const SHAPES = [['a', 50, 100], ['b', 100, null], ['c', 100, 50], ['d', 50, 50], ['e', 100, 50]];
const shape = (file, lines, branches) => ({ file, lines: [0, 1], hit: lines === 100 ? [0, 1] : [0],
  branches: branches == null ? null : [[0, 2, branches === 100 ? 2 : 1]] });

test('Measure all examples measures every example, one at a time, saying how far it got', async () => {
  const ids = core.idsInFramework();
  allBox.click();
  assert.equal(allBox.getAttribute('aria-pressed'), 'true');
  await until(() => posted.length === 1);
  assert.equal(core.job, 'cover');
  assert.equal(posted[0].measure, true);
  assert.equal(posted[0].example, ids[0]);
  assert.equal(score(), `Measuring 1 of ${ids.length} examples…`);
  // Answered, it asks for the next
  for (let i = 0; core.job === 'cover' && i < ids.length; i++){
    const m = posted[i];
    answer(i < SHAPES.length ? { example: m.example, ...shape(...SHAPES[i]) } : { example: m.example, file: `${m.example}.py`, lines: null });
    if (i === 1) assert.equal(score(), `Measuring 3 of ${ids.length} examples…`);
  }
  assert.equal(core.job, null);
  assert.equal(score(), '3 of 5 files fully covered');
});

test('All examples ranks by lines, then branches, the most covered first; a tie keeps the catalogue\'s order', () => {
  // A file with no branch counts as all of them when ranking by lines
  assert.deepEqual(files().slice(0, 5), ['b', 'c', 'e', 'a', 'd']);
  assert.equal(head('lines').getAttribute('aria-sort'), 'descending');
  assert.equal(head('branches').getAttribute('aria-sort'), 'none');
  assert.equal(head('lines').querySelector('.rank-sort').title, 'Least covered first');
  // The files not measured come last, saying so
  const rest = rows().slice(5);
  assert.ok(rest.length > 0);
  assert.ok(rest.every(tr => cell(tr, 'lines').textContent === 'not measured' && cell(tr, 'branches').textContent === '–'));
});

test('a head sorts by its column, and again the other way', () => {
  head('lines').querySelector('.rank-sort').click();
  assert.deepEqual(files().slice(0, 5), ['a', 'd', 'b', 'c', 'e']);
  assert.equal(head('lines').getAttribute('aria-sort'), 'ascending');
  assert.equal(head('lines').querySelector('.rank-sort').title, 'Most covered first');
  // By branches, a file with no branch goes last, whichever way
  head('branches').querySelector('.rank-sort').click();
  assert.deepEqual(files().slice(0, 5), ['a', 'c', 'e', 'd', 'b']);
  assert.equal(head('branches').getAttribute('aria-sort'), 'descending');
  assert.equal(head('lines').getAttribute('aria-sort'), 'none');
  head('branches').querySelector('.rank-sort').click();
  assert.deepEqual(files().slice(0, 5), ['c', 'e', 'd', 'a', 'b']);
  assert.equal(head('branches').getAttribute('aria-sort'), 'ascending');
  // Back to lines: the most covered first again
  head('lines').querySelector('.rank-sort').click();
  assert.deepEqual(files().slice(0, 5), ['b', 'c', 'e', 'a', 'd']);
});

test('pressed again, it goes back to this example, and back to the ranking still up to date', async () => {
  allBox.click();
  assert.equal(allBox.getAttribute('aria-pressed'), 'false');
  assert.equal(files().length, 1);
  const sent = posted.length;
  allBox.click();
  assert.ok(files().length > 1);
  // What it shows is still what the files are: nothing is measured again
  await new Promise(r => setTimeout(r, 100));
  assert.equal(core.job, null);
  assert.equal(posted.length, sent);
  assert.equal(score(), '3 of 5 files fully covered');
});

test('stopped part way, choosing All examples again measures every example again', async () => {
  const { endRanking } = await load('src/code/ranking.js');
  // A change to the files, so the ranking shown is stale and measured again
  core.codeEd.value = CODE + '\n';
  allBox.click(); allBox.click();
  await until(() => core.job === 'cover');
  const from = posted.length;
  answer({ example: posted[from - 1].example, ...shape(...SHAPES[0]) });
  endRanking('Stopped. Choose All examples again to measure every example.');
  assert.equal(core.job, null);
  assert.deepEqual(notes(), ['Stopped. Choose All examples again to measure every example.']);
  // Pressed while it runs, nothing starts over
  allBox.click(); allBox.click();
  await until(() => core.job === 'cover');
  const again = posted.length;
  allBox.click(); allBox.click();
  await new Promise(r => setTimeout(r, 100));
  assert.equal(posted.length, again);
  assert.equal(posted.at(-1).example, core.idsInFramework()[0]);
  while (core.job === 'cover') answer({ example: posted.at(-1).example, file: 'x.py', lines: null });
  assert.deepEqual(notes(), []);
  core.codeEd.value = CODE;
});
