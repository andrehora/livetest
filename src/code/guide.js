import { hlPython } from './python/python.js';
import { hlJs } from './js/javascript.js';
import { LOGOS } from './logos.js';

/* ---------- Framework basics: each unit framework's main APIs, and its docs ----------
   Data only; src/guide.js shows it. Every framework has the same sections in
   the same order, so a student can switch tabs and see the same idea written
   another way. Each section links the framework's own documentation.
   unittest has no logo of its own, so it shows Python's, its gradients
   renamed: a gradient found first in a closed menu draws nothing.      */

const PYTEST = 'https://docs.pytest.org/en/stable/';
const UNITTEST = 'https://docs.python.org/3/library/unittest.html';
const MOCK = 'https://docs.python.org/3/library/unittest.mock.html';
const MOCHA = 'https://mochajs.org/';
const CHAI = 'https://www.chaijs.com/api/bdd/';
const JASMINE = 'https://jasmine.github.io/';
const SINON = 'https://sinonjs.org/concepts/';

export const SECTIONS = ['Write a test', 'Check results', 'Expect an error', 'Set up and tear down', 'Parametrize', 'Skip a test', 'Mocking'];

export const GUIDE = {
  pytest: {
    label: 'pytest', logo: LOGOS.pytest, hl: hlPython, docs: PYTEST,
    sections: [
      { text: 'A test is a function named `test_*`, in a file named `test_*.py`. It checks with `assert`.',
        code: 'from calculator import add\n\ndef test_adds_two_numbers():\n    assert add(2, 3) == 5',
        links: [{ label: 'Get started', url: `${PYTEST}getting-started.html` }] },
      { text: 'Check with a plain `assert`: `==` compares values, `in` looks inside, `pytest.approx` allows for rounding.',
        code: 'assert total == 10\nassert "milk" in cart\nassert 0.1 + 0.2 == pytest.approx(0.3)',
        links: [{ label: 'Assertions', url: `${PYTEST}how-to/assert.html` }, { label: 'pytest.approx', url: `${PYTEST}reference/reference.html#pytest.approx` }] },
      { text: '`pytest.raises(Error)` passes only if the code in its `with` block raises that error.',
        code: 'def test_dividing_by_zero_fails():\n    with pytest.raises(ValueError):\n        divide(1, 0)',
        links: [{ label: 'pytest.raises', url: `${PYTEST}reference/reference.html#pytest.raises` }] },
      { text: 'A `@pytest.fixture` runs before each test that asks for it by name; code after its `yield` runs after the test.',
        code: '@pytest.fixture\ndef stack():\n    stack = Stack()\n    yield stack\n    stack.clear()\n\ndef test_starts_empty(stack):\n    assert stack.is_empty()',
        links: [{ label: 'Fixtures', url: `${PYTEST}how-to/fixtures.html` }] },
      { text: '`@pytest.mark.parametrize` runs one test once per case; each case passes or fails on its own.',
        code: 'CASES = [(2, 3, 5), (-1, 1, 0), (0, 0, 0)]\n\n@pytest.mark.parametrize("a, b, expected", CASES)\ndef test_adds(a, b, expected):\n    assert add(a, b) == expected',
        links: [{ label: 'Parametrize', url: `${PYTEST}how-to/parametrize.html` }] },
      { text: '`@pytest.mark.skip` skips a test; `skipif` skips it only when a condition holds.',
        code: '@pytest.mark.skip(reason="not written yet")\ndef test_exports_a_file():\n    ...\n\n@pytest.mark.skipif(sys.platform == "win32", reason="not on Windows")\ndef test_finds_paths():\n    ...',
        links: [{ label: 'Skipping', url: `${PYTEST}how-to/skipping.html` }] },
      { text: '`monkeypatch.setattr` replaces a function for one test, here with one that gives a fixed answer; the test checks the result.',
        code: 'def test_greets_in_the_morning(monkeypatch):\n    monkeypatch.setattr(clock, "hour", lambda: 9)\n    assert greeting() == "Good morning"',
        more: [{ text: 'A `Mock` records each call made to it; `assert_called_once_with` checks one. Pass it in where the code expects a collaborator.',
          code: 'from unittest.mock import Mock\n\ndef test_tells_the_phone():\n    phone = Mock()\n    Doorbell(phone).ring("Ana")\n    phone.notify.assert_called_once_with("Ana is at the door")' }],
        links: [{ label: 'monkeypatch', url: `${PYTEST}how-to/monkeypatch.html` }, { label: 'Mock', url: `${MOCK}#unittest.mock.Mock` }] }
    ]
  },
  unittest: {
    label: 'unittest', logo: LOGOS.python.replaceAll('python-original-', 'guide-python-'), hl: hlPython, docs: UNITTEST,
    sections: [
      { text: 'A test is a method named `test_*`, on a class that extends `unittest.TestCase`. It checks with `self.assert*`.',
        code: 'import unittest\nfrom calculator import add\n\nclass AddTest(unittest.TestCase):\n    def test_adds_two_numbers(self):\n        self.assertEqual(add(2, 3), 5)',
        links: [{ label: 'Basic example', url: `${UNITTEST}#basic-example` }] },
      { text: 'Check with a `self.assert*` method: `assertEqual` compares values, `assertIn` looks inside, `assertAlmostEqual` allows for rounding.',
        code: 'self.assertEqual(total, 10)\nself.assertIn("milk", cart)\nself.assertAlmostEqual(0.1 + 0.2, 0.3)',
        links: [{ label: 'Assert methods', url: `${UNITTEST}#assert-methods` }] },
      { text: '`self.assertRaises(Error)` passes only if the code in its `with` block raises that error.',
        code: 'def test_dividing_by_zero_fails(self):\n    with self.assertRaises(ValueError):\n        divide(1, 0)',
        links: [{ label: 'assertRaises', url: `${UNITTEST}#unittest.TestCase.assertRaises` }] },
      { text: '`setUp` runs before each test in its class; `tearDown` runs after the test.',
        code: 'class StackTest(unittest.TestCase):\n    def setUp(self):\n        self.stack = Stack()\n\n    def tearDown(self):\n        self.stack.clear()\n\n    def test_starts_empty(self):\n        self.assertTrue(self.stack.is_empty())',
        links: [{ label: 'setUp', url: `${UNITTEST}#unittest.TestCase.setUp` }, { label: 'tearDown', url: `${UNITTEST}#unittest.TestCase.tearDown` }] },
      { text: '`self.subTest` in a loop runs one test once per case; each case passes or fails on its own.',
        code: 'CASES = [(2, 3, 5), (-1, 1, 0), (0, 0, 0)]\n\ndef test_adds(self):\n    for a, b, expected in CASES:\n        with self.subTest(a=a, b=b):\n            self.assertEqual(add(a, b), expected)',
        links: [{ label: 'Subtests', url: `${UNITTEST}#distinguishing-test-iterations-using-subtests` }] },
      { text: '`@unittest.skip` skips a test; `skipIf` skips it only when a condition holds.',
        code: '@unittest.skip("not written yet")\ndef test_exports_a_file(self):\n    ...\n\n@unittest.skipIf(sys.platform == "win32", "not on Windows")\ndef test_finds_paths(self):\n    ...',
        links: [{ label: 'Skipping tests', url: `${UNITTEST}#skipping-tests-and-expected-failures` }] },
      { text: '`patch.object` replaces a function inside its `with` block, here with one that gives a fixed answer; the test checks the result.',
        code: 'from unittest.mock import patch\n\ndef test_greets_in_the_morning(self):\n    with patch.object(clock, "hour", return_value=9):\n        self.assertEqual(greeting(), "Good morning")',
        more: [{ text: 'A `Mock` records each call made to it; `assert_called_once_with` checks one. Pass it in where the code expects a collaborator.',
          code: 'from unittest.mock import Mock\n\ndef test_tells_the_phone(self):\n    phone = Mock()\n    Doorbell(phone).ring("Ana")\n    phone.notify.assert_called_once_with("Ana is at the door")' }],
        links: [{ label: 'patch.object', url: `${MOCK}#patch-object` }, { label: 'Mock', url: `${MOCK}#unittest.mock.Mock` }] }
    ]
  },
  jasmine: {
    label: 'Jasmine', logo: LOGOS.jasmine, hl: hlJs, docs: JASMINE,
    sections: [
      { text: 'A test is an `it(name, function)`, inside a `describe(name, function)` that groups tests. It checks with `expect`.',
        code: 'const { add } = require("./calculator");\n\ndescribe("add", () => {\n  it("adds two numbers", () => {\n    expect(add(2, 3)).toBe(5);\n  });\n});',
        links: [{ label: 'Your first suite', url: `${JASMINE}tutorials/your_first_suite` }] },
      { text: 'Check with `expect(actual)` and a matcher: `toBe` compares values, `toContain` looks inside, `toBeCloseTo` allows for rounding.',
        code: 'expect(total).toBe(10);\nexpect(cart).toContain("milk");\nexpect(0.1 + 0.2).toBeCloseTo(0.3);',
        links: [{ label: 'Matchers', url: `${JASMINE}api/edge/matchers.html` }] },
      { text: '`expect(fn).toThrowError()` passes only if calling `fn` throws. Pass the function, not its result.',
        code: 'it("dividing by zero fails", () => {\n  expect(() => divide(1, 0)).toThrowError();\n});',
        links: [{ label: 'toThrowError', url: `${JASMINE}api/edge/matchers.html#toThrowError` }] },
      { text: '`beforeEach` runs before each test in its `describe`; `afterEach` runs after the test.',
        code: 'describe("Stack", () => {\n  let stack;\n\n  beforeEach(() => {\n    stack = new Stack();\n  });\n\n  afterEach(() => {\n    stack.clear();\n  });\n\n  it("starts empty", () => {\n    expect(stack.isEmpty()).toBeTrue();\n  });\n});',
        links: [{ label: 'beforeEach', url: `${JASMINE}api/edge/global.html#beforeEach` }, { label: 'afterEach', url: `${JASMINE}api/edge/global.html#afterEach` }] },
      { text: 'A loop that calls `it` runs one test once per case; each case passes or fails on its own.',
        code: 'const CASES = [[2, 3, 5], [-1, 1, 0], [0, 0, 0]];\n\nfor (const [a, b, expected] of CASES) {\n  it(`adds ${a} and ${b}`, () => {\n    expect(add(a, b)).toBe(expected);\n  });\n}',
        links: [{ label: 'it', url: `${JASMINE}api/edge/global.html#it` }] },
      { text: '`xit` skips a test; `xdescribe` skips a group, and `fit` runs only that test.',
        code: 'xit("exports a file", () => {});\n\nxdescribe("paths", () => {});\n\nfit("finds paths", () => {});',
        links: [{ label: 'xit', url: `${JASMINE}api/edge/global.html#xit` }, { label: 'fit', url: `${JASMINE}api/edge/global.html#fit` }] },
      { text: '`spyOn` replaces a method for one test; `and.returnValue` gives it a fixed answer, and the test checks the result.',
        code: 'it("greets in the morning", () => {\n  spyOn(clock, "hour").and.returnValue(9);\n  expect(greeting()).toBe("Good morning");\n});',
        more: [{ text: '`jasmine.createSpyObj` makes an object whose methods record each call; `toHaveBeenCalledWith` checks one. Pass it in where the code expects a collaborator.',
          code: 'it("tells the phone", () => {\n  const phone = jasmine.createSpyObj("phone", ["notify"]);\n  new Doorbell(phone).ring("Ana");\n  expect(phone.notify).toHaveBeenCalledWith("Ana is at the door");\n});' }],
        links: [{ label: 'spyOn', url: `${JASMINE}api/edge/global.html#spyOn` }, { label: 'createSpyObj', url: `${JASMINE}api/edge/jasmine.html#.createSpyObj` }] }
    ]
  },
  mocha: {
    label: 'Mocha', logo: LOGOS.mocha, hl: hlJs, docs: MOCHA,
    sections: [
      { text: 'A test is an `it(name, function)`, inside a `describe(name, function)` that groups tests. It checks with Chai\'s `expect`.',
        code: 'const { expect } = require("chai");\nconst { add } = require("./calculator");\n\ndescribe("add", () => {\n  it("adds two numbers", () => {\n    expect(add(2, 3)).to.equal(5);\n  });\n});',
        links: [{ label: 'Getting started', url: `${MOCHA}getting-started/` }] },
      { text: 'Check with Chai\'s `expect(actual)` and a chain: `equal` compares values, `include` looks inside, `closeTo` allows for rounding.',
        code: 'expect(total).to.equal(10);\nexpect(cart).to.include("milk");\nexpect(0.1 + 0.2).to.be.closeTo(0.3, 0.001);',
        links: [{ label: 'Chai expect', url: CHAI }, { label: 'equal', url: `${CHAI}#method_equal` }, { label: 'include', url: `${CHAI}#method_include` }] },
      { text: '`expect(fn).to.throw()` passes only if calling `fn` throws. Pass the function, not its result.',
        code: 'it("dividing by zero fails", () => {\n  expect(() => divide(1, 0)).to.throw();\n});',
        links: [{ label: 'throw', url: `${CHAI}#method_throw` }] },
      { text: '`beforeEach` runs before each test in its `describe`; `afterEach` runs after the test.',
        code: 'describe("Stack", () => {\n  let stack;\n\n  beforeEach(() => {\n    stack = new Stack();\n  });\n\n  afterEach(() => {\n    stack.clear();\n  });\n\n  it("starts empty", () => {\n    expect(stack.isEmpty()).to.be.true;\n  });\n});',
        links: [{ label: 'Hooks', url: `${MOCHA}features/hooks/` }] },
      { text: 'A loop that calls `it` runs one test once per case; each case passes or fails on its own.',
        code: 'const CASES = [[2, 3, 5], [-1, 1, 0], [0, 0, 0]];\n\nfor (const [a, b, expected] of CASES) {\n  it(`adds ${a} and ${b}`, () => {\n    expect(add(a, b)).to.equal(expected);\n  });\n}',
        links: [{ label: 'Dynamic tests', url: `${MOCHA}declaring/dynamic-tests/` }] },
      { text: '`it.skip` skips a test; `describe.skip` skips a group, and `it.only` runs only that test.',
        code: 'it.skip("exports a file", () => {});\n\ndescribe.skip("paths", () => {});\n\nit.only("finds paths", () => {});',
        links: [{ label: 'Skipping', url: `${MOCHA}declaring/inclusive-tests/` }] },
      { text: 'Mocha replaces with Sinon: `sinon.stub` replaces a method with one that gives a fixed answer, and `sinon.restore` puts it back after each test; the test checks the result.',
        code: 'const sinon = require("sinon");\n\nafterEach(() => {\n  sinon.restore();\n});\n\nit("greets in the morning", () => {\n  sinon.stub(clock, "hour").returns(9);\n  expect(greeting()).to.equal("Good morning");\n});',
        more: [{ text: '`sinon.spy()` makes a function that records each call; `sinon.assert.calledWith` checks one. Pass it in where the code expects a collaborator.',
          code: 'it("tells the phone", () => {\n  const phone = { notify: sinon.spy() };\n  new Doorbell(phone).ring("Ana");\n  sinon.assert.calledWith(phone.notify, "Ana is at the door");\n});' }],
        links: [{ label: 'Stubs', url: `${SINON}stubs` }, { label: 'Spies', url: `${SINON}spies` }, { label: 'Assertions', url: `${SINON}assertions` }] }
    ]
  }
};
export const ORDER = ['pytest', 'unittest', 'jasmine', 'mocha'];
// Every framework's sections are named alike
for (const g of Object.values(GUIDE)) g.sections.forEach((s, i) => { s.title = SECTIONS[i]; });
