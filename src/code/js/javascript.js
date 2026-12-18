import { examplesFor } from '../../../examples/code.js';
import { highlighter } from '../highlight.js';
import { smellsOf } from './smells.js';
import { caret, endLead, first, lineEnd, lineStart, place } from '../snippets.js';

/* ---------- JS/TS mode's profile: what code/code.js needs to know about JavaScript ----------

   The tests run in a worker (code/js/worker.js) on the framework's own runner,
   fetched when the mode is entered. A worker is cheap to start, so every run
   gets a fresh one. Every example's tests are written once per framework,
   Jasmine (the default) first. Every run also measures which lines of the
   code ran (code/js/cover.js), for the Coverage check.                            */
const EXT = { js: 'js', ts: 'ts' };
const SUFFIX = { jasmine: 'spec', mocha: 'test' };
export const filesFor = (id, fw, lang = 'js') => ({ code: `${id}.${EXT[lang]}`, tests: `${id}.${SUFFIX[fw]}.${EXT[lang]}` });

/* ---------- Highlighting: JavaScript and TypeScript ---------- */
const KEYWORDS = new Set(('async await break case catch class const continue debugger default delete do else export '
  + 'extends false finally for function if import in instanceof let new null of return static super switch this throw '
  + 'true try typeof undefined var void while yield abstract as declare enum implements interface keyof namespace '
  + 'private protected public readonly type').split(' '));
const TOKEN = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|`(?:[^`\\]|\\.)*`?)|(\b\d[\d_]*(?:\.\d*)?(?:[eE][+-]?\d+)?n?\b)|(@[\w.]+)|([A-Za-z_$][\w$]*)/g;
export const hlJs = highlighter({ token: TOKEN, keywords: KEYWORDS, defines: new Set(['function', 'class']) });

/* ---------- Reading the runners ---------- */
// How a console line reads: a pass, a failure, or a summary of either
export function consoleClass(line){
  if (/^\s*[✓✔]/.test(line) || /^\d+ specs?, 0 failures/.test(line) || /^\s*\d+ passing\b/.test(line)) return 'ok';
  if (/^\s*✗/.test(line) || /^\s*\d+\) /.test(line) || /^\d+ specs?, [1-9]\d* failures?/.test(line)
    || /^\s*\d+ failing\b/.test(line) || /^\s*(\w*Error|Expected)\b/.test(line)) return 'bad';
  return '';
}

/* ---------- Finding the tests ---------- */
// The tests a file defines, in order: each it(...), named by the describe(...)
// blocks around it, which are told apart by how far they are indented. A title
// written with ${...} is listed as written until a run names each case. Lines
// count from 0; ids are written the way the worker reports them.
export function testsInJs(text, file){
  const out = [], open = [];
  text.split('\n').forEach((l, line) => {
    const m = /^(\s*)[xf]?(describe|it|test)(?:\.only|\.skip)?\s*\(\s*(["'`])((?:\\.|(?!\3).)*)\3/.exec(l);
    if (!m) return;
    const indent = m[1].length;
    while (open.length && open.at(-1).indent >= indent) open.pop();
    if (m[2] === 'describe') open.push({ indent, title: m[4] });
    else out.push({ id: `${file}::${[...open.map(o => o.title), m[4]].join(' > ')}`, name: m[4], line });
  });
  return out;
}

/* ---------- Create: the file you start from ----------
   The lines that bring in the code and the framework's checks, so the file
   runs from the start, then the title of each test it ships, once, as a
   comment: the titles are the whole brief. A test is matched by its own
   title, whichever describe it is in. */
export function skeletonOf(text, file){
  const imports = text.split('\n').filter(l => /^(import\b|(const|let|var)\s[^=]*=\s*require\()/.test(l));
  const names = [...new Set(testsInJs(text, file).map(t => t.name))];
  return `${imports.join('\n')}${imports.length ? '\n\n' : ''}${names.map(n => `// ${n}`).join('\n\n')}\n`;
}

/* ---------- Snippets: what the editor offers while you write a test ----------
   See code/snippets.js for the format. Both frameworks share the blocks; Jasmine's
   checks are matchers on expect(…), Chai's are chains on it. Only the import
   lines differ between JavaScript (require) and TypeScript (import). */
const BLOCKS = [
  { label: 'describe', start: true, detail: 'a group of tests', body: 'describe("${1:thing}", () => {\n  $0\n});' },
  { label: 'it', also: ['test'], start: true, detail: 'a test', body: 'it("${1:does something}", () => {\n  $0\n});' },
  { label: 'beforeEach', start: true, detail: 'runs before each test', body: 'beforeEach(() => {\n  $0\n});' },
  { label: 'afterEach', start: true, detail: 'runs after each test', body: 'afterEach(() => {\n  $0\n});' },
];
const requireLine = (lang, names, from) => (lang === 'ts'
  ? `import { ${names} } from "${from}";\n$0`
  : `const { ${names} } = require("${from}");\n$0`);
const JASMINE = (lang, from) => [
  ...BLOCKS,
  { label: 'beforeAll', start: true, detail: 'runs once, before the tests', body: 'beforeAll(() => {\n  $0\n});' },
  { label: 'afterAll', start: true, detail: 'runs once, after the tests', body: 'afterAll(() => {\n  $0\n});' },
  { label: 'xit', start: true, detail: 'a test, skipped', body: 'xit("${1:does something}", () => {\n  $0\n});' },
  { label: lang === 'ts' ? 'import' : 'require', start: true, detail: 'the code under test', body: requireLine(lang, '${1:name}', from) },
  { label: 'expect', detail: 'a check', body: 'expect(${1:actual}).toBe(expected);' },
  { label: 'expect toThrowError', detail: 'the call throws', body: 'expect(() => ${1:call()}).toThrowError(Error);' },
  { label: 'spyOn', detail: 'replace a method in this test', body: 'spyOn(${1:object}, "method").and.returnValue(value);' },
  { label: '.toBe', detail: '=== expected', body: '.toBe(${1:expected})' },
  { label: '.toEqual', detail: 'same contents', body: '.toEqual(${1:expected})' },
  { label: '.toBeTrue', detail: '=== true', body: '.toBeTrue()' },
  { label: '.toBeFalse', detail: '=== false', body: '.toBeFalse()' },
  { label: '.toBeTruthy', detail: 'truthy', body: '.toBeTruthy()' },
  { label: '.toBeFalsy', detail: 'falsy', body: '.toBeFalsy()' },
  { label: '.toBeNull', detail: '=== null', body: '.toBeNull()' },
  { label: '.toBeUndefined', detail: '=== undefined', body: '.toBeUndefined()' },
  { label: '.toBeDefined', detail: '!== undefined', body: '.toBeDefined()' },
  { label: '.toContain', detail: 'has the item', body: '.toContain(${1:item})' },
  { label: '.toMatch', detail: 'matches the pattern', body: '.toMatch(/${1:pattern}/)' },
  { label: '.toBeCloseTo', detail: 'equal to some places', body: '.toBeCloseTo(${1:expected}, 2)' },
  { label: '.toBeGreaterThan', detail: '> n', body: '.toBeGreaterThan(${1:n})' },
  { label: '.toBeLessThan', detail: '< n', body: '.toBeLessThan(${1:n})' },
  { label: '.toHaveSize', detail: 'length or size', body: '.toHaveSize(${1:n})' },
  { label: '.toThrow', detail: 'the function throws', body: '.toThrow()' },
  { label: '.toThrowError', detail: 'throws this error', body: '.toThrowError(${1:Error})' },
  { label: '.toHaveBeenCalled', detail: 'the spy was called', body: '.toHaveBeenCalled()' },
  { label: '.toHaveBeenCalledWith', detail: 'called with these', body: '.toHaveBeenCalledWith(${1:args})' },
  { label: '.not', detail: 'the opposite', body: '.not' },
];
const MOCHA = (lang, from) => [
  ...BLOCKS,
  { label: 'before', start: true, detail: 'runs once, before the tests', body: 'before(() => {\n  $0\n});' },
  { label: 'after', start: true, detail: 'runs once, after the tests', body: 'after(() => {\n  $0\n});' },
  { label: 'it.skip', start: true, detail: 'a test, skipped', body: 'it.skip("${1:does something}", () => {\n  $0\n});' },
  { label: 'chai', start: true, detail: 'Chai\'s expect', body: requireLine(lang, 'expect', 'chai') },
  { label: 'sinon', start: true, detail: 'Sinon, to replace things', body: lang === 'ts' ? 'import * as sinon from "sinon";\n$0' : 'const sinon = require("sinon");\n$0' },
  { label: 'sinon.stub', detail: 'replace a method in this test', body: 'sinon.stub(${1:object}, "method").returns(value);' },
  { label: 'sinon.restore', detail: 'put back what was replaced', body: 'sinon.restore();' },
  { label: lang === 'ts' ? 'import' : 'require', start: true, detail: 'the code under test', body: requireLine(lang, '${1:name}', from) },
  { label: 'expect', detail: 'a check', body: 'expect(${1:actual}).to.equal(expected);' },
  { label: 'expect to.throw', detail: 'the call throws', body: 'expect(() => ${1:call()}).to.throw(Error);' },
  { label: '.to.equal', detail: '=== expected', body: '.to.equal(${1:expected})' },
  { label: '.to.deep.equal', detail: 'same contents', body: '.to.deep.equal(${1:expected})' },
  { label: '.to.be.true', detail: '=== true', body: '.to.be.true' },
  { label: '.to.be.false', detail: '=== false', body: '.to.be.false' },
  { label: '.to.be.ok', detail: 'truthy', body: '.to.be.ok' },
  { label: '.to.be.null', detail: '=== null', body: '.to.be.null' },
  { label: '.to.be.undefined', detail: '=== undefined', body: '.to.be.undefined' },
  { label: '.to.exist', detail: 'not null or undefined', body: '.to.exist' },
  { label: '.to.include', detail: 'has the item', body: '.to.include(${1:item})' },
  { label: '.to.match', detail: 'matches the pattern', body: '.to.match(/${1:pattern}/)' },
  { label: '.to.be.closeTo', detail: 'equal, give or take', body: '.to.be.closeTo(${1:expected}, 0.001)' },
  { label: '.to.be.above', detail: '> n', body: '.to.be.above(${1:n})' },
  { label: '.to.be.below', detail: '< n', body: '.to.be.below(${1:n})' },
  { label: '.to.have.lengthOf', detail: 'length is n', body: '.to.have.lengthOf(${1:n})' },
  { label: '.to.be.a', detail: 'of this type', body: '.to.be.a("${1:string}")' },
  { label: '.to.be.instanceOf', detail: 'made by this class', body: '.to.be.instanceOf(${1:Class})' },
  { label: '.to.throw', detail: 'the function throws', body: '.to.throw(${1:Error})' },
  { label: '.to.not.equal', detail: '!== expected', body: '.to.not.equal(${1:unexpected})' },
];
/* ---------- Scaffolds: the Tests panel's "+" menu (code/snippets.js) ----------
   Framework basics' ideas (code/guide.js), each written where it belongs.
   A test, or an it per case, goes at the end of the last describe at the
   top level; the hooks at the top of the first, in the order they run. A
   check, an error expected, a replacement, a mock or a check of its calls
   goes into the it the caret is in, on its line if blank or else after it,
   or at the end of the it nearest the caret; Skip marks that it. A hook
   already there, or an it skipped already, only takes the caret. With no
   describe, a test or a hook goes at the end of the file. Mocha's stubs
   are put back after each test.                                         */
const indentOf = l => /^\s*/.exec(l)[0];
const lineOf = (text, at) => text.slice(0, at).split('\n').length - 1;
// The line that closes the block opened on line i: a "}" at its indent
function closer(lines, i){
  const ind = indentOf(lines[i]);
  for (let j = i + 1; j < lines.length; j++){
    if (lines[j].startsWith(ind + '}')) return j;
    if (lines[j].trim() && indentOf(lines[j]).length < ind.length) return -1;
  }
  return -1;
}
// The last line written before line j
const lastBefore = (lines, j) => { let i = j - 1; while (i > 0 && !lines[i].trim()) i--; return i; };
// Each framework's hooks, in the order they run
const HOOKS = {
  jasmine: { 'before-all': 'beforeAll', 'after-all': 'afterAll', before: 'beforeEach', after: 'afterEach' },
  mocha: { 'before-all': 'before', 'after-all': 'after', before: 'beforeEach', after: 'afterEach' }
};
const hookBody = (name, content = '$0') => `${name}(() => {\n  ${content}\n});`;
const WRITE = {
  jasmine: {
    'check-equal': 'expect(${1:actual}).toBe(expected);',
    'check-true': 'expect(${1:value}).toBeTrue();',
    'check-in': 'expect(${1:items}).toContain(item);',
    'check-close': 'expect(${1:actual}).toBeCloseTo(expected);',
    error: 'expect(() => ${1:call()}).toThrowError(Error);',
    replace: 'spyOn(${1:object}, "method").and.returnValue(value);',
    mock: 'const mock = jasmine.createSpy("mock").and.returnValue(${1:value});',
    called: 'expect(${1:mock}).toHaveBeenCalledWith(args);'
  },
  mocha: {
    'check-equal': 'expect(${1:actual}).to.equal(expected);',
    'check-true': 'expect(${1:value}).to.be.true;',
    'check-in': 'expect(${1:items}).to.include(item);',
    'check-close': 'expect(${1:actual}).to.be.closeTo(expected, 0.001);',
    error: 'expect(() => ${1:call()}).to.throw(Error);',
    replace: 'sinon.stub(${1:object}, "method").returns(value);',
    mock: 'const mock = sinon.stub().returns(${1:value});',
    called: 'sinon.assert.calledWith(${1:mock}, args);'
  }
};
const TEST = BLOCKS.find(s => s.label === 'it').body;
const parametrize = fw => `for (const [given, expected] of [[1, 1], [2, 2]]) {\n  it(\`\${1:handles} \${given}\`, () => {\n    expect($0given)${fw === 'mocha' ? '.to.equal' : '.toBe'}(expected);\n  });\n}`;

// The it the caret is in, or else the nearest (the one before it on a tie):
// its line and the line that closes it
function testAt(text, at){
  const lines = text.split('\n'), cur = lineOf(text, at);
  const spans = testsInJs(text, 'tests').map(t => ({ def: t.line, end: Math.max(t.line, closer(lines, t.line)) }));
  const far = t => (cur < t.def ? t.def - cur : cur < t.end ? 0 : cur - t.end + 1);
  const span = spans.reduce((a, t) => (far(t) < far(a) ? t : a));
  return { lines, cur, span, inside: far(span) === 0 };
}
// Into an it, as near the caret as it can be: on the caret's line if it is
// blank; after the caret's line, at its indent (one deeper after a line
// that opens a block); or else at the end of the nearest it
function inTest(text, at, snippet){
  const { lines, cur, span, inside } = testAt(text, at), own = indentOf(lines[span.def]);
  const opens = l => indentOf(l) + (/[{[(]\s*(\/\/.*)?$/.test(l) ? '  ' : '');
  if (inside && cur > span.def && !lines[cur].trim()){
    const above = Math.max(span.def, lastBefore(lines, cur));
    const ind = indentOf(lines[cur]).length > own.length ? indentOf(lines[cur]) : above > span.def ? opens(lines[above]) : own + '  ';
    const from = lineStart(lines, cur);
    return place(text.slice(0, from) + text.slice(from + lines[cur].length), from, snippet, { indent: ind, lead: ind });
  }
  const after = inside ? cur : Math.max(span.def, lastBefore(lines, span.end));
  const ind = after > span.def ? opens(lines[after]) : own + '  ';
  return place(text, lineEnd(lines, after), snippet, { indent: ind, lead: '\n' + ind });
}
// xit in Jasmine, it.skip in Mocha
function skip(text, at, fw){
  const { lines, span } = testAt(text, at), line = lines[span.def], ind = indentOf(line);
  const from = lineStart(lines, span.def) + ind.length;
  if (!/^\s*it\s*\(/.test(line)) return caret(text, from);
  const word = fw === 'mocha' ? 'it.skip' : 'xit';
  return { text: text.slice(0, from) + word + text.slice(from + 2), select: [from, from + word.length], next: null };
}
const describesOf = lines => lines.flatMap((l, i) => (/^[xf]?describe\s*\(/.test(l) && closer(lines, i) > 0 ? [i] : []));
// A hook, at the top of the first describe after those that run before it.
// With `content`, a line for it, in the hook there already if there is one
function hook(text, fw, kind, content){
  const lines = text.split('\n'), describes = describesOf(lines), name = HOOKS[fw][kind];
  if (!describes.length) return place(text, text.length, hookBody(name, content), { lead: endLead(text, 1), tail: '\n' });
  const d = describes[0], end = closer(lines, d), inner = indentOf(lines[d]) + '  ';
  const hookAt = h => { for (let j = d + 1; j < end; j++) if (lines[j].startsWith(`${inner}${h}(`) && closer(lines, j) > 0) return j; return -1; };
  const own = hookAt(name);
  if (own >= 0){
    if (content) return place(text, lineEnd(lines, own), content, { lead: '\n' + inner + '  ' });
    const c = closer(lines, own);
    return caret(text, lineEnd(lines, c > own + 1 ? c - 1 : own));
  }
  const order = Object.values(HOOKS[fw]), prev = Math.max(...order.slice(0, order.indexOf(name)).map(hookAt));
  if (prev >= 0) return place(text, lineEnd(lines, closer(lines, prev)), hookBody(name, content), { indent: inner, lead: '\n\n' + inner });
  return place(text, lineEnd(lines, d), hookBody(name, content), { indent: inner, lead: '\n' + inner, tail: lastBefore(lines, end) > d ? '\n' : '' });
}
// Mocha's mocks need Sinon, and what replaces a method putting back after each test
function withSinon(text, at, lang, restore){
  if (!/\bsinon\b.*(require\(|from\s)/.test(text)) ({ text, at } = first(text, at, `${lang === 'ts' ? 'import * as sinon from "sinon";' : 'const sinon = require("sinon");'}\n${text}`));
  if (restore && !/sinon\.restore\(\)/.test(text)) ({ text, at } = first(text, at, hook(text, 'mocha', 'after', 'sinon.restore();').text));
  return { text, at };
}

const INSIDE = new Set(['check-equal', 'check-true', 'check-in', 'check-close', 'error', 'replace', 'mock', 'called', 'skip']);
// `at` is the caret, for what goes into a test
export function scaffoldOf(kind, text, { fw = 'jasmine', lang = 'js', at = text.length, id = 'module' } = {}){
  if (INSIDE.has(kind)){
    // With no test yet, it goes in a new one, in place of the test's body
    const into = !testsInJs(text, 'tests').length;
    if (into){
      const t = scaffoldOf('test', text, { fw, lang, id });
      ({ text, at } = { text: t.text, at: t.next });
    }
    if (kind === 'skip') return skip(text, at, fw);
    if (['replace', 'mock', 'called'].includes(kind) && fw === 'mocha') ({ text, at } = withSinon(text, at, lang, kind === 'replace'));
    if (into) return place(text, at, WRITE[fw][kind], { indent: /[ \t]*$/.exec(text.slice(0, at))[0] });
    return inTest(text, at, WRITE[fw][kind]);
  }
  if (kind !== 'test' && kind !== 'parametrize') return hook(text, fw, kind);
  const lines = text.split('\n'), describes = describesOf(lines), write = kind === 'test' ? TEST : parametrize(fw);
  if (!describes.length) return place(text, text.length, write, { lead: endLead(text, 1), tail: '\n' });
  const d = describes.at(-1), last = lastBefore(lines, closer(lines, d)), inner = indentOf(lines[d]) + '  ';
  return place(text, lineEnd(lines, last), write, { indent: inner, lead: (last > d ? '\n\n' : '\n') + inner });
}

// `id` is the module the import line names: the code file's name (code/complete.js)
export const snippetsFor = (fw, lang = 'js', id = 'module') => (fw === 'mocha' ? MOCHA : JASMINE)(lang, `./${id}`);

export const JAVASCRIPT = {
  runtime: fw => (fw === 'mocha' ? 'Mocha' : 'Jasmine'), title: 'JS/TS',
  // What runs the tests, language first: JavaScript's version is the browser's
  label: (v, fw, lang) => `${lang === 'ts' ? `TypeScript ${v.typescript}` : `JavaScript (${v.browser})`} · `
    + (fw === 'mocha' ? `Mocha ${v.mocha} + Chai ${v.chai} + Sinon ${v.sinon}` : `Jasmine ${v.jasmine}`),
  frameworks: [
    { id: 'jasmine', label: 'Jasmine', title: 'Tests with Jasmine' },
    { id: 'mocha', label: 'Mocha', title: 'Tests with Mocha and Chai' }
  ],
  // Each language is written in links by its `link` (share.js)
  langs: [
    { id: 'js', label: 'JavaScript', logo: 'javascript', title: 'JavaScript', link: 'javascript' },
    { id: 'ts', label: 'TypeScript', logo: 'typescript', title: 'TypeScript (types not checked)', link: 'typescript' }
  ],
  codeTitle: lang => (lang === 'ts' ? 'TS source' : 'JS source'),
  files: filesFor,
  highlight: hlJs,
  testsIn: testsInJs,
  consoleClass,
  snippets: snippetsFor,
  scaffold: scaffoldOf,
  scaffoldTitles: fw => ({ test: 'it("…", …)', 'check-equal': fw === 'mocha' ? 'to.equal' : 'toBe',
    'check-true': fw === 'mocha' ? 'to.be.true' : 'toBeTrue', 'check-in': fw === 'mocha' ? 'to.include' : 'toContain',
    'check-close': fw === 'mocha' ? 'to.be.closeTo' : 'toBeCloseTo', error: fw === 'mocha' ? 'to.throw' : 'toThrowError',
    before: 'beforeEach', after: 'afterEach', 'before-all': fw === 'mocha' ? 'before' : 'beforeAll', 'after-all': fw === 'mocha' ? 'after' : 'afterAll',
    parametrize: 'An it per case, in a loop', replace: fw === 'mocha' ? 'sinon.stub' : 'spyOn',
    mock: fw === 'mocha' ? 'sinon.stub()' : 'jasmine.createSpy', called: fw === 'mocha' ? 'sinon.assert.calledWith' : 'toHaveBeenCalledWith', skip: fw === 'mocha' ? 'it.skip' : 'xit' }),
  comment: '//', indent: '  ', opensBlock: /[{[(]\s*(\/\/.*)?$/,
  emptyText: () => 'A test is an it("…", () => { … }) inside a describe("…", () => { … }).',
  worker: (fw, lang) => new Worker(new URL(`./worker.js?fw=${fw}&lang=${lang}`, import.meta.url), { type: 'module' }),
  fresh: true,
  mutation: true,
  // What a mutation can change (code/js/mutate.js), each with an example:
  // [name, before, after]
  operators: [
    ['Relational', 'x < 10', 'x <= 10'],
    ['Equality', 'x === y', 'x !== y'],
    ['Arithmetic', 'a + b', 'a - b'],
    ['Assignment', 'total += n', 'total -= n'],
    ['Logical', 'a && b', 'a || b'],
    ['Negation removed', '!done', 'done'],
    ['Number', 'size = 8', 'size = 9'],
    ['Boolean', 'return true', 'return false'],
    ['Return value', 'return total;', 'return undefined;']
  ],
  // The site modes' four smells, said for Jasmine and Mocha, read here on the
  // page (code/js/smells.js) rather than by the worker
  smells: () => [
    { id: 'unknown-test', name: 'Unknown Test', why: 'Checks nothing. Add an expect.' },
    { id: 'assertion-roulette', name: 'Assertion Roulette', why: 'So many checks that a failing one says little. Keep the checks that say what the test is for.' },
    { id: 'duplication-of-setup', name: 'Duplication of Setup', why: 'Every test starts the same way. Move those lines to beforeEach.' },
    { id: 'general-fixture', name: 'General Fixture', why: 'Keep in beforeEach only what every test uses.' }
  ],
  smellsOf,
  create: true,
  skeleton: skeletonOf,
  nameOf: t => t.name
};
// The examples written for one of its frameworks, as { examples, ids }
Object.assign(JAVASCRIPT, examplesFor(JAVASCRIPT.frameworks.map(f => f.id)));
