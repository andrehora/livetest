// JS/TS tokens: a bracket's partner, what is at its own depth, and a block's
// statements. The tokenizer itself is read in jscover.test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './env.mjs';

const { tokenize, close, atTop, statements, opens, shuts } = await load('src/code/js/tokens.js');
const values = (toks, ids) => ids.map(i => toks[i].value);

test('a bracket\'s partner is found by counting, and one that never closes has none', () => {
  const toks = tokenize('f(a, [b, { c }]) + g(');
  assert.equal(toks[close(toks, 1)].value, ')');
  assert.equal(close(toks, 1), 11);
  assert.equal(close(toks, toks.length - 1), -1);
});

test('what is at its own depth steps over a bracket and all it holds', () => {
  const toks = tokenize('a; f(b; c); d');
  assert.deepEqual(values(toks, atTop(toks)), ['a', ';', 'f', '(', ';', 'd']);
  assert.deepEqual(values(toks, atTop(toks, 2, 4)), ['f', '(']);
});

test('statements are cut at ; and at a line that ends one, and an else stays with its if', () => {
  const text = st => st.map(t => t.value).join(' ');
  assert.deepEqual(statements(tokenize('a = 1;\nb = f(\n  2)\nif (x) y();\nelse z();\n')).map(text),
    ['a = 1 ;', 'b = f ( 2 )', 'if ( x ) y ( ) ; else z ( ) ;']);
  assert.equal(statements(tokenize('f(')), null);
});

const kinds = src => tokenize(src).map(t => [t.type, t.value]);
const text = st => st.map(t => t.value).join(' ');

test('every operator of more than one character is one token', () => {
  for (const op of ['>>>=', '...', '===', '!==', '**=', '<<=', '>>=', '>>>', '?.', '??=', '&&=', '||=', '=>', '==', '!=', '<=', '>=',
    '&&', '||', '??', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '**', '<<', '>>'])
    assert.deepEqual(kinds(`a ${op} b`)[1], ['punct', op], op);
});

test('a slash after a keyword that takes a value starts a regular expression', () => {
  for (const kw of ['return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'instanceof', 'yield', 'await'])
    assert.deepEqual(kinds(`${kw} /a/g`), [['name', kw], ['regex', '/a/g']], kw);
});

test('a slash after a name, a number or a closing bracket divides', () => {
  for (const src of ['a / b / c', '(a) / b / c', 'a[0] / 2', '{} / 2', '1 / 2'])
    assert.deepEqual(tokenize(src).filter(t => t.value === '/').map(t => t.type), src.split(' / ').slice(1).map(() => 'punct'), src);
});

test('a regular expression keeps its escapes, a slash in a class and its flags, and ends with the file', () => {
  assert.deepEqual(kinds('x = /a\\/b/')[2], ['regex', '/a\\/b/']);
  assert.deepEqual(kinds('x = /[/]/g')[2], ['regex', '/[/]/g']);
  assert.deepEqual(kinds('x = /a/gi')[2], ['regex', '/a/gi']);
  assert.deepEqual(kinds('= /abc'), [['punct', '='], ['regex', '/abc']]);
});

test('a string keeps an escaped quote, and one never closed ends with the file', () => {
  assert.deepEqual(kinds('"a\\"b" c'), [['str', '"a\\"b"'], ['name', 'c']]);
  assert.deepEqual(kinds("'a\\'b' c"), [['str', "'a\\'b'"], ['name', 'c']]);
  assert.deepEqual(kinds('"abc'), [['str', '"abc']]);
});

test('a template is one token, whatever its ${…} holds', () => {
  for (const tmpl of ['`a\\`b`', '`$a`', '`${ "`" }`', '`${ {a: "`"}.a }`', "`${ '}' }`", '`${ `}` }`'])
    assert.deepEqual(kinds(`${tmpl} + x`), [['tmpl', tmpl], ['punct', '+'], ['name', 'x']], tmpl);
  assert.deepEqual(kinds('`abc'), [['tmpl', '`abc']]);
});

test('a template over lines ends on its last line, and the next token is on it', () => {
  const [tmpl, x] = tokenize('`a\nb` x');
  assert.deepEqual([tmpl.line, tmpl.end, x.line], [0, 1, 1]);
});

test('comments are skipped, a block comment counts its lines, and either may end the file', () => {
  assert.deepEqual(tokenize('a // b / c\nd').map(t => [t.value, t.line]), [['a', 0], ['d', 1]]);
  assert.deepEqual(kinds('a // end'), [['name', 'a']]);
  assert.deepEqual(tokenize('/* a\nb */ c').map(t => [t.value, t.line]), [['c', 1]]);
  assert.deepEqual(kinds('/* abc'), []);
  assert.deepEqual(kinds('/*/ x */ y'), [['name', 'y']]);
});

test('numbers are whole, decimal, starting with a point or hex; names may hold $, # and letters past ASCII', () => {
  assert.deepEqual(kinds('12 .5 1.5 0x1F'), [['num', '12'], ['num', '.5'], ['num', '1.5'], ['num', '0x1F']]);
  assert.deepEqual(kinds('#p $e café'), [['name', '#p'], ['name', '$e'], ['name', 'café']]);
});

test('a missing token is neither an opening nor a closing', () => {
  assert.equal(opens(undefined), false);
  assert.equal(shuts(undefined), false);
});

test('what is at its own depth stops at an opening that never closes', () => {
  assert.deepEqual(atTop(tokenize('a f( b')), [0, 1, 2]);
});

test('a line that starts with . ? or a closing bracket carries the statement on', () => {
  assert.deepEqual(statements(tokenize('a\n.b()\nc')).map(text), ['a . b ( )', 'c']);
  assert.deepEqual(statements(tokenize('x\n? 1 : 2')).map(text), ['x ? 1 : 2']);
});

test('a do keeps its while, and a try its catch and finally', () => {
  assert.deepEqual(statements(tokenize('do {\n} while (x)\ny')).map(text), ['do { } while ( x )', 'y']);
  assert.deepEqual(statements(tokenize('do x(); while (y);')).map(text), ['do x ( ) ; while ( y ) ;']);
  assert.deepEqual(statements(tokenize('a\nwhile (x) y')).map(text), ['a', 'while ( x ) y']);
  assert.deepEqual(statements(tokenize('try { a }\ncatch (e) { b }\nfinally { c }\nd')).map(text), ['try { a } catch ( e ) { b } finally { c }', 'd']);
});

test('a line ending in a keyword that takes a value, or an operator, carries on; one ending in ++ does not', () => {
  for (const kw of ['return', 'new', 'typeof', 'await', 'const', 'let', 'var'])
    assert.equal(statements(tokenize(`${kw}\nx`)).length, 1, kw);
  assert.deepEqual(statements(tokenize('a +\nb')).map(text), ['a + b']);
  assert.deepEqual(statements(tokenize('a++\nb')).map(text), ['a ++', 'b']);
  assert.deepEqual(statements(tokenize('a--\nb')).map(text), ['a --', 'b']);
  assert.deepEqual(statements(tokenize('a\nb')).map(text), ['a', 'b']);
});

test('inside ${…}, a brace opens another level and a quote of either kind hides a backquote', () => {
  for (const tmpl of ['`${ {a: 1}["`"] }`', "`${ '`' }`"])
    assert.deepEqual(kinds(`${tmpl} + x`), [['tmpl', tmpl], ['punct', '+'], ['name', 'x']], tmpl);
});

test('a comment right after a name leaves the name, and a class ends at its ]', () => {
  assert.deepEqual(kinds('a// c'), [['name', 'a']]);
  assert.deepEqual(kinds('x = /[a]/ + 2'), [['name', 'x'], ['punct', '='], ['regex', '/[a]/'], ['punct', '+'], ['num', '2']]);
});

test('a line ending in ] ends its statement, and a number starting with a point starts one', () => {
  assert.deepEqual(statements(tokenize('a[0]\nb')).map(text), ['a [ 0 ]', 'b']);
  assert.deepEqual(statements(tokenize('a\n.5')).map(text), ['a', '.5']);
});
