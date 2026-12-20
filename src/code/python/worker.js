/* ---------- Python mode's interpreter: Pyodide, unittest and pytest, off the page ----------

   A module worker: Pyodide's classic script no longer loads through
   importScripts, but its ES module imports from the CDN as any module does.
   Running here rather than on the page keeps the app responsive while the
   interpreter downloads, and makes Stop possible: a `while True` cannot be
   interrupted, but the worker running it can be thrown away.

   Messages in: { files, target, framework }: the files to write, the test file
   or one test's id ("test_x.py::Class::test_y") to run, and 'unittest' or
   'pytest' to run it with, and for a Real world example `installed`, the
   installed function the code file is (see installed.py). Messages out: { type: 'status', text },
   { type: 'ready', versions: { python, pytest } }, { type: 'out', line }, { type: 'done', code }
   (0 passed, 1 failed, 5 no tests), { type: 'error', message }, and while the
   tests run: { type: 'collected', tests: [{ id, name, line }] },
   { type: 'start', id }, { type: 'result', id, outcome, ms, message, frames }
   and { type: 'collect-error', message, frames }. A frame is { file, line }
   in one of the files written, deepest last. Lines count from 0.

   With `cover` (the code under test's file name), the run also measures
   which of its lines ran, and ends with { type: 'coverage', file, lines, hit,
   branches }: the lines that hold code, those of them that ran, and for each
   line with branches [line, ways out, ways taken], all counted from 0.     
   With `list` and `src`, only the mutants that code would have (mutate.py).
   With `smells` and `src` (a test file), { type: 'smells', report: { tests,
   items: [{ smell, what, detail, line }] }, example }, or report null when
   it does not parse; `example` is passed back as it was sent.
   With `measure` and `example`, the run's coverage alone, quietly (see measure
   in cover.py): { type: 'measured', example, file, lines, hit, branches }.
   With `mutate`, the same files are mutated instead (see mutate.py):
   { type: 'mutants', mutants: [{ id, line, what, text, after }] } (after:
   the changed node's lines from `line`, as many as it had, with the change), then
   { type: 'mutant', id, outcome, timeout } for each (caught, escaped, or
   unrun when no test runs its line), or { type: 'mutation-refused', reason }
   when the tests do not all pass first, and { type: 'mutation-done' }.     */
import { loadPyodide } from 'https://cdn.jsdelivr.net/pyodide/v314.0.7/full/pyodide.mjs';

const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v314.0.7/full/';

// The Python that runs the jobs, in files beside this one, run in this order
// in one namespace (see runner.py). Fetched while Pyodide loads.
const PARTS = ['runner', 'installed', 'cover', 'flow', 'mutate', 'smells', 'create'];
const sources = Promise.all(PARTS.map(async name => {
  const r = await fetch(new URL(`./${name}.py`, import.meta.url));
  if (!r.ok) throw new Error(`Could not load ${name}.py (${r.status}). Reload the page.`);
  return r.text();
}));
sources.catch(() => {});                           // reported by ready

const say = line => postMessage({ type: 'out', line });
const ready = (async () => {
  postMessage({ type: 'status', text: 'Loading Python…' });
  const py = await loadPyodide({ indexURL: PYODIDE, stdout: () => {}, stderr: () => {} });
  postMessage({ type: 'status', text: 'Loading pytest…' });
  await py.loadPackage('pytest', { messageCallback: () => {}, errorCallback: () => {} });
  py.setStdout({ batched: say });
  py.setStderr({ batched: say });
  py.globals.set('emit', text => postMessage(JSON.parse(text)));
  // Named <runner> and so on: a bare runner.py would be taken, in a traceback, for a file written
  (await sources).forEach((src, i) => py.runPython(src, { filename: `<${PARTS[i]}>` }));
  postMessage({ type: 'ready', versions: {
    python: py.runPython('import sys; sys.version.split()[0]'),
    pytest: py.runPython('import pytest; pytest.__version__')
  } });
  // A package an example imports, such as requests, is fetched the first time
  const load = src => py.loadPackagesFromImports(src, { messageCallback: () => {}, errorCallback: () => {} });
  return { load, toPy: o => py.toPy(o), view: py.globals.get('view'), run: py.globals.get('run'), mutate: py.globals.get('mutate'), list: py.globals.get('list_mutants'), smells: py.globals.get('list_smells'), brief: py.globals.get('brief'), measure: py.globals.get('measure'), check: py.globals.get('check') };
})();
ready.catch(e => postMessage({ type: 'error', message: String(e?.message || e) }));

onmessage = async ({ data }) => {
  let py;
  try { py = await ready; } catch { return; }      // already reported
  // The files as a dict for Python, let go of when the job is done
  const files = data.files && py.toPy(data.files);
  try {
    if (data.files){
      await py.load(Object.values(data.files).join('\n'));
      py.view(data.installed ?? undefined, data.cover ?? undefined);
    }
    if (data.list) py.list(data.src);
    else if (data.brief) py.brief(files, data.cover, data.target, data.original, data.framework);
    else if (data.smells) py.smells(data.src, data.example ?? undefined);
    else if (data.measure) py.measure(files, data.target, data.framework, data.cover, data.example);
    else if (data.check) py.check(files, data.target, data.framework, data.example);
    else if (data.mutate){
      py.mutate(files, data.target, data.framework, data.cover, data.only ?? undefined);   // undefined is None; null is not
      postMessage({ type: 'mutation-done' });
    } else postMessage({ type: 'done', code: py.run(files, data.target, data.framework, data.cover) });
  } catch (e){ postMessage({ type: 'error', message: String(e?.message || e) }); }
  finally { files?.destroy(); }
};
