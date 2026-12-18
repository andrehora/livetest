import { examplesFor } from '../../../examples/code.js';
import { highlighter } from '../highlight.js';
import { caret, endLead, first, lineEnd, lineStart, place } from '../snippets.js';

/* ---------- Python mode's profile: what code/code.js needs to know about Python ----------

   Python is Pyodide, which is CPython compiled to WebAssembly, run in a worker
   (code/python/worker.js) that is only fetched when the mode is entered. It is slow to
   start, so it is kept for the next run rather than started afresh. Every
   example's tests are written twice, with pytest (the default) and with
   unittest, and each runs on its own runner. Every run also measures which
   lines of the code ran (code/python/worker.js), for the Coverage check.               */
export const moduleOf = id => id.replace(/-/g, '_');
export const filesFor = id => ({ code: `${moduleOf(id)}.py`, tests: `test_${moduleOf(id)}.py` });

/* ---------- Highlighting ---------- */
const KEYWORDS = new Set(('False None True and as assert async await break case class continue def del elif else '
  + 'except finally for from global if import in is lambda match nonlocal not or pass raise return try while with yield').split(' '));
const TOKEN = /(#[^\n]*)|((?:[rRbBuUfF]{1,2})?(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?))|(\b\d[\d_]*(?:\.\d*)?(?:[eE][+-]?\d+)?j?)|(@[\w.]+)|([A-Za-z_]\w*)/g;
export const hlPython = highlighter({ token: TOKEN, keywords: KEYWORDS, defines: new Set(['def', 'class']) });

/* ---------- Reading the runners ---------- */
// How a console line reads, in either runner's words: a pass, a failure, or
// (pytest's ">") the line a traceback points at.
export function consoleClass(line){
  if (/^E\s/.test(line) || /\b(FAILED|ERROR)\b/.test(line) || /\.\.\. FAIL$|^FAIL:/.test(line)) return 'bad';
  if (/\bPASSED\b/.test(line) || /\.\.\. ok$|^OK\b/.test(line)) return 'ok';
  if (/^>/.test(line)) return 'at';
  return '';
}

/* ---------- Finding the tests ---------- */
// The tests a file defines, in order: functions named test*, at the top level,
// or methods named test* of a class named Test* or based on a TestCase. Lines
// count from 0. Ids are written the way both runners report them.
export function testsInFile(text, file){
  const out = [];
  let cls = null;
  text.split('\n').forEach((l, line) => {
    let m;
    if ((m = /^class (Test\w*|\w+(?=\s*\([^)]*TestCase))/.exec(l))) cls = m[1];
    else if (/^\S/.test(l)) cls = null;
    if ((m = /^(?:async )?def (test\w*)\s*\(/.exec(l))) out.push({ id: `${file}::${m[1]}`, name: m[1], line });
    else if (cls && (m = /^\s+(?:async )?def (test\w*)\s*\(/.exec(l))) out.push({ id: `${file}::${cls}::${m[1]}`, name: m[1], line });
  });
  return out;
}

/* ---------- Create: the file you start from ----------
   The example's imports, so the file runs from the start, then the name of
   each test it ships, once, as a comment: the names are the whole brief, as
   the titles are in the site modes' Create. Lines continued in brackets stay
   with their import. */
export function skeletonOf(text, file){
  const lines = text.split('\n'), imports = [];
  for (let i = 0, open = 0; i < lines.length; i++){
    const l = lines[i];
    if (open || /^(import|from)\s/.test(l)){
      imports.push(l);
      open = Math.max(0, open + (l.match(/\(/g) || []).length - (l.match(/\)/g) || []).length);
    }
  }
  const names = [...new Set(testsInFile(text, file).map(t => t.name))];
  return `${imports.join('\n')}${imports.length ? '\n\n\n' : ''}${names.map(n => `# ${n}`).join('\n\n')}\n`;
}

/* ---------- Snippets: what the editor offers while you write a test ----------
   See code/snippets.js for the format. unittest asserts are methods of the test
   case; pytest uses the plain assert, and pytest's helpers. */
const UNITTEST = [
  { label: 'test', start: true, detail: 'a test method', body: 'def test_${1:name}(self):\n    $0' },
  { label: 'class TestCase', start: true, detail: 'a class of tests', body: 'class ${1:Thing}Test(unittest.TestCase):\n    def test_${2:name}(self):\n        $0' },
  { label: 'setUp', start: true, detail: 'runs before each test', body: 'def setUp(self):\n    $0' },
  { label: 'tearDown', start: true, detail: 'runs after each test', body: 'def tearDown(self):\n    $0' },
  { label: 'import unittest', start: true, detail: 'the framework', body: 'import unittest\n$0' },
  { label: 'from unittest.mock import patch', start: true, detail: 'to replace things in a test', body: 'from unittest.mock import patch\n$0' },
  { label: 'unittest.main', start: true, detail: 'run the file\'s tests', body: 'if __name__ == "__main__":\n    unittest.main()\n$0' },
  { label: '@unittest.skip', start: true, detail: 'skip the test below', body: '@unittest.skip("${1:reason}")' },
  { label: 'self.assertEqual', detail: 'a == b', body: 'self.assertEqual(${1:actual}, expected)' },
  { label: 'self.assertNotEqual', detail: 'a != b', body: 'self.assertNotEqual(${1:actual}, unexpected)' },
  { label: 'self.assertTrue', detail: 'bool(x) is True', body: 'self.assertTrue(${1:value})' },
  { label: 'self.assertFalse', detail: 'bool(x) is False', body: 'self.assertFalse(${1:value})' },
  { label: 'self.assertIs', detail: 'a is b', body: 'self.assertIs(${1:actual}, expected)' },
  { label: 'self.assertIsNone', detail: 'x is None', body: 'self.assertIsNone(${1:value})' },
  { label: 'self.assertIsNotNone', detail: 'x is not None', body: 'self.assertIsNotNone(${1:value})' },
  { label: 'self.assertIn', detail: 'a in b', body: 'self.assertIn(${1:member}, container)' },
  { label: 'self.assertNotIn', detail: 'a not in b', body: 'self.assertNotIn(${1:member}, container)' },
  { label: 'self.assertIsInstance', detail: 'isinstance(a, b)', body: 'self.assertIsInstance(${1:value}, Type)' },
  { label: 'self.assertAlmostEqual', detail: 'equal to 7 places', body: 'self.assertAlmostEqual(${1:actual}, expected)' },
  { label: 'self.assertGreater', detail: 'a > b', body: 'self.assertGreater(${1:actual}, bound)' },
  { label: 'self.assertLess', detail: 'a < b', body: 'self.assertLess(${1:actual}, bound)' },
  { label: 'self.assertCountEqual', detail: 'same items, any order', body: 'self.assertCountEqual(${1:actual}, expected)' },
  { label: 'self.assertRaises', detail: 'the block raises', body: 'with self.assertRaises(${1:ValueError}):\n    $0' },
  { label: 'self.assertRaisesRegex', detail: 'raises, with this message', body: 'with self.assertRaisesRegex(${1:ValueError}, "message"):\n    $0' },
  { label: 'self.subTest', detail: 'one case of many', body: 'with self.subTest(${1:case=case}):\n    $0' },
  { label: 'patch.object', detail: 'replace an attribute', body: 'with patch.object(${1:module}, "name", return_value=value):\n    $0' },
];
const PYTEST = [
  { label: 'test', start: true, detail: 'a test function', body: 'def test_${1:name}():\n    $0' },
  { label: 'import pytest', start: true, detail: 'the framework', body: 'import pytest\n$0' },
  { label: '@pytest.fixture', start: true, detail: 'a fresh value for each test', body: '@pytest.fixture\ndef ${1:name}():\n    return $0' },
  { label: '@pytest.mark.parametrize', start: true, detail: 'one test, many cases', body: '@pytest.mark.parametrize("${1:value}, expected", [\n    ($0),\n])' },
  { label: '@pytest.mark.skip', start: true, detail: 'skip the test below', body: '@pytest.mark.skip(reason="${1:why}")' },
  { label: 'assert', detail: 'a == b', body: 'assert ${1:actual} == expected' },
  { label: 'assert not', detail: 'x is falsy', body: 'assert not ${1:value}' },
  { label: 'assert in', detail: 'a in b', body: 'assert ${1:member} in container' },
  { label: 'assert is None', detail: 'x is None', body: 'assert ${1:value} is None' },
  { label: 'pytest.raises', detail: 'the block raises', body: 'with pytest.raises(${1:ValueError}):\n    $0' },
  { label: 'pytest.raises match', detail: 'raises, with this message', body: 'with pytest.raises(${1:ValueError}, match="message"):\n    $0' },
  { label: 'pytest.approx', detail: 'equal, give or take', body: 'pytest.approx(${1:expected})' },
  { label: 'tmp_path', detail: 'an empty folder for the test', body: 'tmp_path' },
  { label: 'monkeypatch.setattr', detail: 'replace an attribute', body: 'monkeypatch.setattr(${1:module}, "name", value)' },
];
// `id` is the module the import line names: the code file's name (code/complete.js)
export const snippetsFor = (fw, lang, id = 'module') => [
  { label: `from ${moduleOf(id)} import`, start: true, detail: 'the code under test', body: `from ${moduleOf(id)} import \${1:name}\n$0` },
  ...(fw === 'pytest' ? PYTEST : UNITTEST)
];

/* ---------- Scaffolds: the Tests panel's "+" menu (code/snippets.js) ----------
   Framework basics' ideas (code/guide.js), each written where it belongs.
   A test, or one for many cases, goes at the
   end: of the file in pytest, of the last TestCase in unittest. A check, an
   error expected, a replacement, a mock or a check of its calls goes into the test
   the caret is in, on its line if blank or else after it, or at the end of
   the test nearest the caret; Skip marks that test. pytest's fixtures are
   autouse, one for each test and one for the module, the code before their
   yield and after it; unittest's hooks open the first class, in the order
   they run. A hook the file has already, or a test skipped already, only
   takes the caret.                                                        */
const body = (list, label) => list.find(s => s.label === label).body;
const indentOf = l => /^\s*/.exec(l)[0];
const lineOf = (text, at) => text.slice(0, at).split('\n').length - 1;
// The last line of the block that line i opens: the lines under it, indented deeper
function blockEnd(lines, i){
  let end = i;
  for (let j = i + 1; j < lines.length && (!lines[j].trim() || indentOf(lines[j]).length > indentOf(lines[i]).length); j++)
    if (lines[j].trim()) end = j;
  return end;
}
// The file's autouse fixture with a bare `yield`, for each test or (`all`)
// for the module: { def, yield }, lines counted from 0, or null
function fixtureOf(lines, all){
  for (let i = 0; i < lines.length; i++){
    const dec = /^@(?:pytest\.)?fixture\b(.*)/.exec(lines[i]);
    if (!dec || !/autouse\s*=\s*True/.test(dec[1]) || /scope\s*=\s*["'](?!function)/.test(dec[1]) !== all) continue;
    const def = lines.findIndex((l, j) => j > i && /^(?:async\s+)?def\s/.test(l));
    if (def < 0) return null;
    for (let j = def + 1; j <= blockEnd(lines, def); j++) if (/^\s*yield\s*$/.test(lines[j])) return { def, yield: j };
  }
  return null;
}
const fixture = (all, before) => `@pytest.fixture(${all ? 'scope="module", ' : ''}autouse=True)\n`
  + `def before_and_after_${all ? 'all' : 'each'}():\n    ${before ? '${1:pass}\n    yield' : 'yield\n    ${1:pass}'}`;
// unittest's hooks, in the order they run
const HOOKS = { 'before-all': 'setUpClass', 'after-all': 'tearDownClass', before: 'setUp', after: 'tearDown' };
const hookBody = name => (/Class$/.test(name) ? `@classmethod\ndef ${name}(cls):\n    \${1:pass}` : `def ${name}(self):\n    \${1:pass}`);
const WRITE = {
  pytest: {
    test: body(PYTEST, 'test'),
    parametrize: '@pytest.mark.parametrize("given, expected", [\n    (1, 1),\n    (2, 2),\n])\ndef test_${1:each_case}(given, expected):\n    assert $0given == expected',
    'check-equal': 'assert ${1:actual} == expected',
    'check-true': 'assert ${1:value}',
    'check-in': 'assert ${1:item} in items',
    'check-close': 'assert ${1:actual} == pytest.approx(expected)',
    error: body(PYTEST, 'pytest.raises'),
    replace: 'monkeypatch.setattr(${1:module}, "name", value)',
    mock: 'mock = Mock(return_value=${1:value})',
    called: '${1:mock}.assert_called_once_with(args)',
    skip: '@pytest.mark.skip(reason="${1:not written yet}")'
  },
  unittest: {
    test: body(UNITTEST, 'test'),
    parametrize: 'def test_${1:each_case}(self):\n    for given, expected in [(1, 1), (2, 2)]:\n        with self.subTest(given=given):\n            self.assertEqual($0given, expected)',
    'check-equal': 'self.assertEqual(${1:actual}, expected)',
    'check-true': 'self.assertTrue(${1:value})',
    'check-in': 'self.assertIn(${1:item}, items)',
    'check-close': 'self.assertAlmostEqual(${1:actual}, expected)',
    error: body(UNITTEST, 'self.assertRaises'),
    replace: 'with patch.object(${1:module}, "name", return_value=value):\n    $0',
    mock: 'mock = Mock(return_value=${1:value})',
    called: '${1:mock}.assert_called_once_with(args)',
    skip: '@unittest.skip("${1:not written yet}")'
  }
};
// What each needs imported first
const NEEDS = {
  pytest: { error: 'import pytest', 'check-close': 'import pytest', parametrize: 'import pytest', skip: 'import pytest',
    before: 'import pytest', after: 'import pytest', 'before-all': 'import pytest', 'after-all': 'import pytest' },
  unittest: {}
};
// And what from unittest.mock
const MOCKS = { pytest: { mock: 'Mock' }, unittest: { mock: 'Mock', replace: 'patch' } };
// A line the file needs, at its top if it is missing
const withLine = (text, line) => (text.split('\n').includes(line) ? text : `${line}\n${text}`);
// A name from unittest.mock: added to the line that imports from it, if there is one
function withMockName(text, name){
  const lines = text.split('\n'), i = lines.findIndex(l => /^from unittest\.mock import /.test(l));
  if (i < 0) return withLine(text, `from unittest.mock import ${name}`);
  const names = lines[i].replace(/^from unittest\.mock import /, '').split(',').map(n => n.trim());
  if (names.includes(name)) return text;
  lines[i] = `from unittest.mock import ${[...names, name].sort().join(', ')}`;
  return lines.join('\n');
}

// The test the caret is in, or else the nearest (the one before it on a tie):
// its def's line and its last line
function testAt(text, at){
  const lines = text.split('\n'), cur = lineOf(text, at);
  const spans = testsInFile(text, 'tests').map(t => ({ def: t.line, end: blockEnd(lines, t.line) }));
  const far = t => (cur < t.def ? t.def - cur : Math.max(0, cur - t.end));
  const span = spans.reduce((a, t) => (far(t) < far(a) ? t : a));
  return { lines, cur, span, inside: far(span) === 0 };
}
// Into a test, as near the caret as it can be: on the caret's line if it is
// blank, in the test or just under it still indented as its body; after
// the caret's line, at its indent (one deeper after a line that opens a
// block); or else at the end of the nearest test
function inTest(text, at, snippet){
  const { lines, cur, span, inside } = testAt(text, at), own = indentOf(lines[span.def]);
  const deeper = l => (indentOf(l).length > own.length ? indentOf(l) : '');
  const opens = l => indentOf(l) + (/:\s*(#.*)?$/.test(l) ? '    ' : '');
  if (!lines[cur].trim() && (inside || (cur > span.end && deeper(lines[cur]) && lines.slice(span.end + 1, cur).every(l => !l.trim())))){
    let above = cur - 1;
    while (above > span.def && !lines[above].trim()) above--;
    const ind = deeper(lines[cur]) || (above > span.def ? opens(lines[above]) : own + '    ');
    const from = lineStart(lines, cur);
    return place(text.slice(0, from) + text.slice(from + lines[cur].length), from, snippet, { indent: ind, lead: ind });
  }
  const after = inside ? cur : span.end;
  const ind = after > span.def ? opens(lines[after]) : own + '    ';
  return place(text, lineEnd(lines, after), snippet, { indent: ind, lead: '\n' + ind });
}
function skip(text, at, snippet){
  const { lines, span } = testAt(text, at), ind = indentOf(lines[span.def]);
  if (/^\s*@(?:pytest\.mark|unittest)\.skip/.test(lines[span.def - 1] ?? '')) return caret(text, lineStart(lines, span.def) + ind.length);
  return place(text, lineStart(lines, span.def), snippet, { lead: ind, tail: '\n' });
}
// pytest's monkeypatch is a fixture: the test asks for it by name
function withMonkeypatch(text, at){
  const { lines, span } = testAt(text, at), m = /^(\s*(?:async\s+)?def\s+\w+\s*\()([^)]*)\)/.exec(lines[span.def]);
  if (!m || /\bmonkeypatch\b/.test(m[2])) return { text, at };
  const from = lineStart(lines, span.def) + m[0].length - 1;
  return first(text, at, text.slice(0, from) + (m[2].trim() ? ', monkeypatch' : 'monkeypatch') + text.slice(from));
}

function fixtureScaffold(kind, text){
  const all = kind.endsWith('-all'), before = kind.startsWith('before');
  const lines = text.split('\n'), f = fixtureOf(lines, all);
  if (f){
    const ind = indentOf(lines[f.yield]);
    return before
      ? place(text, lineStart(lines, f.yield), '${1:pass}', { lead: ind, tail: '\n' })
      : place(text, lineEnd(lines, f.yield), '${1:pass}', { lead: '\n' + ind });
  }
  // The one for each test after the module's, both before the first test
  const once = !all && fixtureOf(lines, true);
  if (once) return place(text, lineEnd(lines, blockEnd(lines, once.def)), fixture(all, before), { lead: '\n\n\n' });
  const top = lines.findIndex(l => /^(@|def\s|async\s+def\s|class\s)/.test(l));
  if (top < 0) return place(text, text.length, fixture(all, before), { lead: endLead(text, 2), tail: '\n' });
  return place(text, lineStart(lines, top), fixture(all, before), { tail: '\n\n\n' });
}

function unittestScaffold(kind, text){
  const lines = text.split('\n');
  const classes = lines.flatMap((l, i) => (/^class (Test\w*|\w+(?=\s*\([^)]*TestCase))/.test(l) ? [i] : []));
  if (!classes.length){
    // A class to hold it
    const src = withLine(text, 'import unittest');
    const cls = kind === 'test' ? body(UNITTEST, 'class TestCase')
      : `class ThingTest(unittest.TestCase):\n    ${(kind === 'parametrize' ? WRITE.unittest.parametrize : hookBody(HOOKS[kind])).replace(/\n/g, '\n    ')}`;
    return place(src, src.length, cls, { lead: endLead(src, 2), tail: '\n' });
  }
  if (kind === 'test' || kind === 'parametrize'){
    const c = classes.at(-1), end = blockEnd(lines, c);
    return place(text, lineEnd(lines, end), WRITE.unittest[kind], { indent: '    ', lead: end > c ? '\n\n    ' : '\n    ' });
  }
  const c = classes[0], end = blockEnd(lines, c), order = Object.values(HOOKS), name = HOOKS[kind];
  const hookAt = h => { for (let j = c + 1; j <= end; j++) if (new RegExp(`^\\s+def ${h}\\s*\\(`).test(lines[j])) return j; return -1; };
  const own = hookAt(name);
  if (own >= 0) return caret(text, lineEnd(lines, blockEnd(lines, own)));
  // After the hooks that run before it, or else at the top of the class
  const prev = Math.max(...order.slice(0, order.indexOf(name)).map(hookAt));
  if (prev >= 0) return place(text, lineEnd(lines, blockEnd(lines, prev)), hookBody(name), { indent: '    ', lead: '\n\n    ' });
  return place(text, lineEnd(lines, c), hookBody(name), { indent: '    ', lead: '\n    ', tail: end > c ? '\n' : '' });
}

const INSIDE = new Set(['check-equal', 'check-true', 'check-in', 'check-close', 'error', 'replace', 'mock', 'called', 'skip']);
// `at` is the caret, for what goes into a test
export function scaffoldOf(kind, text, { fw = 'pytest', at = text.length, id = 'module' } = {}){
  if (NEEDS[fw][kind]) ({ text, at } = first(text, at, withLine(text, NEEDS[fw][kind])));
  if (MOCKS[fw][kind]) ({ text, at } = first(text, at, withMockName(text, MOCKS[fw][kind])));
  if (INSIDE.has(kind)){
    // With no test yet, it goes in a new one, in place of the test's body
    const into = !testsInFile(text, 'tests').length;
    if (into){
      const t = scaffoldOf('test', text, { fw, id });
      ({ text, at } = { text: t.text, at: t.next });
      if (kind === 'skip') text = `${text.slice(0, at)}pass${text.slice(at)}`;
    }
    if (kind === 'skip') return skip(text, at, WRITE[fw].skip);
    if (kind === 'replace' && fw === 'pytest') ({ text, at } = withMonkeypatch(text, at));
    if (into) return place(text, at, WRITE[fw][kind], { indent: /[ \t]*$/.exec(text.slice(0, at))[0] });
    return inTest(text, at, WRITE[fw][kind]);
  }
  if (fw === 'unittest') return unittestScaffold(kind, text);
  if (kind === 'test' || kind === 'parametrize') return place(text, text.length, WRITE.pytest[kind], { lead: endLead(text, 2), tail: '\n' });
  return fixtureScaffold(kind, text);
}

/* ---------- What a test does, read off its lines ----------
   The goals of Practice (code/practice.js) ask which tests do something, in
   words for any framework; how each framework writes it is said here.      */
// The tests of a file whose own lines (the def's, and those indented under it) match `re`
function testsWith(text, file, re){
  const lines = text.split('\n'), indent = l => /^\s*/.exec(l)[0].length;
  return testsInFile(text, file).filter(t => {
    const own = indent(lines[t.line]);
    for (let j = t.line + 1; j < lines.length && (!lines[j].trim() || indent(lines[j]) > own); j++)
      if (re.test(lines[j])) return true;
    return false;
  });
}
// One test, run once per case: in pytest, a test under a parametrize mark; in
// unittest, one that runs its cases as subTests
export function parametrizedIn(text, file, fw){
  const lines = text.split('\n'), tests = testsInFile(text, file);
  if (fw === 'pytest'){
    // A mark decorates the next def below it
    const marked = new Set();
    lines.forEach((l, i) => {
      if (!/^\s*@[\w.]*parametrize\s*\(/.test(l)) return;
      const def = lines.findIndex((d, j) => j > i && /^\s*(?:async\s+)?def\s/.test(d));
      if (def >= 0) marked.add(def);
    });
    return tests.filter(t => marked.has(t.line));
  }
  return testsWith(text, file, /\.subTest\s*\(/);
}
// A test that starts from shared setup: in pytest, one that takes a fixture;
// in unittest, one of a class with setUp
export function setupIn(text, file, fw){
  const lines = text.split('\n'), tests = testsInFile(text, file);
  if (fw === 'pytest'){
    // A fixture is the def under a fixture mark
    const fixtures = new Set();
    lines.forEach((l, i) => {
      if (!/^\s*@(?:pytest\.)?fixture\b/.test(l)) return;
      const def = lines.slice(i + 1).map(d => /^\s*(?:async\s+)?def\s+(\w+)/.exec(d)).find(Boolean);
      if (def) fixtures.add(def[1]);
    });
    return tests.filter(t => paramsOf(/\(([^)]*)/.exec(lines[t.line])?.[1] ?? '').some(p => fixtures.has(p)));
  }
  const set = new Set();
  let cls = null;
  for (const l of lines){
    const m = /^class (\w+)/.exec(l);
    if (m) cls = m[1]; else if (/^\S/.test(l)) cls = null;
    if (cls && /^\s+def setUp(?:Class)?\s*\(/.test(l)) set.add(cls);
  }
  return tests.filter(t => set.has(t.id.split('::')[1]));
}
// The tests that check a result is true, and those that check one is false:
// in pytest, a bare assert (no comparison) or "is True", and "assert not" or
// "is False"; in unittest, assertTrue and assertFalse
export function truthsIn(text, file, fw){
  const [yes, no] = fw === 'pytest'
    ? [/^\s*assert\s+(?!not\b)(?:(?!==|!=|<|>|\bin\b|\bis\b).)+$|\bis\s+True\b/, /^\s*assert\s+not\b|\bis\s+False\b/]
    : [/\.assertTrue\s*\(/, /\.assertFalse\s*\(/];
  return { truthy: testsWith(text, file, yes), falsy: testsWith(text, file, no) };
}
// A test that expects an exception: pytest.raises, or unittest's assertRaises
export const raisesIn = (text, file, fw) =>
  testsWith(text, file, fw === 'pytest' ? /\bpytest\.raises\s*\(|(?:^|[^.\w])raises\s*\(/ : /\.assertRaises(?:Regex)?\s*\(/);

/* ---------- Calls: the functions the tests import, as snippets ----------
   Each function the tests file imports from the code under test ("from
   username import suggest", or "import username" for username.suggest) is
   offered by its name, and writes the call with the parameters its def names,
   the first selected to type over. Only functions defined at the top of the
   code, and only once imported, since a call to any other would not run. */
export function paramsOf(list){
  return list.split(',').map(p => p.trim().replace(/[:=].*$/s, '').trim())
    .filter(p => p && p !== 'self' && p !== '/' && p !== '*');
}
export function callsOf(code, tests, id){
  const module = moduleOf(id), defs = new Map();
  for (const m of code.matchAll(/^(?:async\s+)?def\s+(\w+)\s*\(([^)]*)\)/gm)) defs.set(m[1], paramsOf(m[2]));
  const named = [];                    // [what the tests call it, the def's name]
  const from = new RegExp(`^from\\s+${module}\\s+import\\s+(\\([^)]*\\)|[^\\n#]*)`, 'gm');
  for (const m of tests.matchAll(from))
    for (const part of m[1].replace(/[()]/g, '').split(',')){
      const [name, alias] = part.trim().split(/\s+as\s+/);
      if (name) named.push([alias || name, name]);
    }
  const whole = new RegExp(`^import\\s+${module}(?:\\s+as\\s+(\\w+))?\\s*$`, 'gm');
  for (const m of tests.matchAll(whole)) for (const name of defs.keys()) named.push([`${m[1] || module}.${name}`, name]);
  return named.filter(([, name]) => defs.has(name)).map(([label, name]) => {
    const ps = defs.get(name);
    return { label, detail: `(${ps.join(', ')})`, body: `${label}(${ps.map((p, i) => (i ? p : `\${1:${p}}`)).join(', ')})$0` };
  });
}

export const PYTHON = {
  runtime: 'Python', title: 'Python',
  // What runs the tests, language first: unittest is Python's own, with no version of its
  label: (v, fw) => `Python ${v.python} · ${fw === 'pytest' ? `pytest ${v.pytest}` : 'unittest'}`,
  frameworks: [
    { id: 'pytest', label: 'pytest', title: 'Tests with pytest' },
    { id: 'unittest', label: 'unittest', title: 'Tests with unittest' }
  ],
  langs: null,
  link: 'python',                   // its language, as links write it (share.js)
  codeTitle: () => 'Python source',
  files: filesFor,
  highlight: hlPython,
  testsIn: testsInFile,
  consoleClass,
  snippets: snippetsFor,
  calls: callsOf,
  scaffold: scaffoldOf,
  scaffoldTitles: fw => (fw === 'pytest'
    ? { test: 'def test_…()', 'check-equal': 'assert a == b', 'check-true': 'assert value', 'check-in': 'assert item in items',
      'check-close': 'pytest.approx', error: 'pytest.raises', before: 'Before yield, in an autouse fixture', after: 'After yield, in an autouse fixture',
      'before-all': 'Before yield, in a module fixture', 'after-all': 'After yield, in a module fixture', parametrize: 'pytest.mark.parametrize',
      replace: 'monkeypatch.setattr', mock: 'unittest.mock.Mock', called: 'assert_called_once_with', skip: 'pytest.mark.skip' }
    : { test: 'def test_…(self)', 'check-equal': 'assertEqual', 'check-true': 'assertTrue', 'check-in': 'assertIn',
      'check-close': 'assertAlmostEqual', error: 'assertRaises', before: 'setUp', after: 'tearDown', 'before-all': 'setUpClass',
      'after-all': 'tearDownClass', parametrize: 'self.subTest', replace: 'patch.object', mock: 'unittest.mock.Mock', called: 'assert_called_once_with', skip: 'unittest.skip' }),
  parametrizedIn, raisesIn, setupIn, truthsIn,
  comment: '#', indent: '    ', opensBlock: /:\s*(#.*)?$/,
  emptyText: fw => (fw === 'pytest'
    ? 'A test is a function whose name starts with test_.'
    : 'A test is a method whose name starts with test_, in a class based on unittest.TestCase.'),
  worker: () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }),
  fresh: false,
  mutation: true,
  // What a mutation can change (code/python/worker.js's mutants_of), each
  // with an example: [name, before, after]
  operators: [
    ['Relational', 'x < 10', 'x <= 10'],
    ['Equality', 'x == y', 'x != y'],
    ['Membership', 'x in items', 'x not in items'],
    ['Identity', 'x is None', 'x is not None'],
    ['Arithmetic', 'a + b', 'a - b'],
    ['Assignment', 'total += n', 'total -= n'],
    ['Logical', 'a and b', 'a or b'],
    ['Negation removed', 'not done', 'done'],
    ['Number', 'size = 8', 'size = 9'],
    ['Boolean', 'return True', 'return False'],
    ['Return value', 'return total', 'return None']
  ],
  // Create: the tests are named by their function, whatever class they are in
  create: true,
  skeleton: skeletonOf,
  nameOf: t => t.name,
  // The site modes' four smells, said for Python (code/python/worker.js finds them)
  smells: fw => [
    { id: 'unknown-test', name: 'Unknown Test', why: 'Checks nothing. Add an assert.' },
    { id: 'assertion-roulette', name: 'Assertion Roulette', why: 'So many checks that a failing one says little. Keep the checks that say what the test is for.' },
    { id: 'duplication-of-setup', name: 'Duplication of Setup', why: `Every test starts the same way. Move those lines to ${fw === 'pytest' ? 'a fixture' : 'setUp'}.` },
    { id: 'general-fixture', name: 'General Fixture', why: fw === 'pytest' ? 'Give a test only the fixtures it uses.' : 'Keep in setUp only what every test uses.' }
  ]
};
// The examples written for one of its frameworks, as { examples, ids }
Object.assign(PYTHON, examplesFor(PYTHON.frameworks.map(f => f.id)));
