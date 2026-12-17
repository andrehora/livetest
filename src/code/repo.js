/* ---------- A GitHub repo as unit examples: the string work ----------
   code/github.js fetches a repo's file list and its files; this reads them.
   A test file and its code pair by name: test_<app>.py with <app>.py, and
   <app>.test.js or <app>.spec.js with <app>.js (.ts alike). A test file with
   no code file is left out. The examples are the pairs, named after the test
   file's path. Once fetched, the test file's imports of the code are pointed
   at the code beside it, as the runners have them both in one folder.     */

// "owner/name", as typed ("pallets/flask/") or as any github.com link to the
// repo or a page of it ("https://github.com/pallets/flask/tree/main/src");
// null when it is neither
export function parseRepo(text){
  const t = String(text || '').trim();
  const m = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i.exec(t)
    || /^([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(t);
  return m && !/^\.+$/.test(m[1]) && !/^\.+$/.test(m[2]) ? `${m[1]}/${m[2]}` : null;
}

// What a pair's example is called by: the repo and the test file's path
export const githubId = (repo, tests) => `github:${repo}:${tests}`;
export const isGithubId = id => typeof id === 'string' && id.startsWith('github:');
// The repo a GitHub example's id names
export const repoOfId = id => (isGithubId(id) ? id.slice(7, id.indexOf(':', 7)) : null);

// Folders whose files are never a pair's: installed, built or bundled code
const SKIP = /(^|\/)(node_modules|dist|build|vendor|site-packages|\.[^/]+)\//;
const PY_TEST = /(?:^|\/)test_(\w+)\.py$/;
const JS_TEST = /(?:^|\/)([\w-]+(?:\.[\w-]+)*)\.(test|spec)\.(js|ts)$/;
const dir = p => p.slice(0, p.lastIndexOf('/') + 1);
const base = p => p.slice(p.lastIndexOf('/') + 1);
// How many folders two paths start with in common
const shared = (a, b) => {
  const x = dir(a).split('/'), y = dir(b).split('/');
  let n = 0;
  while (n < x.length - 1 && x[n] === y[n]) n++;
  return n;
};

// Every pair in a repo's paths, by test file path: { lang, code, tests }, lang
// 'python', 'js' or 'ts'. Of two code files with the name, the one nearer the
// test file is the pair's.
export function pairFiles(paths){
  const files = paths.filter(p => !SKIP.test(p) && !/\.min\.js$/.test(p));
  const byName = new Map();
  for (const p of files){
    const n = base(p);
    if (!byName.has(n)) byName.set(n, []);
    byName.get(n).push(p);
  }
  const pairs = [];
  for (const tests of files){
    let lang, name;
    const py = PY_TEST.exec(tests), js = !py && JS_TEST.exec(tests);
    if (py){ lang = 'python'; name = `${py[1]}.py`; }
    else if (js){ lang = js[3]; name = `${js[1]}.${js[3]}`; }
    else continue;
    const code = (byName.get(name) || []).filter(p => p !== tests)
      .sort((a, b) => shared(b, tests) - shared(a, tests) || a.length - b.length || (a < b ? -1 : 1))[0];
    if (code) pairs.push({ lang, code, tests });
  }
  return pairs.sort((a, b) => (a.tests < b.tests ? -1 : 1));
}

// The framework a test file is written for, by what it uses: a TestCase is
// unittest's (and runs on pytest too), anything else pytest's; Chai, Sinon or
// Node's assert make Mocha, Jasmine's own calls and matchers Jasmine. Either
// suffix runs on either runner, so a JS/TS file that says neither opens on Jasmine.
export function detectFramework(text, lang){
  if (lang === 'python') return /\bTestCase\b/.test(text) ? 'unittest' : 'pytest';
  if (/(?:require\(\s*|from\s+)['"](?:node:)?(?:chai|sinon|assert)(?:\/[\w]+)?['"]/.test(text)) return 'mocha';
  return 'jasmine';
}

const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A test file's imports of the code, pointed at the code beside it. Python: a
// dotted name the code's path ends with ("pkg.app" for src/pkg/app.py), or a
// relative one, becomes the module ("app"). JS/TS: a relative path that
// reaches the code from the test file becomes "./app". Other imports stay.
export function rewriteImports(text, { lang, code, tests }){
  return lang === 'python' ? rewritePython(text, code) : rewriteJs(text, code, tests);
}

function rewritePython(text, code){
  const parts = code.replace(/\.py$/, '').split('/'), mod = parts.at(-1);
  // The dotted names that are the code: "app", "pkg.app", "src.pkg.app", …
  const names = new Set(parts.map((_, i) => parts.slice(i).join('.')));
  const isCode = n => names.has(n) || names.has(n.replace(/^\.+/, ''));
  // The package the code is in, as an import names it: "pkg" for "from pkg import app"
  const isPackage = n => n === '.' || names.has(`${n.replace(/^\.+/, '')}.${mod}`) || /^\.+$/.test(n);
  const dotted = new Set();
  const out = text.split('\n').map(line => {
    let m = /^(\s*)from\s+(\.*[\w.]*)\s+import\s+(.*)$/.exec(line);
    if (m && isCode(m[2]) && m[2] !== mod) return `${m[1]}from ${mod} import ${m[3]}`;
    // "from pkg import app" (and "as a"), the module alone
    if (m && isPackage(m[2])){
      const only = new RegExp(`^${mod}(\\s+as\\s+\\w+)?\\s*(#.*)?$`).exec(m[3].trim());
      if (only) return `${m[1]}import ${mod}${only[1] || ''}`;
    }
    m = /^(\s*)import\s+([\w.]+)(\s+as\s+\w+)?\s*(#.*)?$/.exec(line);
    if (m && m[2] !== mod && names.has(m[2])){
      if (!m[3]) dotted.add(m[2]);
      return `${m[1]}import ${mod}${m[3] || ''}`;
    }
    return line;
  }).join('\n');
  // "import pkg.app" is used as pkg.app.f(): now app.f()
  return [...dotted].reduce((t, n) => t.replace(new RegExp(`(?<![\\w.])${escRe(n)}(?=\\.)`, 'g'), mod), out);
}

// "a/b/../c" as "a/c"
function normalize(path){
  const out = [];
  for (const s of path.split('/')){
    if (s === '..') out.pop();
    else if (s && s !== '.') out.push(s);
  }
  return out.join('/');
}
function rewriteJs(text, code, tests){
  const target = code.replace(/\.(js|ts)$/, ''), local = `./${base(target)}`;
  const reaches = spec => {
    const p = normalize(dir(tests) + spec);
    return p === target || p === code || p === `${target}.js` || p === `${target}/index`;
  };
  const fix = (all, q, spec) => (spec.startsWith('.') && reaches(spec) ? all.replace(`${q}${spec}${q}`, `${q}${local}${q}`) : all);
  return text
    .replace(/\brequire\(\s*(['"])([^'"]+)\1\s*\)/g, fix)
    .replace(/\bfrom\s+(['"])([^'"]+)\1/g, fix)
    .replace(/\bimport\s+(['"])([^'"]+)\1/g, fix);
}
