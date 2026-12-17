// Jest's names on Jasmine (code/js/jest.js): a case's title from its row, the
// rows of a table, and what toStrictEqual adds to toEqual. That a Jest file
// then runs on Jasmine is what github.spec drives in a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './env.mjs';

const { eachTitle, installJest, rowsOf, sameShape } = await load('src/code/js/jest.js');

test('a case is titled by its row, as Jest prints it', () => {
  assert.equal(eachTitle('Check if %i is a power of 2', [4.7, true], 0), 'Check if 4 is a power of 2');
  assert.equal(eachTitle('%s and %p', ['a', 'a'], 0), 'a and "a"');
  assert.equal(eachTitle('%d, %f, %j', [3, 1.5, { a: 1 }], 0), '3, 1.5, {"a":1}');
  assert.equal(eachTitle('case %# of %p', [[1, 2]], 2), 'case 2 of [1,2]');
  assert.equal(eachTitle('100%% for %s', ['x'], 0), '100% for x');
  assert.equal(eachTitle('input %n', [3], 0), 'input %n');
  assert.equal(eachTitle('%s %s', ['one'], 0), 'one %s');
});

test('an object row names its values with $', () => {
  assert.equal(eachTitle('$a plus $b is $sum.value', [{ a: 1, b: 2, sum: { value: 3 } }], 0), '1 plus 2 is 3');
  assert.equal(eachTitle('$missing stays', [{ a: 1 }], 0), '$missing stays');
});

test('a row of an array of arrays is its values; any other row is one value', () => {
  assert.deepEqual(rowsOf([[0, false], [1, true]]), [[0, false], [1, true]]);
  assert.deepEqual(rowsOf([1, 'two', { a: 3 }]), [[1], ['two'], [{ a: 3 }]]);
});

test('a template table is rows of objects named by its heading', () => {
  const table = Object.assign(['a | b | expected\n  ', ' | ', ' | ', '\n  ', ' | ', ' | ', ''], { raw: [] });
  assert.deepEqual(rowsOf(table, [1, 1, 2, 2, 3, 5]), [[{ a: 1, b: 1, expected: 2 }], [{ a: 2, b: 3, expected: 5 }]]);
});

test('toStrictEqual also asks for the same classes, keys and holes', () => {
  class Point { constructor(x){ this.x = x; } }
  assert.ok(sameShape({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }));
  assert.ok(!sameShape(new Point(1), { x: 1 }));
  assert.ok(!sameShape({ a: undefined, b: 2 }, { b: 2 }));
  assert.ok(!sameShape([, 1], [undefined, 1]));     // eslint-disable-line no-sparse-arrays
  const loop = { a: 1 }; loop.self = loop;
  assert.ok(sameShape(loop, loop));
});

test('test, .each, skip and only are added on Jasmine\'s globals', () => {
  const calls = [], hooks = [];
  const g = {
    it: (n, f) => calls.push(['it', n, f]), xit: (n, f) => calls.push(['xit', n, f]), fit: (n, f) => calls.push(['fit', n, f]),
    describe: (n, f) => calls.push(['describe', n, f]), xdescribe: () => {}, fdescribe: () => {},
    beforeEach: f => hooks.push(f), jasmine: { addMatchers: m => hooks.push(m) }
  };
  installJest(g);
  g.test('plain', () => {});
  g.it.each([[1, 2], [3, 4]])('%i then %i', (a, b) => a + b);
  g.test.skip('later', () => {});
  g.describe.each([1])('group %i', n => n);
  assert.deepEqual(calls.map(([k, n]) => [k, n]), [['it', 'plain'], ['it', '1 then 2'], ['it', '3 then 4'], ['xit', 'later'], ['describe', 'group 1']]);
  assert.equal(calls[1][2](), 3);                        // the case's body gets its row
  assert.equal(calls[4][2](), 1);
  assert.equal(hooks.length, 1);                         // toStrictEqual, added before each spec
});
