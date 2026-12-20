// JS/TS test smells, read on tokens: the site modes' four, in Jasmine and
// Mocha files. That the Smells tab shows them is javascript.spec.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './env.mjs';

const { smellsOf, ROULETTE } = await load('src/code/js/smells.js');
const found = src => smellsOf(src).items.map(i => [i.smell, i.what, i.line, i.detail]);

test('a test with no check of its own is an Unknown Test, and a helper that checks counts', () => {
  const src = 'const check = v => {\n  expect(v).toBe(1);\n};\ndescribe("A", () => {\n  it("runs", () => {\n    f();\n  });\n  it("checks", () => {\n    check(f());\n  });\n});\n';
  assert.deepEqual(found(src), [['unknown-test', 'runs', 4, 'runs its code and checks nothing']]);
});

test('more than ROULETTE checks in one test is Assertion Roulette', () => {
  const body = n => Array.from({ length: n }, (_, i) => `  expect(f(${i})).to.equal(${i});`).join('\n');
  assert.deepEqual(found(`it("many", () => {\n${body(ROULETTE + 1)}\n});\n`), [['assertion-roulette', 'many', 0, '6 checks in one test']]);
  assert.deepEqual(found(`it("enough", () => {\n${body(ROULETTE)}\n});\n`), []);
});

test('every test of a describe opening the same way is Duplication of Setup, up to the first check', () => {
  const src = 'describe("Cart", () => {\n  it("a", () => {\n    const c = new Cart();\n    c.add(1);\n    expect(c.n).toBe(1);\n  });\n'
    + '  it("b", () => {\n    const c = new Cart();\n    c.add(1);\n    expect(c.total).toBe(1);\n  });\n});\n';
  assert.deepEqual(found(src), [
    ['duplication-of-setup', 'const c = new Cart();', 2, 'at the start of all 2 tests in Cart'],
    ['duplication-of-setup', 'c.add(1);', 3, 'at the start of all 2 tests in Cart']
  ]);
  assert.deepEqual(found('describe("A", () => {\n  it("a", () => {\n    expect(1).toBe(1);\n  });\n  it("b", () => {\n    expect(1).toBe(1);\n  });\n});\n'), [], 'the same check is the test, not setup');
  assert.deepEqual(found('describe("A", () => {\n  it("a", () => {\n    const c = 1;\n    expect(c).toBe(1);\n  });\n});\n'), [], 'one test shares with nobody');
});

test('a beforeEach value some test does without is a General Fixture', () => {
  const src = 'describe("A", () => {\n  let cart, user;\n  beforeEach(() => {\n    cart = new Cart();\n    user = "ana";\n  });\n'
    + '  it("adds", () => {\n    cart.add(1);\n    expect(cart.n).toBe(1);\n  });\n  it("greets", () => {\n    expect(greet(user)).toBe("hi ana");\n  });\n});\n';
  assert.deepEqual(found(src), [
    ['general-fixture', 'cart = new Cart();', 3, 'not used by 1 of 2 tests'],
    ['general-fixture', 'user = "ana";', 4, 'not used by 1 of 2 tests']
  ]);
});

test('a test that sets the value again first does without it too, unless it builds on it', () => {
  const head = 'describe("A", () => {\n  let n;\n  beforeEach(() => {\n    n = 1;\n  });\n';
  assert.deepEqual(found(head + '  it("a", () => {\n    n = 2;\n    expect(n).toBe(2);\n  });\n});\n'), [['general-fixture', 'n = 1;', 3, 'used by no test']]);
  assert.deepEqual(found(head + '  it("a", () => {\n    n = n + 1;\n    expect(n).toBe(2);\n  });\n});\n'), []);
});

test('General Fixture stays silent when the rest of the setup, or a helper, might use the value', () => {
  const built = 'describe("A", () => {\n  let a, b;\n  beforeEach(() => {\n    a = 1;\n    b = a + 1;\n  });\n  it("b", () => {\n    expect(b).toBe(2);\n  });\n});\n';
  assert.deepEqual(found(built), [], 'b is built from a, so a test of b needs a');
  const helper = 'function use() { return n; }\ndescribe("A", () => {\n  let n;\n  beforeEach(() => {\n    n = 1;\n  });\n  it("a", () => {\n    expect(use()).toBe(1);\n  });\n});\n';
  assert.deepEqual(found(helper), [], 'a test calling a function of the file is not counted');
  const after = 'describe("A", () => {\n  let n;\n  beforeEach(() => {\n    n = 1;\n  });\n  afterEach(() => {\n    n.close();\n  });\n  it("a", () => {\n    expect(1).toBe(1);\n  });\n});\n';
  assert.deepEqual(found(after), [], 'afterEach reads it');
});

test('tests written in a loop count, and nested describes inherit the beforeEach', () => {
  const src = 'describe("A", () => {\n  for (const n of [1, 2]) {\n    it(`n ${n}`, () => {\n      expect(n).toBeTruthy();\n    });\n  }\n});\n';
  assert.equal(smellsOf(src).tests, 1);
  const nested = 'describe("A", () => {\n  let n;\n  beforeEach(() => {\n    n = 1;\n  });\n  describe("B", () => {\n    it("a", () => {\n      expect(n).toBe(1);\n    });\n  });\n});\n';
  assert.deepEqual(found(nested), []);
});

test('a file that does not tokenize, or whose brackets do not close, reads as nothing', () => {
  assert.equal(smellsOf('describe("A", () => {\n  it("a", () => {\n'), null);
});

const fixture = (setup, tests, extra = '') => `describe("A", () => {\n  let n, m;\n  beforeEach(() => {\n${setup.map(s => `    ${s}\n`).join('')}  });\n${extra}`
  + tests.map((body, i) => `  it("t${i}", () => {\n${body.map(s => `    ${s}\n`).join('')}  });\n`).join('') + '});\n';

test('test, fit and xit are tests too, and a function () callback is read like an arrow', () => {
  for (const fn of ['test', 'fit', 'xit']) assert.deepEqual(found(`${fn}("a", () => {\n  f();\n});\n`).map(i => i[0]), ['unknown-test'], fn);
  assert.deepEqual(found('it("a", function () {\n  f();\n});\n').map(i => i[0]), ['unknown-test']);
  assert.deepEqual(found('it(`a b`, () => {\n  f();\n});\n').map(i => i[1]), ['a b'], 'a template title names it too');
});

test('a test with no callback is not read', () => {
  assert.deepEqual(smellsOf('it("pending");\n'), { tests: 0, items: [] });
});

test('fdescribe and xdescribe group their tests like describe; a title that is not a string is none', () => {
  const two = d => `${d}("Cart", () => {\n  it("a", () => {\n    f();\n    expect(1).toBe(1);\n  });\n  it("b", () => {\n    f();\n    expect(2).toBe(2);\n  });\n});\n`;
  for (const d of ['fdescribe', 'xdescribe']) assert.deepEqual(found(two(d)).map(i => i[3]), ['at the start of all 2 tests in Cart'], d);
  assert.deepEqual(found(two('describe').replace('"Cart"', 'name')).map(i => i[3]), ['at the start of all 2 tests']);
  assert.deepEqual(found(two('describe').replace(/^describe\("Cart", \(\) => \{\n|\}\);\n$/g, '')).map(i => i[3]), ['at the start of all 2 tests'], 'tests outside any describe');
});

test('expectAsync, assert and fail are checks; a method named expect, or a helper not called, is not', () => {
  for (const check of ['await expectAsync(p).toBeResolved();', 'assert(x);', 'assert.equal(x, 1);', 'fail("no");'])
    assert.deepEqual(found(`it("a", async () => {\n  ${check}\n});\n`), [], check);
  assert.deepEqual(found('it("a", () => {\n  x.expect(1);\n});\n').map(i => i[0]), ['unknown-test']);
  assert.deepEqual(found('const check = v => {\n  expect(v).toBe(1);\n};\nit("a", () => {\n  const c = check;\n});\n').map(i => i[0]), ['unknown-test']);
});

test('a helper may be a declaration, a function expression or an arrow, and may check through another helper', () => {
  const src = 'var c3 = (v) => {\n  c2(v);\n};\nlet c2 = function (v) {\n  c1(v);\n};\nfunction c1(v) {\n  expect(v).toBe(1);\n}\nit("a", () => {\n  c3(1);\n});\n';
  assert.deepEqual(found(src), []);
});

test('tests that open the same way and run out of statements end the shared opening there', () => {
  assert.deepEqual(found('it("a", () => {\n  f();\n});\nit("b", () => {\n  f();\n});\n').map(i => i[0]), ['unknown-test', 'unknown-test', 'duplication-of-setup']);
  assert.deepEqual(found('it("a", () => {\n  f();\n  g();\n});\nit("b", () => {\n  f();\n});\n').filter(i => i[0] === 'duplication-of-setup').length, 1);
});

test('a beforeEach counts only the tests under its describe, nested ones included', () => {
  const two = 'describe("A", () => {\n  let n;\n  beforeEach(() => {\n    n = 1;\n  });\n  it("a", () => {\n    expect(n).toBe(1);\n  });\n});\n'
    + 'describe("B", () => {\n  it("b", () => {\n    expect(1).toBe(1);\n  });\n});\n';
  assert.deepEqual(found(two), []);
  const nested = 'describe("A", () => {\n  let n;\n  beforeEach(() => {\n    n = 1;\n  });\n  describe("B", () => {\n    it("a", () => {\n      expect(1).toBe(1);\n    });\n  });\n});\n';
  assert.deepEqual(found(nested).map(i => [i[0], i[3]]), [['general-fixture', 'used by no test']]);
});

test('only a statement that sets a name can be the fixture, and only in beforeEach', () => {
  assert.deepEqual(found(fixture(['db.reset();'], [['expect(1).toBe(1);']])), []);
  assert.deepEqual(found(fixture(['n = 1;'], [['expect(n).toBe(1);']], '  afterEach(() => {\n    m = null;\n  });\n')), []);
});

test('any hook that reads the value keeps it from being a General Fixture', () => {
  for (const hook of ['afterEach', 'beforeAll', 'afterAll', 'before', 'after'])
    assert.deepEqual(found(fixture(['n = 1;'], [['expect(1).toBe(1);']], `  ${hook}(() => {\n    n.close();\n  });\n`)), [], hook);
});

test('a value the rest of beforeEach builds on is kept, and what it built is not', () => {
  assert.deepEqual(found(fixture(['n = 1;', 'm = n * 2;'], [['expect(m).toBe(2);'], ['expect(1).toBe(1);']])).map(i => [i[1], i[3]]),
    [['m = n * 2;', 'not used by 1 of 2 tests']]);
});

test('a name set twice in beforeEach is the fixture at its last setting', () => {
  assert.deepEqual(found(fixture(['n = 1;', 'n = 2;'], [['expect(1).toBe(1);']])).map(i => [i[1], i[3]]), [['n = 2;', 'used by no test']]);
});

test('a test calling a checking helper is still counted, and one only naming a function of the file is too', () => {
  const helper = 'const check = v => {\n  expect(v).toBe(1);\n};\n';
  assert.deepEqual(found(helper + fixture(['n = 1;'], [['check(1);']])).map(i => i[3]), ['used by no test']);
  const named = 'function make() {\n  return 1;\n}\n';
  assert.deepEqual(found(named + fixture(['n = 1;'], [['const f = make;', 'expect(f).toBeTruthy();']])).map(i => i[3]), ['used by no test']);
  assert.deepEqual(found(named + fixture(['n = 1;'], [['x.make();', 'expect(1).toBe(1);']])).map(i => i[3]), ['used by no test']);
});

test('a test that opens by setting the value just as beforeEach did still uses it', () => {
  assert.deepEqual(found(fixture(['n = 1;'], [['n = 1;', 'expect(n).toBe(1);']])), []);
});
