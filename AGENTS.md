# AGENTS.md

**LiveTest** teaches testing in the browser.
- **E2E:** YAML tests run live against example sites; export to Playwright and Cypress.
- **Unit:** Python (pytest/unittest) or JS/TS (Jasmine/Mocha) against a small module.
- **Graders:** Mutation, Smells, Create.
- **Practice:** lessons, each an example's idea on new code, opened with the Practice tab, last in its Python example's Results panel; Python and pytest for now.

Buildless ES modules. Serve with `npm run serve` (http://localhost:4173).

## Checks

```sh
npm install && npx playwright install chromium   # once
npm run test:unit                    # fast, jsdom
npm run test:e2e                     # must be green
npm run lint && npm run lint:css     # must be clean
```

- Pure logic → `tests/unit/`. Needs a browser → `tests/e2e/`. Never both.
- Unit: import with `await load(...)` (`tests/unit/env.mjs`). No layout; call `flushFrames()` for rAF.
- Layout change → take a screenshot. The desktop page never scrolls.
- New action, exporter rule, smell or example → add a test.
- The API examples' services answer the e2e tests from `tests/e2e/apis.har` (`openApp`); a request not in it fails at once. New or changed API example → record again: `LIVETEST_RECORD_APIS=1 npx playwright test python.spec.js -g "mutations run on every example"`.
- The e2e tests download Pyodide and TypeScript once, then serve them from `node_modules/.cache/livetest-cdn` (`openApp`). New version in `src/code/` → fetched on the next run; delete the folder to fetch again.

## Layout

```
src/            Shared shell (main, modes, state, share, layout, …)
src/html/       E2E mode
src/code/       Unit modes; python/ and js/ hold each profile and worker
examples/html/  One site per folder + examples.js manifest
examples/python/, examples/javascript/, examples/code.js   Unit examples
examples/practice/python/, examples/practice.js              Practice lessons
tests/          unit/, e2e/, server.mjs
vendor/         Libraries the app serves itself; written by update.mjs
```

A module lives in its mode's folder; shared ones in `src/`. Drop the folder prefix from names.

## Module rules

- Only `main.js` boots. Others never call across modules at load time. The exception is `theme-boot.js`, a classic script in `<head>` that sets the stored theme before the first paint, and gives a copy of LiveTest framed by itself its own in-memory storage.
- Shared state in `state.js` (`code/core.js` for unit modes), changed via setters.
- Unimported modules never run.
- Modules talk via `livetest:*` events.
- Tests use `window.livetest`, not module internals.
- No new CDNs, frameworks or build step unless asked.
- Libraries are served from `vendor/`, pinned in `package.json`. To upgrade: `npm install <pkg>@<version> --save-exact`, `npm run vendor`, run the tests. Only Pyodide and TypeScript come from CDNs.
- Relative paths only (GitHub Pages subfolder). Inline images only (CSP).

## YAML format

```yaml
beforeEach:
  - fill: { label: Email, value: ana@example.test }

test: Shows the dashboard
steps:
  - click: { role: button, name: Log in }
  - expectText: Welcome back
    timeout: 8000
```

- Only `beforeEach` and `failOnPageErrors` before the first `test:`.
- Each test starts fresh at `/`. No navigation step.
- Targets: `{ role, name }`, `{ label }`, `{ placeholder }`, `{ text }`, or a string.
- Values and `timeout:` go inside the braces. Default timeout 4s. `${unique}` changes per run.
- Actions: `click`, `fill`, `select`, `check`, `uncheck`, `wait`, `expectText`, `expectNoText`, `expectNumber`, `expectVisible`.

**New action:** `ACTIONS` (`html/actions.js`), `normalizeStep` + `ASSERTIONS` (`html/parse.js`), `describeStepBase` (`html/find.js`), `toPlaywright` + `toCypress` (`html/exports.js`), `KINDS` (`html/complete.js`), and one example using it.

**Exports:** no comments; match the runner. Update both together.

## Examples

**E2E site:**
- `examples/html/<id>/index.html` (loads `../hooks.js`, `../site.css`, sets `--accent`).
- `tests.yaml` with 2–5 tests.
- A manifest line in `examples/html/examples.js`.
- Ports, order and accents are pinned in `examples.test.mjs`.
- Plain, accessible HTML: real labels and buttons. Deterministic.
- Each `bugs.js` `find` matches exactly once.
- Categories are one word naming a kind of app, max 16, each with an icon. **Flaky** comes after them, the only random site. **LiveTest** is last.

**LiveTest site** (category LiveTest, last): one per feature of LiveTest, not per example. Its `page` is the app opened at a hash (`index.html#python#pytest#counter`), its host the app's (`localhost:4173`), and its folder holds only `tests.yaml`. The copy in the frame keeps its storage in memory (`theme-boot.js`). The menu's Test LiveTest opens the first one, Navigation, which only clicks around (no runs) and may have up to 10 tests.

**Unit example:**
- Same tests, same names, in every framework (and language for JS/TS), all passing.
- Python and JS/TS stay aligned: same examples, branches, mutations and smells (`align.spec.js`).
- Add a row in `examples/code.js`.
- `dice`, `upload`, `happy-hour` and `delivery` are flaky on purpose (`{ flaky: true }`).

**Real world example:**
- One function of a package Pyodide ships, and that project's own tests: only the ones named, with the imports they use, otherwise unchanged.
- `<module>.py` is the function unindented, copied from the version Pyodide ships (rich 14.3.3, attrs 26.1.0, CPython 3.14.2); a long docstring may go. The tests import the package.
- Or a few of the module's functions and statements: `"module:main,other"`, main first. The file keeps the module's order, each part at the left edge after a blank line.
- A row in `examples/sources.js`: GitHub permalinks to the upstream lines, at the release's commit, one for the code and one per block of tests. The panels' file names link to them.
- Manifest row: `installed("module:Class.function")` for pytest, `stdlib(...)` for unittest. One framework, Python only.
- The worker splices the code into the installed file (stdlib: a copy in `/installed`), so edits run. No Mutation or Create.
- Not from a frozen module (`posixpath`) or a stdlib package (`html`): the copy would never run, or would hide the package's other modules.

**GitHub repo** (unit modes only; `code/github.js`, `code/repo.js`):
- The bar's Open, with no repo open, takes `owner/name`; the picker then lists the pairs of every repo open, in every language. Choosing one switches to its language and framework; the setup chip is locked meanwhile. Its pairs are `<app>.py` + `test_<app>.py`, and `<app>.js|ts` + `<app>.test|spec.js|ts`; an unpaired test file is skipped.
- Each pair is an example in a group named after the repo, shown as its test file's path, and linked as `#python#pytest#github:owner/repo:tests/test_app.py`.
- The framework comes from the test file's contents, not its suffix. Its imports of the code are pointed at the flat file beside it.
- The picker sorts a repo's pairs by Name (test file name, then path) or Tests (most first).
- Kept for the tab's session only (`:github`), and not in All examples.

**Saved file** (unit modes only; `code/saved.js`):
- New's Save, beside the picker, names the code and tests on screen; they become a saved file, linked as `#python#pytest#saved:bank`.
- New's picker lists only the saved files, in the language on screen. Its New file starts another, blank. New is a source, as Examples: it goes back to the file last shown there.
- Kept in its language and framework, with New's file names. Every edit is stored as you type; Delete (its button) asks first.
- Export (top bar, beside Delete; on a GitHub pair too, with the pair's file names) copies a link with its name, code and tests, compressed (`#python#pytest#saved:bank#<data>`), built only on the click. Opening it saves the file there (same code and tests: the same file; a taken name: "Bank 2"), then shows the short link.
- Not in All examples, and not in Create.

**Practice lesson:**
- Same idea as its example, different code. Small: one idea, no nested functions, no comments in the code.
- `examples/practice/python/<id>/`: `<module>.py`, `pytest/test_<module>.py` (the start: the imports, and none, one or a few tests), `pytest/answer.py`. A lesson about a bug in the code says `answer: "code"` and ships the fixed code as `answer.py` beside `<module>.py`.
- A row in `examples/practice.js`: `[id, example, { goals, tools }]`, in its example's order. One lesson per example. The id is no example's or site's.
- Goals unlock the answer; every lesson has `pass` and `lines`, but a lesson whose answer leaves code unrun on purpose (a real service) says `lines: false`. Add the one the idea asks for, worded for any framework; how each framework writes it goes in the profile (`parametrizedIn`, `raisesIn`, …).
- Tools are what the panels show beyond the default (Lesson, Results, Output, line coverage, Repeat, Open large). Name one only if the lesson is about it.
- New goal: `GOALS` (`examples/practice.js` and `src/code/practice.js`), its finder in `src/code/python/python.js`. New tool: `TOOLS`, a `data-tool` element or a `shows('<tool>')` check.
- The start must not meet the lesson's goal; the answer must (`practice.test.mjs`). Add an e2e test in `practice.spec.js`.

Some example tests are smelly on purpose, with no comment saying so (`smells.test.mjs`). A smell stays silent when unsure.

## UI

- Colours: grey = running, green = pass, red = fail, yellow = current line, blue = controls only.
- Scores: green 100%, warn from 60%, red below. Never colour alone.
- Every colour three times: light, `prefers-color-scheme: dark`, `[data-theme="dark"]`.
- Use the `:root` size tokens, never literal sizes.
- Copy: sentence case. Errors say how to fix. Tooltips are a few words.
- Accessible: focus rings, labels, ARIA states, keyboard, reduced motion.
- No `scrollIntoView` in the iframe; use `scrollWithinFrame`.
- Hash: sites are mode then site (`#e2e#login`, the first site left out). Unit is every part: language (the profile's `link`) and side, framework, example (`#python#pytest#stack`, `#typescript-create#mocha#stack`, `#python-practice#pytest#username`). Home is `/`, Python.
- The bar, in Unit: Examples | New | Open… (where the code comes from), the language and framework, then the example picker.
- Create, Mutation and Smells are Results tabs; Create is a mode. Practice is the last tab, and opens the example's lesson.
- No Stop button: Run tests becomes Stop; Esc stops.
- The picker shows each example's last whole run, green ✓ or red ✕, as for sites; a lesson passes when its goals are met.
- The YAML editor refuses paste and drop. Code editors allow both.
- A hash, not a query; no old link shapes.

## Storage

- Keys: `live-test-runner` and `:create`, `:history`, `:status`, `:site-keys`, `:progress`, `:saved`, `:layout`, `:theme`; and `:github` in sessionStorage.
- `:github` holds the GitHub repos opened this session and the files fetched (`code/github.js`), so a reload keeps them.
- `:progress` holds only each code example's and lesson's last run, pass or fail (`code/progress.js`), never a score.
- Always `try/catch`.
- `:saved` holds the files saved from New (`code/saved.js`), their code and tests.
- Never store the catalog, scores, mutation results, edited markup or code edits, except a saved file's.
- Reset clears all keys except layout, theme and mode: saved files too.

## Limits

Same-origin only. Synthetic events. No uploads, downloads, tabs or native dialogs. Exports are syntax-checked, not run.
