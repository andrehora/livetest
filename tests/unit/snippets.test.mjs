// The code modes' autocomplete: which snippets fit at a caret, and what one
// writes. That the list opens and a snippet lands in the editor is codecomplete
// in python.spec and javascript.spec.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ROOT, load } from './env.mjs';

const { match, expand, quiet, wordAt } = await load('src/code/snippets.js');
const PY = await load('src/code/python/python.js'), JS = await load('src/code/js/javascript.js');
const py = PY.snippetsFor, js = JS.snippetsFor;
const labels = (snips, text, opts) => match(snips, text, text.length, opts)?.items.map(s => s.label) ?? [];

/* ---------- Finding ---------- */

test('the word at the caret runs back over letters, dots and @', () => {
  assert.equal(wordAt('    self.assertEq', 17), 'self.assertEq');
  assert.equal(wordAt('expect(x).to.eq', 15), '.to.eq');
  assert.equal(wordAt('@pytest.ma', 10), '@pytest.ma');
});

test('a test is offered at the start of a line, and not in the middle of one', () => {
  assert.deepEqual(labels(py('pytest'), 'def x():\n    te').slice(0, 1), ['test']);
  assert.deepEqual(labels(py('pytest'), 'x = te'), [], 'not after other code');
  assert.deepEqual(labels(js('jasmine'), '  it'), [], 'two letters open it, but "it" is already typed in full');
  assert.ok(labels(js('jasmine'), '  des').includes('describe'));
  assert.deepEqual(labels(js('jasmine'), '  te'), ['it'], '"test" finds it, as it does in Python');
  assert.deepEqual(labels(js('mocha'), '  test'), ['it'], 'typed in full too');
});

test('half an assert finds it, with or without what goes before it', () => {
  assert.equal(labels(py('unittest'), '        self.assertEq')[0], 'self.assertEqual');
  assert.equal(labels(py('unittest'), '        assertEq')[0], 'self.assertEqual');
  assert.equal(labels(py('pytest'), '    with pytest.rai')[0], 'pytest.raises');
});

test('after expect(…) only matchers are offered, and the framework\'s own', () => {
  const jasmine = labels(js('jasmine'), 'expect(x).');
  assert.ok(jasmine.length > 5 && jasmine.every(l => l.startsWith('.')));
  assert.ok(jasmine.includes('.toBe') && !jasmine.includes('.to.equal'));
  assert.deepEqual(labels(js('mocha'), 'expect(x).to.eq').slice(0, 2), ['.to.equal', '.to.deep.equal']);
  assert.deepEqual(labels(js('jasmine'), 'expect(x).toBe').slice(0, 2), ['.toBe', '.toBeTrue']);
});

test('nothing is offered inside a string or a comment, or before two letters', () => {
  assert.deepEqual(labels(js('jasmine'), 'it("des'), []);
  assert.deepEqual(labels(py('pytest'), '# te', { comment: '#' }), []);
  assert.deepEqual(labels(js('jasmine'), '// des', { comment: '//' }), []);
  assert.deepEqual(labels(py('pytest'), '    t'), []);
  assert.ok(labels(py('pytest'), '    ', { forced: true }).includes('test'), 'Ctrl+Space offers all that fit');
  assert.equal(quiet('x = "a # b', '#'), true);
  assert.equal(quiet('x = "a" ', '#'), false);
});

test('each framework and language offers its own', () => {
  assert.ok(labels(py('unittest'), 'se').includes('setUp'));
  assert.ok(!labels(py('pytest'), 'se').includes('setUp'));
  assert.ok(labels(py('pytest'), '@py').includes('@pytest.fixture'));
  const body = (snips, label) => snips.find(s => s.label === label).body;
  assert.equal(body(js('mocha', 'js', 'cart'), 'chai'), 'const { expect } = require("chai");\n$0');
  assert.equal(body(js('mocha', 'ts', 'cart'), 'chai'), 'import { expect } from "chai";\n$0');
  // Mocha stubs with Sinon; Jasmine has spyOn of its own
  assert.equal(body(js('mocha', 'js', 'cart'), 'sinon'), 'const sinon = require("sinon");\n$0');
  assert.equal(body(js('mocha', 'ts', 'cart'), 'sinon'), 'import * as sinon from "sinon";\n$0');
  assert.ok(labels(js('mocha', 'js', 'cart'), 'sinon.').includes('sinon.stub'));
  assert.ok(!labels(js('jasmine', 'js', 'cart'), 'sin').includes('sinon'));
  assert.equal(body(js('jasmine', 'ts', 'cart'), 'import'), 'import { ${1:name} } from "./cart";\n$0', 'the example\'s own module');
  assert.equal(body(py('pytest', null, 'bank-account'), 'from bank_account import'), 'from bank_account import ${1:name}\n$0');
});

/* ---------- Writing ---------- */

test('a snippet is indented to its line, with its first placeholder selected', () => {
  const { text, select, next } = expand('def test_${1:name}(self):\n    $0', '    ');
  assert.equal(text, 'def test_name(self):\n        ');
  assert.deepEqual(select, [9, 13]);
  assert.equal(text.slice(...select), 'name');
  assert.equal(next, text.length, 'and Tab takes the caret on to the body');
});

test('with no placeholder the caret goes to $0, or the end', () => {
  assert.deepEqual(expand('beforeEach(() => {\n  $0\n});', ''), { text: 'beforeEach(() => {\n  \n});', select: [21, 21], next: null });
  assert.deepEqual(expand('.toBeTrue()', ''), { text: '.toBeTrue()', select: [11, 11], next: null });
});

/* ---------- Scaffolds: the Tests panel's "+" menu ---------- */

// The new text, with the selection in brackets
const marked = ({ text, select: [a, b] }) => `${text.slice(0, a)}[${text.slice(a, b)}]${text.slice(b)}`;
const PT = 'from counter import Counter\n\n\ndef test_starts():\n    assert Counter().n == 0\n';
const UT = 'import unittest\nfrom counter import Counter\n\n\nclass CounterTest(unittest.TestCase):\n    def test_starts(self):\n        self.assertEqual(Counter().n, 0)\n';
const JT = 'describe("Counter", () => {\n  it("starts at 0", () => {\n    expect(new Counter().n).toBe(0);\n  });\n});\n';
const pytest = { fw: 'pytest' }, unittest = { fw: 'unittest' }, jasmine = { fw: 'jasmine' }, mocha = { fw: 'mocha' };

test('pytest: a test goes at the end; fixtures are autouse, each test\'s and the module\'s', () => {
  const t = PY.scaffoldOf('test', PT, pytest);
  assert.equal(marked(t), PT + '\n\ndef test_[name]():\n    \n');
  assert.equal(t.next, t.text.length - 1, 'Tab takes the caret to the body');
  const before = PY.scaffoldOf('before', PT, pytest);
  assert.equal(marked(before), 'import pytest\nfrom counter import Counter\n\n\n@pytest.fixture(autouse=True)\ndef before_and_after_each():\n    [pass]\n    yield\n\n\ndef test_starts():\n    assert Counter().n == 0\n');
  const both = PY.scaffoldOf('after', before.text, pytest);
  assert.match(marked(both), /def before_and_after_each\(\):\n {4}pass\n {4}yield\n {4}\[pass\]\n\n\ndef test_starts/, 'after the yield the fixture has');
  assert.equal(both.text.match(/@pytest\.fixture/g).length, 1, 'one fixture, not two');
  const all = PY.scaffoldOf('after-all', both.text, pytest);
  assert.match(marked(all), /\n\n\n@pytest\.fixture\(scope="module", autouse=True\)\ndef before_and_after_all\(\):\n {4}yield\n {4}\[pass\]\n\n\n@pytest\.fixture\(autouse=True\)\ndef before_and_after_each/, 'the module\'s goes first');
  assert.match(PY.scaffoldOf('before-all', all.text, pytest).text, /def before_and_after_all\(\):\n {4}pass\n {4}yield\n {4}pass\n/, 'and is written once');
  assert.equal(PY.scaffoldOf('before', '', pytest).text, 'import pytest\n\n\n@pytest.fixture(autouse=True)\ndef before_and_after_each():\n    pass\n    yield\n');
});

test('unittest: a test ends the last class, the hooks open the first, in the order they run', () => {
  assert.equal(marked(PY.scaffoldOf('test', UT, unittest)), UT.replace(/\n$/, '\n\n    def test_[name](self):\n        \n'));
  const setUp = PY.scaffoldOf('before', UT, unittest);
  assert.match(marked(setUp), /TestCase\):\n {4}def setUp\(self\):\n {8}\[pass\]\n\n {4}def test_starts/);
  const tearDown = PY.scaffoldOf('after', setUp.text, unittest);
  assert.match(marked(tearDown), /def setUp\(self\):\n {8}pass\n\n {4}def tearDown\(self\):\n {8}\[pass\]\n\n {4}def test_starts/, 'tearDown after setUp');
  const again = PY.scaffoldOf('before', tearDown.text, unittest);
  assert.equal(again.text, tearDown.text, 'a setUp already there is not written twice');
  assert.equal(marked(again).split('\n')[6], '        pass[]', 'the caret goes to the end of its body');
  const cls = PY.scaffoldOf('after-all', tearDown.text, unittest);
  assert.match(marked(cls), /TestCase\):\n {4}@classmethod\n {4}def tearDownClass\(cls\):\n {8}\[pass\]\n\n {4}def setUp/, 'the class\'s hooks before the test\'s');
  assert.match(PY.scaffoldOf('before-all', cls.text, unittest).text, /TestCase\):\n {4}@classmethod\n {4}def setUpClass\(cls\):\n {8}pass\n\n {4}@classmethod\n {4}def tearDownClass/);
  assert.match(PY.scaffoldOf('test', '', unittest).text, /^import unittest\n\n\nclass ThingTest\(unittest\.TestCase\):\n {4}def test_name\(self\):/);
});

test('Jasmine and Mocha: a test ends the last describe, the hooks open the first, in the order they run', () => {
  assert.equal(marked(JS.scaffoldOf('test', JT, jasmine)), JT.replace('  });\n});', '  });\n\n  it("[does something]", () => {\n    \n  });\n});'));
  const before = JS.scaffoldOf('before', JT, jasmine);
  assert.match(marked(before), /^describe\("Counter", \(\) => \{\n {2}beforeEach\(\(\) => \{\n {4}\[\]\n {2}\}\);\n\n {2}it\(/);
  const both = JS.scaffoldOf('after', before.text, jasmine);
  assert.match(both.text, /beforeEach\(\(\) => \{\n {4}\n {2}\}\);\n\n {2}afterEach\(\(\) => \{\n {4}\n {2}\}\);\n\n {2}it\(/, 'afterEach after beforeEach');
  const again = JS.scaffoldOf('before', both.text, jasmine);
  assert.equal(again.text, both.text, 'a beforeEach already there is not written twice');
  assert.equal(marked(again).split('\n')[2], '    []', 'the caret goes inside it');
  assert.match(JS.scaffoldOf('after-all', both.text, jasmine).text, /^describe\("Counter", \(\) => \{\n {2}afterAll\(\(\) => \{\n {4}\n {2}\}\);\n\n {2}beforeEach/);
  assert.match(JS.scaffoldOf('before-all', both.text, mocha).text, /^describe\("Counter", \(\) => \{\n {2}before\(\(\) => \{/, 'Mocha\'s is before');
  assert.equal(marked(JS.scaffoldOf('test', '', jasmine)), 'it("[does something]", () => {\n  \n});\n', 'no describe: at the end');
});

test('a check, an error expected or a mock goes into the test the caret is in, after its line, or else the nearest', () => {
  const at = PT.indexOf('    assert');
  assert.equal(marked(PY.scaffoldOf('check-equal', PT, { ...pytest, at })), PT.replace('== 0\n', '== 0\n    assert [actual] == expected\n'));
  assert.match(marked(PY.scaffoldOf('error', PT, { ...pytest, at: 0 })), /^import pytest\n[\s\S]*== 0\n {4}with pytest\.raises\(\[ValueError\]\):\n {8}\n$/, 'outside a test: the last, with pytest imported');
  assert.match(PY.scaffoldOf('check-close', PT, pytest).text, /^import pytest\n[\s\S]*\n {4}assert actual == pytest\.approx\(expected\)\n$/);
  assert.match(PY.scaffoldOf('check-in', UT, unittest).text, /\n {8}self\.assertIn\(item, items\)\n$/);
  assert.match(PY.scaffoldOf('check-true', UT, unittest).text, /\n {8}self\.assertTrue\(value\)\n$/);
  assert.match(marked(JS.scaffoldOf('check-equal', JT, { ...jasmine, at: JT.indexOf('    expect') })), /toBe\(0\);\n {4}expect\(\[actual\]\)\.toBe\(expected\);\n {2}\}\);/);
  assert.match(JS.scaffoldOf('check-close', JT, mocha).text, /\n {4}expect\(actual\)\.to\.be\.closeTo\(expected, 0\.001\);\n {2}\}\);/);
  assert.match(JS.scaffoldOf('error', JT, mocha).text, /\n {4}expect\(\(\) => call\(\)\)\.to\.throw\(Error\);\n {2}\}\);/);
});

test('a check goes on the caret\'s line when it is blank, and outside a test into the nearest', () => {
  const two = 'from counter import Counter\n\n\ndef test_a():\n    c = Counter()\n\n    assert c.n == 0\n\n\ndef test_b():\n    assert True\n';
  // A blank line in a test
  assert.equal(marked(PY.scaffoldOf('check-true', two, { ...pytest, at: two.indexOf('\n\n    assert') + 1 })),
    two.replace('Counter()\n\n', 'Counter()\n    assert [value]\n'));
  // Under a test, still indented as its body
  const typing = two.replace('== 0\n', '== 0\n    \n'), at = typing.indexOf('== 0\n') + 9;
  assert.equal(marked(PY.scaffoldOf('check-true', typing, { ...pytest, at })), typing.replace('== 0\n    \n', '== 0\n    assert [value]\n'));
  // Between the tests, unindented: the end of the nearer
  assert.match(PY.scaffoldOf('check-true', two, { ...pytest, at: two.indexOf('== 0\n') + 5 }).text, /== 0\n {4}assert value\n\n\ndef test_b/);
  assert.match(PY.scaffoldOf('check-true', two, { ...pytest, at: two.indexOf('\ndef test_b') }).text, /def test_b\(\):\n {4}assert True\n {4}assert value\n$/);
  // Above every test: the first
  assert.match(PY.scaffoldOf('check-true', two, { ...pytest, at: 0 }).text, /== 0\n {4}assert value\n\n\ndef test_b/);
  const js = 'describe("C", () => {\n  it("a", () => {\n    const c = 1;\n\n    expect(c).toBe(1);\n  });\n\n  it("b", () => {\n    expect(1).toBe(1);\n  });\n});\n';
  assert.equal(marked(JS.scaffoldOf('check-true', js, { ...jasmine, at: js.indexOf('\n\n    expect') + 1 })),
    js.replace('= 1;\n\n', '= 1;\n    expect([value]).toBeTrue();\n'));
  assert.match(JS.scaffoldOf('check-true', js, { ...jasmine, at: 0 }).text, /toBe\(1\);\n {4}expect\(value\)\.toBeTrue\(\);\n {2}\}\);\n\n {2}it\("b"/);
});

test('Replace asks for what the framework needs: monkeypatch, patch, Sinon put back after each test', () => {
  assert.match(marked(PY.scaffoldOf('replace', PT, pytest)), /def test_starts\(monkeypatch\):\n {4}assert Counter\(\)\.n == 0\n {4}monkeypatch\.setattr\(\[module\], "name", value\)\n$/);
  assert.match(PY.scaffoldOf('replace', 'def test_a(tmp_path):\n    pass\n', pytest).text, /^def test_a\(tmp_path, monkeypatch\):/);
  assert.match(PY.scaffoldOf('replace', UT, unittest).text, /^from unittest\.mock import patch\n[\s\S]*\n {8}with patch\.object\(module, "name", return_value=value\):\n {12}\n$/);
  assert.match(JS.scaffoldOf('replace', JT, jasmine).text, /\n {4}spyOn\(object, "method"\)\.and\.returnValue\(value\);\n {2}\}\);/);
  const stub = JS.scaffoldOf('replace', JT, mocha);
  assert.match(marked(stub), /^const sinon = require\("sinon"\);\ndescribe\("Counter", \(\) => \{\n {2}afterEach\(\(\) => \{\n {4}sinon\.restore\(\);\n {2}\}\);\n\n {2}it\("starts at 0"[\s\S]*\n {4}sinon\.stub\(\[object\], "method"\)\.returns\(value\);\n {2}\}\);/);
  assert.equal(JS.scaffoldOf('replace', stub.text, mocha).text.match(/sinon\.restore/g).length, 1, 'once');
});

test('Mock makes a stand-in that returns a value, and Called with checks how it was called', () => {
  assert.match(marked(PY.scaffoldOf('mock', PT, pytest)), /^from unittest\.mock import Mock\nfrom counter[\s\S]*== 0\n {4}mock = Mock\(return_value=\[value\]\)\n$/);
  // One line imports from unittest.mock
  const both = PY.scaffoldOf('mock', PY.scaffoldOf('replace', UT, unittest).text, unittest).text;
  assert.match(both, /^from unittest\.mock import Mock, patch\n/);
  assert.equal(both.match(/unittest\.mock/g).length, 1);
  assert.match(marked(PY.scaffoldOf('called', PT, pytest)), /== 0\n {4}\[mock\]\.assert_called_once_with\(args\)\n$/);
  assert.match(JS.scaffoldOf('mock', JT, jasmine).text, /\n {4}const mock = jasmine\.createSpy\("mock"\)\.and\.returnValue\(value\);\n {2}\}\);/);
  assert.match(JS.scaffoldOf('called', JT, jasmine).text, /\n {4}expect\(mock\)\.toHaveBeenCalledWith\(args\);\n {2}\}\);/);
  // Mocha's need Sinon, but a mock needs nothing put back
  const mock = JS.scaffoldOf('mock', JT, mocha).text;
  assert.match(mock, /^const sinon = require\("sinon"\);\n[\s\S]*\n {4}const mock = sinon\.stub\(\)\.returns\(value\);\n/);
  assert.doesNotMatch(mock, /sinon\.restore/);
  assert.match(JS.scaffoldOf('called', JT, { ...mocha, lang: 'ts' }).text, /^import \* as sinon from "sinon";\n[\s\S]*\n {4}sinon\.assert\.calledWith\(mock, args\);\n/);
});

test('Parametrize adds one test that runs once per case', () => {
  assert.match(marked(PY.scaffoldOf('parametrize', PT, pytest)), /^import pytest\n[\s\S]*\n\n\n@pytest\.mark\.parametrize\("given, expected", \[\n {4}\(1, 1\),\n {4}\(2, 2\),\n\]\)\ndef test_\[each_case\]\(given, expected\):\n {4}assert given == expected\n$/);
  assert.match(marked(PY.scaffoldOf('parametrize', UT, unittest)), /\n\n {4}def test_\[each_case\]\(self\):\n {8}for given, expected in \[\(1, 1\), \(2, 2\)\]:\n {12}with self\.subTest\(given=given\):/);
  assert.match(marked(JS.scaffoldOf('parametrize', JT, mocha)), /\n\n {2}for \(const \[given, expected\] of \[\[1, 1\], \[2, 2\]\]\) \{\n {4}it\(`\[handles\] \$\{given\}`, \(\) => \{\n {6}expect\(given\)\.to\.equal\(expected\);/);
});

test('Skip marks the test the caret is in, once', () => {
  const py = PY.scaffoldOf('skip', PT, { ...pytest, at: PT.indexOf('assert') });
  assert.match(marked(py), /\n\n\n@pytest\.mark\.skip\(reason="\[not written yet\]"\)\ndef test_starts/);
  assert.equal(PY.scaffoldOf('skip', py.text, { ...pytest, at: py.text.indexOf('assert') }).text, py.text, 'skipped already');
  assert.match(PY.scaffoldOf('skip', UT, unittest).text, /\n {4}@unittest\.skip\("not written yet"\)\n {4}def test_starts/);
  assert.match(marked(JS.scaffoldOf('skip', JT, jasmine)), /\n {2}\[xit\]\("starts at 0"/);
  assert.match(JS.scaffoldOf('skip', JT, mocha).text, /\n {2}it\.skip\("starts at 0"/);
});

// Every example's tests file: Test and Parametrize add one test, the rest none
const files = async (lang, fws, re) => (await Promise.all((await readdir(resolve(ROOT, 'examples', lang))).flatMap(id => fws.map(async fw => {
  const dir = resolve(ROOT, 'examples', lang, id, fw);
  const names = await readdir(dir).catch(() => []);
  return Promise.all(names.filter(n => re.test(n)).map(async n => ({ id, name: `${id}/${fw}/${n}`, fw, lang: n.endsWith('.ts') ? 'ts' : 'js', text: await readFile(resolve(dir, n), 'utf8') })));
})))).flat();

test('in every example, Test and Parametrize add one test, and the rest none', async () => {
  const cases = [
    ...(await files('python', ['pytest', 'unittest'], /^test_.*\.py$/)).map(f => ({ ...f, P: PY, count: t => PY.testsInFile(t, 'f').length })),
    ...(await files('javascript', ['jasmine', 'mocha'], /\.(spec|test)\.[jt]s$/)).map(f => ({ ...f, P: JS, count: t => JS.testsInJs(t, 'f').length }))
  ];
  assert.ok(cases.length > 50, 'found the examples');
  const kinds = ['check-equal', 'check-true', 'check-in', 'check-close', 'error', 'before', 'after', 'before-all', 'after-all', 'replace', 'mock', 'called', 'skip'];
  for (const { id, name, fw, lang, text, P, count } of cases){
    const n = count(text), opts = { fw, lang, id };
    for (const kind of ['test', 'parametrize']) assert.equal(count(P.scaffoldOf(kind, text, opts).text), n + 1, `${name}: ${kind}`);
    for (const kind of kinds) assert.equal(count(P.scaffoldOf(kind, text, opts).text), n, `${name}: ${kind}`);
  }
});

test('in a file with no test, a check, an error, a mock or Skip comes in a new test', () => {
  assert.equal(marked(PY.scaffoldOf('check-equal', 'from counter import Counter\n', pytest)), 'from counter import Counter\n\n\ndef test_name():\n    assert [actual] == expected\n');
  assert.equal(marked(PY.scaffoldOf('replace', '', pytest)), 'def test_name(monkeypatch):\n    monkeypatch.setattr([module], "name", value)\n');
  assert.equal(marked(PY.scaffoldOf('skip', '', pytest)), 'import pytest\n\n\n@pytest.mark.skip(reason="[not written yet]")\ndef test_name():\n    pass\n');
  assert.equal(marked(PY.scaffoldOf('check-in', '', unittest)), 'import unittest\n\n\nclass ThingTest(unittest.TestCase):\n    def test_name(self):\n        self.assertIn([item], items)\n');
  assert.equal(marked(JS.scaffoldOf('error', '', jasmine)), 'it("does something", () => {\n  expect(() => [call()]).toThrowError(Error);\n});\n');
  assert.match(marked(JS.scaffoldOf('replace', 'describe("A", () => {\n});\n', mocha)), /afterEach\(\(\) => \{\n {4}sinon\.restore\(\);\n {2}\}\);\n\n {2}it\("does something", \(\) => \{\n {4}sinon\.stub\(\[object\], "method"\)\.returns\(value\);\n {2}\}\);\n\}\);\n$/);
  assert.equal(marked(JS.scaffoldOf('skip', '', mocha)), '[it.skip]("does something", () => {\n  \n});\n');
});
