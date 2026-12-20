// Compare's Diff: which lines of two test files differ, and where
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './env.mjs';

const { common, diffLines, markHtml } = await load('src/code/diff.js');

test('lines both files have are not marked, whatever their indentation', () => {
  const [a, b] = diffLines('x = 1\nstack.pop()', 'x = 1\n    stack.pop()');
  assert.deepEqual([a, b], [[null, null], [null, null]]);
});

test('a check written another way marks only the tokens that differ', () => {
  const [[a], [b]] = diffLines('    assert len(stack) == 1', '        self.assertEqual(len(self.stack), 1)');
  const said = (line, ranges) => ranges.map(([s, e]) => line.slice(s, e));
  assert.deepEqual(said('    assert len(stack) == 1', a), ['assert', '==']);
  assert.deepEqual(said('        self.assertEqual(len(self.stack), 1)', b), ['self.assertEqual(', 'self.', ',', ')']);
});

test('a line with nothing like it on the other side is marked whole', () => {
  const [a, b] = diffLines('import pytest\nx = 1', 'x = 1\nif __name__ == "__main__":\n    unittest.main()');
  assert.deepEqual(a, [true, null]);
  assert.deepEqual(b, [null, true, true]);
});

test('comments and blank lines are never marked', () => {
  const [a, b] = diffLines('# a fixture\n\nx = 1', '// setUp runs first\n * more\nx = 1');
  assert.deepEqual([a, b], [[null, null, null], [null, null, null]]);
});

test('marks nest around the highlighter\'s own tags and count an entity as one character', () => {
  assert.equal(markHtml('<i class="k">assert</i> a &lt; b', [[0, 3], [9, 10]]), '<i class="k"><mark>ass</mark>ert</i> a <mark>&lt;</mark> b');
  assert.equal(markHtml('<i class="k">def</i> f', [[0, 5]]), '<i class="k"><mark>def</mark></i><mark> f</mark>');
});

test('common is a longest common subsequence, taking the earliest pairs on a tie', () => {
  assert.deepEqual(common([...'ABCBDAB'], [...'BDCABA']), [[1, 0], [4, 1], [5, 3], [6, 4]]);
  assert.deepEqual(common([...'xaby'], [...'abab']), [[1, 0], [2, 1]]);
});

test('=== and == are tokens of their own', () => {
  assert.deepEqual(diffLines('assert a === b', 'assert a == b'), [[[[9, 12]]], [[[9, 11]]]]);
});

test('lines are alike by their words, from half of them shared, never by punctuation alone', () => {
  assert.deepEqual(diffLines('assert a b', 'assert a c'), [[[[9, 10]]], [[[9, 10]]]], 'half the words shared');
  assert.deepEqual(diffLines('f(a, b)', 'g(c, d)'), [[true], [true]], 'the same brackets and commas, no word');
  assert.deepEqual(diffLines('{', '}'), [[true], [true]], 'no words at all');
  assert.deepEqual(diffLines('x = 1', 'y = 2'), [[true], [true]]);
});

test('the differing tokens are one range across the spaces between them', () => {
  assert.deepEqual(diffLines('assert x == 1', 'assert x is not None'), [[[[9, 13]]], [[[9, 20]]]]);
});

test('lines are matched with their spaces made one, but not taken out', () => {
  assert.deepEqual(diffLines('x  =  1', 'x = 1'), [[null], [null]]);
  assert.deepEqual(diffLines('a b', 'ab'), [[true], [true]]);
});

test('a line matched elsewhere is not paired with a changed one', () => {
  assert.deepEqual(diffLines('p q\nx = 1', 'x = 1\np r'), [[true, null], [null, true]]);
});

test('changed lines are paired in order, each with the next alike one', () => {
  assert.deepEqual(diffLines('check(a, 1)\ncheck(b, 2)', 'verify(a, 1)\nverify(b, 2)'), [[[[0, 5]], [[0, 5]]], [[[0, 6]], [[0, 6]]]]);
});
