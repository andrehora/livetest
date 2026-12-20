// JS/TS mutations, made on tokens: what code/js/worker.js runs each test file on in
// Create's check. That a check really runs them is javascript.spec.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './env.mjs';

const { mutantsOf, MAX_MUTANTS } = await load('src/code/js/mutate.js');
const whats = src => mutantsOf(src).map(([m]) => m.what);

test('comparisons, arithmetic, && and ||, numbers, true and false, ! and returns are changed', () => {
  assert.deepEqual(whats('if (a < b && !c) x = n * 2;\n'), ['< → <=', '&& → ||', '! removed', '* → /', '2 → 3']);
  assert.deepEqual(whats('const on = true;\nreturn a === b;\n'), ['true → false', 'returns undefined', '=== → !==']);
  assert.deepEqual(whats('total += price;\n'), ['+= → -=']);
});

test('each mutant is its line as changed, and the file with only that line changed', () => {
  const src = 'function f(a, b) {\n  return a + b;\n}\n';
  const [[meta, mutated]] = mutantsOf(src).filter(([m]) => m.what === '+ → -');
  assert.deepEqual(meta, { id: 1, line: 1, what: '+ → -', text: 'return a + b;', after: '  return a - b;' });
  assert.equal(mutated, 'function f(a, b) {\n  return a - b;\n}\n');
});

test('a generic, a sign, a template, a string and the imports and exports are left alone', () => {
  assert.deepEqual(whats('const xs: Array<number> = [];\n'), []);
  assert.deepEqual(whats('let n = -x;\n'), []);
  assert.deepEqual(whats('const s = `${a + b} < 2`;\nconst t = "a < b";\n'), []);
  assert.deepEqual(whats('const { add } = require("./calc");\nimport { a } from "./a";\nmodule.exports = { add: 1 };\nexport { a };\n'), []);
});

test('returning undefined is not changed to returning undefined, nor a return with no value or over lines', () => {
  assert.deepEqual(whats('return undefined;\nreturn;\n'), []);
  assert.deepEqual(whats('return (\n  a\n);\n'), []);
});

test('the same change twice is one mutant, and there are at most MAX_MUTANTS', () => {
  assert.equal(mutantsOf('x = 1 + 1;\n').filter(([m]) => m.what === '1 → 2').length, 2, 'two places, two files');
  assert.equal(mutantsOf('x = [' + Array.from({ length: 100 }, (_, i) => i).join(', ') + '];\n').length, MAX_MUTANTS);
});

test('a file that does not tokenize has no mutants', () => {
  assert.deepEqual(mutantsOf(''), []);
});

const changes = src => mutantsOf(src).map(([m]) => [m.what, m.after]);

test('every operator is swapped for its pair, written back into its line', () => {
  const pairs = [['<', '<='], ['<=', '<'], ['>', '>='], ['>=', '>'], ['===', '!=='], ['!==', '==='], ['==', '!='], ['!=', '=='],
    ['+', '-'], ['-', '+'], ['*', '/'], ['/', '*'], ['%', '*'], ['&&', '||'], ['||', '&&']];
  for (const [op, swap] of pairs) assert.deepEqual(changes(`x = a ${op} b;`), [[`${op} → ${swap}`, `x = a ${swap} b;`]], op);
  for (const [op, swap] of [['+=', '-='], ['-=', '+='], ['*=', '/='], ['/=', '*=']])
    assert.deepEqual(changes(`x ${op} b;`), [[`${op} → ${swap}`, `x ${swap} b;`]], op);
});

test('< and > and arithmetic need a space on both sides; the other operators do not', () => {
  assert.deepEqual(changes('a<b; a<=b; a===b; a&&b;').map(([w]) => w), ['<= → <', '=== → !==', '&& → ||']);
  assert.deepEqual(changes('x = a <b;'), []);
  for (const op of ['>', '+', '-', '*', '/', '%']) assert.deepEqual(changes(`x = a${op}b;`), [], op);
});

test('an import, export or require line is left alone however it is spaced, and only such a line', () => {
  for (const line of ['  import x from "./a"; let y = 1;', 'export{ a }; let n = 1;', 'export { a }; let n = 1;',
    'export default { n: 1 };', 'export default{ n: 1 };', 'const ab = require("./a", 1);', 'const ab =require("./a", 1);'])
    assert.deepEqual(changes(line), [], line);
  assert.deepEqual(changes('let n = 1; // import it'), [['1 → 2', 'let n = 2; // import it']]);
});

test('a ! is removed only when what it negates is on its line', () => {
  assert.deepEqual(changes('if (!a) x = 41;'), [['! removed', 'if (a) x = 41;'], ['41 → 42', 'if (!a) x = 42;']]);
  assert.deepEqual(changes('x = !\n  y;'), []);
  assert.deepEqual(changes('x = !'), []);
  assert.deepEqual(changes('x =\n!y;'), [['! removed', 'y;']]);
});

test('only a whole number is made one more', () => {
  assert.deepEqual(changes('x = 1.5;'), []);
  assert.deepEqual(changes('x = 1e3;\ny = 0x10;'), []);
});

test('false becomes true, at the start of a file too, but a property named true is left alone', () => {
  assert.deepEqual(changes('x = false;'), [['false → true', 'x = true;']]);
  assert.deepEqual(changes('true;'), [['true → false', 'false;']]);
  assert.deepEqual(changes('x = a.true;'), []);
  assert.deepEqual(changes('x = true.valueOf();'), [['true → false', 'x = false.valueOf();']]);
});

test('a returned value is replaced up to its ;, brackets and all', () => {
  assert.deepEqual(changes('return f(a, b);'), [['returns undefined', 'return undefined;']]);
  assert.deepEqual(changes('return x;'), [['returns undefined', 'return undefined;']]);
  assert.deepEqual(changes('return a + undefined;').map(([w]) => w), ['returns undefined', '+ → -']);
});

test('a return with no ; on its line, an unclosed bracket or a closing brace before the ; is not replaced', () => {
  assert.deepEqual(changes('return a'), []);
  assert.deepEqual(changes('return a\nb;'), []);
  assert.deepEqual(changes('return f(a;'), []);
  assert.deepEqual(changes('f(() => { return a });'), []);
});

test('two changes that make the same file are one mutant', () => {
  assert.deepEqual(changes('y = !!x;'), [['! removed', 'y = !x;']]);
});
