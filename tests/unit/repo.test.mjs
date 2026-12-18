// A GitHub repo as unit examples: what is typed, how its files pair, which
// framework a test file is for, and its imports pointed at the code beside it.
// Fetching the repo and opening a pair is what github.spec drives in a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './env.mjs';

const { detectFramework, githubId, isGithubId, pairFiles, parseRepo, repoIcon, repoOfId, rewriteImports } = await load('src/code/repo.js');
const { githubFromHash } = await load('src/share.js');

/* ---------- What is typed ---------- */

test('a repo is owner/name, typed or as a GitHub link', () => {
  assert.equal(parseRepo('pallets/click'), 'pallets/click');
  assert.equal(parseRepo('  pallets/click  '), 'pallets/click');
  assert.equal(parseRepo('https://github.com/pallets/click'), 'pallets/click');
  assert.equal(parseRepo('github.com/pallets/click.git'), 'pallets/click');
  assert.equal(parseRepo('github.com/pallets/click/'), 'pallets/click');
  assert.equal(parseRepo('pallets/flask/'), 'pallets/flask');
  assert.equal(parseRepo('https://github.com/pallets/flask/'), 'pallets/flask');
  assert.equal(parseRepo('http://www.github.com/pallets/flask'), 'pallets/flask');
  assert.equal(parseRepo('GitHub.com/pallets/flask'), 'pallets/flask');
});

test('a link to a page of the repo names the repo', () => {
  assert.equal(parseRepo('https://github.com/pallets/flask/tree/main/src'), 'pallets/flask');
  assert.equal(parseRepo('https://github.com/pallets/flask/blob/main/tests/test_basic.py'), 'pallets/flask');
  assert.equal(parseRepo('https://github.com/pallets/flask?tab=readme-ov-file'), 'pallets/flask');
  assert.equal(parseRepo('https://github.com/pallets/flask#readme'), 'pallets/flask');
  assert.equal(parseRepo('https://github.com/pallets/flask.git'), 'pallets/flask');
});

test('anything else is not a repo', () => {
  for (const t of ['', 'click', 'pallets/click/tree/main', 'a b/c', '../x', '/click']) assert.equal(parseRepo(t), null, t);
});

test('a pair is linked by the repo and its test file', () => {
  const id = githubId('pallets/click', 'tests/test_utils.py');
  assert.equal(id, 'github:pallets/click:tests/test_utils.py');
  assert.ok(isGithubId(id));
  assert.equal(repoOfId(id), 'pallets/click');
  assert.ok(!isGithubId('stack'));
});

/* ---------- Pairing ---------- */

test('a Python test file pairs with its code by name', () => {
  assert.deepEqual(pairFiles(['src/app.py', 'tests/test_app.py', 'README.md']),
    [{ lang: 'python', code: 'src/app.py', tests: 'tests/test_app.py' }]);
});

test('a JS or TS test file pairs with its code, .test or .spec alike', () => {
  assert.deepEqual(pairFiles(['lib/cart.js', 'test/cart.test.js', 'src/math.ts', 'src/math.spec.ts']), [
    { lang: 'js', code: 'lib/cart.js', tests: 'test/cart.test.js' },
    { lang: 'ts', code: 'src/math.ts', tests: 'src/math.spec.ts' }
  ]);
});

test('a test file with no code file is left out', () => {
  assert.deepEqual(pairFiles(['tests/test_cli.py', 'test/api.test.js', 'src/other.py']), []);
});

test('the code is in the same language: app.test.ts does not pair with app.js', () => {
  assert.deepEqual(pairFiles(['app.js', 'app.test.ts']), []);
});

test('of two code files with the name, the nearer one pairs', () => {
  const paths = ['docs/utils.py', 'src/pkg/utils.py', 'src/pkg/tests/test_utils.py'];
  assert.equal(pairFiles(paths)[0].code, 'src/pkg/utils.py');
});

test('installed, built and hidden folders are skipped', () => {
  const paths = ['node_modules/x/app.js', 'test/app.test.js', 'dist/app.js', '.venv/app.py', 'test_app.py', 'build/app.min.js'];
  assert.deepEqual(pairFiles(paths), []);
});

test('pairs come sorted by their test file name, then path', () => {
  const tests = pairFiles(['b.py', 'a.py', 'c.py', 'tests/test_b.py', 'tests/test_a.py', 'a/test_c.py', 'z/test_a.py']).map(p => p.tests);
  assert.deepEqual(tests, ['tests/test_a.py', 'z/test_a.py', 'tests/test_b.py', 'a/test_c.py']);
});

/* ---------- The framework ---------- */

test('a TestCase is unittest, any other Python test pytest', () => {
  assert.equal(detectFramework('import unittest\nclass T(unittest.TestCase):\n    pass', 'python'), 'unittest');
  assert.equal(detectFramework('from unittest import TestCase', 'python'), 'unittest');
  assert.equal(detectFramework('def test_one():\n    assert 1', 'python'), 'pytest');
});

test('Chai, Sinon or assert make Mocha, whatever the suffix; anything else Jasmine', () => {
  assert.equal(detectFramework("const { expect } = require('chai');", 'js'), 'mocha');
  assert.equal(detectFramework("import { expect } from 'chai';", 'ts'), 'mocha');
  assert.equal(detectFramework("const assert = require('node:assert/strict');", 'js'), 'mocha');
  assert.equal(detectFramework("const sinon = require('sinon');", 'js'), 'mocha');
  assert.equal(detectFramework('spyOn(obj, "f"); expect(x).toEqual(1);', 'js'), 'jasmine');
  assert.equal(detectFramework('it("adds", () => {});', 'js'), 'jasmine');
});

/* ---------- Imports ---------- */

const py = (text, code = 'src/pkg/app.py') => rewriteImports(text, { lang: 'python', code, tests: 'tests/test_app.py' });

test('Python: a dotted name the code path ends with becomes the module', () => {
  assert.equal(py('from pkg.app import add, sub'), 'from app import add, sub');
  assert.equal(py('from src.pkg.app import add'), 'from app import add');
  assert.equal(py('import pkg.app as a'), 'import app as a');
});

test('Python: "import pkg.app" becomes "import app", and so do its uses', () => {
  assert.equal(py('import pkg.app\n\ndef test_x():\n    assert pkg.app.add(1, 2) == 3'),
    'import app\n\ndef test_x():\n    assert app.add(1, 2) == 3');
});

test('Python: the module imported from its package, or relatively', () => {
  assert.equal(py('from pkg import app'), 'import app');
  assert.equal(py('from pkg import app as a'), 'import app as a');
  assert.equal(py('from . import app'), 'import app');
  assert.equal(py('from .app import add'), 'from app import add');
  assert.equal(py('from ..pkg.app import add'), 'from app import add');
});

test('Python: other imports, and the module already flat, stay', () => {
  const text = 'import pytest\nfrom app import add\nfrom pkg import other\nfrom pkg import app, other\nimport os.path';
  assert.equal(py(text), text);
});

const js = (text, code = 'src/cart.js', tests = 'test/cart.test.js', lang = 'js') => rewriteImports(text, { lang, code, tests });

test('JS/TS: a relative path to the code becomes "./name"', () => {
  assert.equal(js("const Cart = require('../src/cart');"), "const Cart = require('./cart');");
  assert.equal(js('const Cart = require("../src/cart.js");'), 'const Cart = require("./cart");');
  assert.equal(js("import { Cart } from '../src/cart';", 'src/cart.ts', 'test/cart.test.ts', 'ts'), "import { Cart } from './cart';");
  assert.equal(js("const c = require('./cart');", 'src/cart.js', 'src/cart.test.js'), "const c = require('./cart');");
});

test('JS/TS: packages and other files stay', () => {
  const text = "const { expect } = require('chai');\nconst util = require('../src/util');\nconst c = require('../lib/cart');";
  assert.equal(js(text), text);
});

/* ---------- Links ---------- */

test('a link can name a GitHub pair before its repo is opened', () => {
  assert.deepEqual(githubFromHash('#python#pytest#github:pallets/click:tests/test_utils.py'),
    { repo: 'pallets/click', id: 'github:pallets/click:tests/test_utils.py' });
  assert.deepEqual(githubFromHash('#javascript#mocha#github:o/r:test/a.test.js'), { repo: 'o/r', id: 'github:o/r:test/a.test.js' });
  assert.equal(githubFromHash('#python#pytest#stack'), null);
  assert.equal(githubFromHash('#e2e#github:o/r:x'), null);
  assert.equal(githubFromHash('#python#pytest#github:nope'), null);
});

test('a link can name a GitHub repo alone, with or without a framework', () => {
  assert.deepEqual(githubFromHash('#python#github:TheAlgorithms/Python'), { repo: 'TheAlgorithms/Python', id: null });
  assert.deepEqual(githubFromHash('#typescript#jasmine#github:TheAlgorithms/TypeScript'), { repo: 'TheAlgorithms/TypeScript', id: null });
  assert.equal(githubFromHash('#e2e#github:TheAlgorithms/Python'), null);
});

/* ---------- Its mark ---------- */

test("a repo's mark is its owner's picture, else GitHub's", () => {
  const pic = 'data:image/png;base64,iVBORw0KGgo=';
  assert.equal(repoIcon(pic), `<img class="repo-avatar" src="${pic}" alt="">`);
  for (const none of [null, undefined, '', 'https://avatars.githubusercontent.com/u/1', 'data:image/png;base64,"><script>'])
    assert.match(repoIcon(none), /^<svg class="i"/);
});
