// Compare keeps both sides level: the same test, paired by name, and where a line falls on the other side
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './env.mjs';

const { anchorsOf, mapLine, pairTests, testSpans } = await load('src/code/pair.js');

const PY = `import pytest


@pytest.fixture
def stack():
    return Stack()


@pytest.mark.slow
def test_has_soup(stack):
    assert stack


def test_doesnt_pop(stack):
    assert stack
`;
const JS = `describe("Menu", () => {
  it("has soup", () => {
    expect(1).toBe(1);
  });

  it("doesn't pop", () => expect(1).toBe(1));
});
`;

test('a Python test runs from its decorators to its body\'s end', () => {
  const spans = testSpans(PY, [{ name: 'test_has_soup', line: 9 }, { name: 'test_doesnt_pop', line: 13 }]);
  assert.deepEqual(spans, [{ name: 'test_has_soup', start: 8, end: 11 }, { name: 'test_doesnt_pop', start: 13, end: 15 }]);
});

test('a JS test keeps its closing bracket, and a one-line test is one line', () => {
  const spans = testSpans(JS, [{ name: 'has soup', line: 1 }, { name: "doesn't pop", line: 5 }]);
  assert.deepEqual(spans.map(s => [s.start, s.end]), [[1, 4], [5, 6]]);
});

test('tests named alike in either language are paired, in order', () => {
  const a = [{ name: 'test_has_soup' }, { name: 'test_extra' }, { name: 'test_doesnt_pop' }];
  const b = [{ name: 'has soup' }, { name: "doesn't pop" }];
  assert.deepEqual(pairTests(a, b), [[0, 0], [2, 1]]);
});

test('a line falls as far between the anchors on the other side', () => {
  const a = [{ start: 2, end: 6 }], b = [{ start: 4, end: 6 }];
  const anchors = anchorsOf(a, b, [[0, 0]], 10, 8);
  assert.deepEqual(anchors, [[0, 0], [2, 4], [6, 6], [10, 8]]);
  assert.equal(mapLine(anchors, 2), 4);       // the test's first line is level with its match
  assert.equal(mapLine(anchors, 4), 5);       // halfway through it, halfway through the match
  assert.equal(mapLine(anchors, 1), 2);
  assert.equal(mapLine(anchors, 12), 10);     // past the end, line for line
});

test('names are paired by their words, whatever the case, prefix or punctuation', () => {
  const pairs = (a, b) => pairTests(a.map(name => ({ name })), b.map(name => ({ name })));
  assert.deepEqual(pairs(['test_is_ok'], ['is ok?']), [[0, 0]]);
  assert.deepEqual(pairs(['testSoup'], ['soup']), [[0, 0]]);
  assert.deepEqual(pairs(['test_has__soup'], ['has soup']), [[0, 0]]);
  assert.deepEqual(pairs(['test_contest_wins'], ['contest wins']), [[0, 0]]);
  assert.deepEqual(pairs(['test_a_bc'], ['ab c']), []);
});

test('a decorator on the first line is the test\'s, and one at another indentation is not', () => {
  assert.deepEqual(testSpans('@slow\ndef test_a():\n    pass\n', [{ name: 'test_a', line: 1 }]), [{ name: 'test_a', start: 0, end: 3 }]);
  assert.deepEqual(testSpans('    @slow\ndef test_a():\n    pass\n', [{ name: 'test_a', line: 1 }]), [{ name: 'test_a', start: 1, end: 3 }]);
  const cls = 'class TestA:\n    @slow\n    def test_a(self):\n        pass\n';
  assert.deepEqual(testSpans(cls, [{ name: 'test_a', line: 2 }]), [{ name: 'test_a', start: 1, end: 4 }]);
});

test('a test ends at a line at its own indentation, and not at a line of spaces', () => {
  const py = 'def test_a():\n    assert 1\nx = f()\ndef test_b():\n    pass\n';
  assert.deepEqual(testSpans(py, [{ name: 'test_a', line: 0 }, { name: 'test_b', line: 3 }]).map(s => [s.start, s.end]), [[0, 2], [3, 5]]);
  const cls = 'class TestA:\n    def test_a(self):\n        assert 1\n  \n        assert 2\n';
  assert.deepEqual(testSpans(cls, [{ name: 'test_a', line: 1 }]).map(s => [s.start, s.end]), [[1, 5]]);
  const trailing = 'def test_a():\n    assert 1\n    \ndef test_b():\n    pass\n';
  assert.deepEqual(testSpans(trailing, [{ name: 'test_a', line: 0 }, { name: 'test_b', line: 3 }]).map(s => [s.start, s.end]), [[0, 2], [3, 5]]);
});

test('a test ends where the next one starts, even one written deeper', () => {
  const js = 'test("a", () => 1);\n  test("b", () => 2);\n';
  assert.deepEqual(testSpans(js, [{ name: 'a', line: 0 }, { name: 'b', line: 1 }]).map(s => [s.start, s.end]), [[0, 1], [1, 2]]);
});

test('a line before the first anchor, or on anchors that share a line, falls on the later one', () => {
  assert.equal(mapLine([[0, 0], [2, 4], [10, 8]], -1), -1);
  // One side's test ends where the next starts; the other's has a gap between
  assert.equal(mapLine([[0, 0], [2, 4], [2, 6], [10, 8]], 2), 6);
  // The last test ends at the last line on one side only
  assert.equal(mapLine([[0, 0], [2, 4], [10, 6], [10, 8]], 10), 8);
});
