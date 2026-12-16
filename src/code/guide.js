import { hlPython } from './python/python.js';
import { hlJs } from './js/javascript.js';

/* ---------- Framework basics: each unit framework's main APIs, and its docs ----------
   Data only; src/guide.js shows it. Every framework has the same sections in
   the same order, so a student can switch tabs and see the same idea written
   another way. Each section links the framework's own documentation.      */

const PYTEST = 'https://docs.pytest.org/en/stable/';
const UNITTEST = 'https://docs.python.org/3/library/unittest.html';
const MOCHA = 'https://mochajs.org/';
const CHAI = 'https://www.chaijs.com/api/bdd/';
const JASMINE = 'https://jasmine.github.io/';

export const SECTIONS = ['Write a test', 'Check results', 'Expect an error', 'Set up and tear down', 'Many cases', 'Skip a test'];

export const GUIDE = {
  pytest: {
    label: 'pytest', hl: hlPython, docs: PYTEST,
    sections: [
      { text: 'A test is a function whose name starts with test_, in a file named test_*.py.',
        code: 'from calculator import add\n\ndef test_adds_two_numbers():\n    assert add(2, 3) == 5',
        links: [{ label: 'Get started', url: `${PYTEST}getting-started.html` }] },
      { text: 'A plain assert checks anything; pytest shows both sides when it fails.',
        code: 'assert total == 10\nassert name != ""\nassert "milk" in cart\nassert user is None\nassert 0.1 + 0.2 == pytest.approx(0.3)',
        links: [{ label: 'Assertions', url: `${PYTEST}how-to/assert.html` }, { label: 'pytest.approx', url: `${PYTEST}reference/reference.html#pytest.approx` }] },
      { text: 'pytest.raises passes only if the block raises that error.',
        code: 'import pytest\n\ndef test_dividing_by_zero_fails():\n    with pytest.raises(ValueError, match="zero"):\n        divide(1, 0)',
        links: [{ label: 'pytest.raises', url: `${PYTEST}reference/reference.html#pytest.raises` }] },
      { text: 'A fixture builds what a test needs; a test asks for it by name. Code after yield runs after the test.',
        code: '@pytest.fixture\ndef stack():\n    s = Stack()\n    yield s\n    s.clear()\n\ndef test_starts_empty(stack):\n    assert stack.is_empty()',
        links: [{ label: 'Fixtures', url: `${PYTEST}how-to/fixtures.html` }] },
      { text: 'parametrize runs one test once per row, each reported on its own.',
        code: '@pytest.mark.parametrize("a, b, expected", [\n    (2, 3, 5),\n    (-1, 1, 0),\n    (0, 0, 0),\n])\ndef test_add(a, b, expected):\n    assert add(a, b) == expected',
        links: [{ label: 'Parametrize', url: `${PYTEST}how-to/parametrize.html` }] },
      { text: 'skip never runs a test; skipif skips it when a condition holds.',
        code: '@pytest.mark.skip(reason="not written yet")\ndef test_export():\n    ...\n\n@pytest.mark.skipif(sys.platform == "win32", reason="no Windows")\ndef test_paths():\n    ...',
        links: [{ label: 'Skipping', url: `${PYTEST}how-to/skipping.html` }] }
    ]
  },
  unittest: {
    label: 'unittest', hl: hlPython, docs: UNITTEST,
    sections: [
      { text: 'Tests are methods named test_* on a class that extends unittest.TestCase.',
        code: 'import unittest\nfrom calculator import add\n\nclass AddTest(unittest.TestCase):\n    def test_adds_two_numbers(self):\n        self.assertEqual(add(2, 3), 5)',
        links: [{ label: 'Basic example', url: `${UNITTEST}#basic-example` }] },
      { text: 'Each check is a method on self, named for what it checks.',
        code: 'self.assertEqual(total, 10)\nself.assertNotEqual(name, "")\nself.assertTrue(ok)\nself.assertIn("milk", cart)\nself.assertIsNone(user)\nself.assertAlmostEqual(0.1 + 0.2, 0.3)',
        links: [{ label: 'Assert methods', url: `${UNITTEST}#assert-methods` }] },
      { text: 'assertRaises, used as a with block, passes only if the block raises that error.',
        code: 'def test_dividing_by_zero_fails(self):\n    with self.assertRaises(ValueError):\n        divide(1, 0)',
        links: [{ label: 'assertRaises', url: `${UNITTEST}#unittest.TestCase.assertRaises` }] },
      { text: 'setUp runs before each test and tearDown after it.',
        code: 'class StackTest(unittest.TestCase):\n    def setUp(self):\n        self.stack = Stack()\n\n    def tearDown(self):\n        self.stack.clear()\n\n    def test_starts_empty(self):\n        self.assertTrue(self.stack.is_empty())',
        links: [{ label: 'setUp', url: `${UNITTEST}#unittest.TestCase.setUp` }, { label: 'tearDown', url: `${UNITTEST}#unittest.TestCase.tearDown` }] },
      { text: 'subTest reports each case of a loop on its own, and keeps going after one fails.',
        code: 'def test_add(self):\n    for a, b, expected in [(2, 3, 5), (-1, 1, 0), (0, 0, 0)]:\n        with self.subTest(a=a, b=b):\n            self.assertEqual(add(a, b), expected)',
        links: [{ label: 'Subtests', url: `${UNITTEST}#distinguishing-test-iterations-using-subtests` }] },
      { text: 'skip never runs a test; skipIf skips it when a condition holds.',
        code: '@unittest.skip("not written yet")\ndef test_export(self):\n    ...\n\n@unittest.skipIf(sys.platform == "win32", "no Windows")\ndef test_paths(self):\n    ...',
        links: [{ label: 'Skipping tests', url: `${UNITTEST}#skipping-tests-and-expected-failures` }] }
    ]
  },
  jasmine: {
    label: 'Jasmine', hl: hlJs, docs: JASMINE,
    sections: [
      { text: 'describe groups tests; it is one test. Both take a name and a function.',
        code: 'const { add } = require("./calculator");\n\ndescribe("add", () => {\n  it("adds two numbers", () => {\n    expect(add(2, 3)).toBe(5);\n  });\n});',
        links: [{ label: 'Your first suite', url: `${JASMINE}tutorials/your_first_suite` }] },
      { text: 'expect(actual) then a matcher. toBe compares with ===, toEqual compares contents. .not flips any matcher.',
        code: 'expect(total).toBe(10);\nexpect(point).toEqual({ x: 1, y: 2 });\nexpect(cart).toContain("milk");\nexpect(ok).toBeTrue();\nexpect(user).toBeNull();\nexpect(name).not.toBe("");\nexpect(0.1 + 0.2).toBeCloseTo(0.3);',
        links: [{ label: 'Matchers', url: `${JASMINE}api/edge/matchers.html` }] },
      { text: 'Pass a function, not its result, so Jasmine can call it and catch the error.',
        code: 'it("fails to divide by zero", () => {\n  expect(() => divide(1, 0)).toThrowError(/zero/);\n});',
        links: [{ label: 'toThrowError', url: `${JASMINE}api/edge/matchers.html#toThrowError` }] },
      { text: 'beforeEach runs before each test in its describe, afterEach after it.',
        code: 'describe("Stack", () => {\n  let stack;\n  beforeEach(() => { stack = new Stack(); });\n  afterEach(() => { stack.clear(); });\n\n  it("starts empty", () => {\n    expect(stack.isEmpty()).toBeTrue();\n  });\n});',
        links: [{ label: 'beforeEach', url: `${JASMINE}api/edge/global.html#beforeEach` }, { label: 'afterEach', url: `${JASMINE}api/edge/global.html#afterEach` }] },
      { text: 'A loop that calls it once per case gives each case its own test.',
        code: 'const cases = [[2, 3, 5], [-1, 1, 0], [0, 0, 0]];\n\nfor (const [a, b, expected] of cases) {\n  it(`adds ${a} and ${b}`, () => {\n    expect(add(a, b)).toBe(expected);\n  });\n}',
        links: [{ label: 'it', url: `${JASMINE}api/edge/global.html#it` }] },
      { text: 'An x before it or describe skips it; an f focuses it, running it alone.',
        code: 'xit("exports a file", () => {});\nxdescribe("export", () => {});\nfit("only this one runs", () => {});',
        links: [{ label: 'xit', url: `${JASMINE}api/edge/global.html#xit` }, { label: 'fit', url: `${JASMINE}api/edge/global.html#fit` }] }
    ]
  },
  mocha: {
    label: 'Mocha', hl: hlJs, docs: MOCHA,
    sections: [
      { text: 'Mocha runs the tests; Chai checks the results. describe groups tests; it is one test.',
        code: 'const { expect } = require("chai");\nconst { add } = require("./calculator");\n\ndescribe("add", () => {\n  it("adds two numbers", () => {\n    expect(add(2, 3)).to.equal(5);\n  });\n});',
        links: [{ label: 'Getting started', url: `${MOCHA}getting-started/` }] },
      { text: 'Chai\'s expect reads as a sentence. equal compares with ===, deep.equal compares contents. .not flips any check.',
        code: 'expect(total).to.equal(10);\nexpect(point).to.deep.equal({ x: 1, y: 2 });\nexpect(cart).to.include("milk");\nexpect(ok).to.be.true;\nexpect(user).to.be.null;\nexpect(name).to.not.equal("");\nexpect(0.1 + 0.2).to.be.closeTo(0.3, 1e-9);',
        links: [{ label: 'Chai expect', url: CHAI }, { label: 'equal', url: `${CHAI}#method_equal` }, { label: 'include', url: `${CHAI}#method_include` }] },
      { text: 'Pass a function, not its result, so Chai can call it and catch the error.',
        code: 'it("fails to divide by zero", () => {\n  expect(() => divide(1, 0)).to.throw(/zero/);\n});',
        links: [{ label: 'throw', url: `${CHAI}#method_throw` }] },
      { text: 'beforeEach runs before each test in its describe, afterEach after it.',
        code: 'describe("Stack", () => {\n  let stack;\n  beforeEach(() => { stack = new Stack(); });\n  afterEach(() => { stack.clear(); });\n\n  it("starts empty", () => {\n    expect(stack.isEmpty()).to.be.true;\n  });\n});',
        links: [{ label: 'Hooks', url: `${MOCHA}features/hooks/` }] },
      { text: 'A loop that calls it once per case gives each case its own test.',
        code: 'const cases = [[2, 3, 5], [-1, 1, 0], [0, 0, 0]];\n\nfor (const [a, b, expected] of cases) {\n  it(`adds ${a} and ${b}`, () => {\n    expect(add(a, b)).to.equal(expected);\n  });\n}',
        links: [{ label: 'Dynamic tests', url: `${MOCHA}declaring/dynamic-tests/` }] },
      { text: '.skip skips a test or a describe; .only runs it alone.',
        code: 'it.skip("exports a file", () => {});\ndescribe.skip("export", () => {});\nit.only("only this one runs", () => {});',
        links: [{ label: 'Skipping', url: `${MOCHA}declaring/inclusive-tests/` }] }
    ]
  }
};
export const ORDER = ['pytest', 'unittest', 'jasmine', 'mocha'];
// Every framework's sections are named alike
for (const g of Object.values(GUIDE)) g.sections.forEach((s, i) => { s.title = SECTIONS[i]; });
