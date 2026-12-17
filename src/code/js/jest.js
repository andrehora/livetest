/* ---------- Jest's names, on Jasmine ----------
   Tests written for Jest, as a GitHub repo's often are (code/github.js), use
   a few names Jasmine does not have: test() for it(), a table of cases with
   .each, and toStrictEqual. code/js/worker.js adds them before each Jasmine
   run, so such a file runs as it is written. Nothing else of Jest is here;
   LiveTest's own examples use none of these names. */

// How Jest shows a value in a title: %p and %o pretty, %s as a string
const pretty = v => {
  if (typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'bigint') return `${v}n`;
  if (typeof v === 'function') return `[Function ${v.name || 'anonymous'}]`;
  if (v === undefined || typeof v === 'number' || typeof v === 'boolean' || v === null || typeof v === 'symbol') return String(v);
  try { return JSON.stringify(v); } catch { return String(v); }
};
const plain = v => (typeof v === 'string' ? v : pretty(v));

// A case's title, its row's values put in the title's placeholders, as
// Jest's printf does: %p %s %d %i %f %j %o %O %#, and %% for "%". An object
// row's $name (or $a.b) is its value.
export function eachTitle(title, args, index){
  let i = 0;
  let out = String(title).replace(/%([psdifjoO#%])/g, (m, k) => {
    if (k === '%') return '%';
    if (k === '#') return String(index);
    if (i >= args.length) return m;
    const v = args[i++];
    if (k === 'd' || k === 'f') return String(Number(v));
    if (k === 'i') return String(Math.trunc(Number(v)));
    if (k === 's') return plain(v);
    if (k === 'j') { try { return JSON.stringify(v); } catch { return '[Circular]'; } }
    return pretty(v);
  });
  const [row] = args;
  if (args.length === 1 && row && typeof row === 'object' && !Array.isArray(row)){
    out = out.replace(/\$([\w$]+(?:\.[\w$]+)*)/g, (m, path) => {
      const parts = path.split('.');
      if (!(parts[0] in row)) return m;
      return pretty(parts.reduce((o, k) => o?.[k], row));
    });
  }
  return out;
}

// The arguments of each case: a row of an array of arrays is its values, any
// other row one value; a tagged template's rows are objects named by its heading
export function rowsOf(table, values = []){
  if (Array.isArray(table) && Array.isArray(table.raw)){
    const names = table[0].split('|').map(s => s.trim()).filter(Boolean);
    if (!names.length) return [];
    const rows = [];
    for (let r = 0; r * names.length < values.length; r++)
      rows.push([Object.fromEntries(names.map((n, c) => [n, values[r * names.length + c]]))]);
    return rows;
  }
  if (!Array.isArray(table)) throw new TypeError('.each takes an array of cases, or a table written as a template');
  return table.map(row => (Array.isArray(row) ? row : [row]));
}

// Whether two values Jasmine finds equal are also the same shape, as Jest's
// toStrictEqual asks: the same classes, no key missing on one side and
// undefined on the other, and no hole where the other array has a value
export function sameShape(a, b, seen = new Set()){
  if (a === b || typeof a !== 'object' || typeof b !== 'object' || !a || !b) return true;
  if (seen.has(a)) return true;
  seen.add(a);
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  if (Array.isArray(a)){
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if ((i in a) !== (i in b) || !sameShape(a[i], b[i], seen)) return false;
    return true;
  }
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length || ka.some(k => !Object.prototype.hasOwnProperty.call(b, k))) return false;
  return ka.every(k => sameShape(a[k], b[k], seen));
}

// Jest's names, on the globals Jasmine has just put there (`g`)
export function installJest(g){
  const { it, xit, fit, describe, xdescribe, fdescribe, beforeEach, jasmine } = g;
  if (typeof it !== 'function' || typeof describe !== 'function') return;
  // A case's body gets its row's values, and Jasmine's done when it asks for one more
  const body = (fn, args) => (fn.length > args.length ? done => fn(...args, done) : () => fn(...args));
  const each = (define, wrap) => (table, ...values) => (title, fn, timeout) =>
    rowsOf(table, values).forEach((args, i) => define(eachTitle(title, args, i), wrap(fn, args), timeout));
  const own = (f, extra) => Object.assign((...a) => f(...a), extra);
  g.it = own(it, { each: each(it, body), skip: xit, only: fit, todo: name => xit(name) });
  g.it.skip.each = each(xit, body);
  g.it.only.each = each(fit, body);
  g.test = g.it;
  g.describe = own(describe, { each: each(describe, (fn, args) => () => fn(...args)), skip: xdescribe, only: fdescribe });
  // A matcher is added for each spec, on the suite every other is in
  beforeEach?.(() => jasmine?.addMatchers?.({
    toStrictEqual: util => ({
      compare(actual, expected){
        const pass = util.equals(actual, expected) && sameShape(actual, expected);
        return { pass, message: `Expected ${util.pp(actual)} ${pass ? 'not ' : ''}to strictly equal ${util.pp(expected)}.` };
      }
    })
  }));
}
