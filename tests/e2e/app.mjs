// Shared helpers: reading the example list out of index.html, booting the app,
// and driving a run the way a person would.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { expect } from '@playwright/test';

const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');

export const RUN_TIMEOUT = 180_000;   // a whole site's example tests, at Fast speed

// The site ids come from the example manifest, so adding an example adds a test.
export async function siteIds(){
  const { SITE_IDS } = await import(pathToFileURL(resolve(ROOT, 'examples/html/examples.js')).href);
  if (!SITE_IDS?.length) throw new Error('No example sites found in examples/html/examples.js.');
  return SITE_IDS;
}

// Wait for a site's page, not the one before it, to have rendered in the
// frame. Its page is its folder's, or the one its manifest row names (a
// LiveTest site's is the app at a hash, ready once it says it has settled);
// src/html/sites.js opens it at path?load=N#hash.
export async function siteFrameReady(page, id){
  const { SITES } = await import(pathToFileURL(resolve(ROOT, 'examples/html/examples.js')).href);
  const app = !!SITES[id].page;
  const [, path, hash] = (SITES[id].page || `examples/html/${id}/index.html`).match(/^([^#]*)(.*)$/);
  await page.waitForFunction(({ path, hash, app }) => {
    const f = document.getElementById('app');
    if (!new URL(f.src).pathname.endsWith(`/${path}`) || new URL(f.src).hash !== hash) return false;
    const d = f.contentDocument;
    return !!d && !!d.body && d.body.children.length > 0 && (!app || d.documentElement.hasAttribute('data-settled'));
  }, { path, hash, app });
}

// The code examples of `ids` whose tests always pass: all but the flaky ones,
// whose bad test fails now and then on purpose, read from their manifest.
// With `fws`, only those written for every one of those frameworks.
export async function steadyCodeIds(ids, fws = []){
  const { CODE_EXAMPLES, hasFramework } = await import(pathToFileURL(resolve(ROOT, 'examples/code.js')).href);
  return ids.filter(id => !CODE_EXAMPLES[id].flaky && fws.every(fw => hasFramework(id, fw)));
}

// Those of them with a Mutation tab: all but the Real world ones, whose code
// is an installed package's
export async function mutatedCodeIds(ids, fws = []){
  const { CODE_EXAMPLES } = await import(pathToFileURL(resolve(ROOT, 'examples/code.js')).href);
  return (await steadyCodeIds(ids, fws)).filter(id => !CODE_EXAMPLES[id].installed);
}

// The Real world examples, each with the label its code has and its links
export async function realWorldCode(){
  const { CODE_EXAMPLES, CODE_IDS, installedName } = await import(pathToFileURL(resolve(ROOT, 'examples/code.js')).href);
  const { SOURCES } = await import(pathToFileURL(resolve(ROOT, 'examples/sources.js')).href);
  return CODE_IDS.filter(id => CODE_EXAMPLES[id].installed).map(id => ({ id, label: installedName(CODE_EXAMPLES[id].installed), source: SOURCES[id] }));
}

// The manifest itself, for tests that ask what a site is rather than which exist.
export async function manifest(){
  const { SITES } = await import(pathToFileURL(resolve(ROOT, 'examples/html/examples.js')).href);
  return SITES;
}

// The display name of a site, read from the manifest.
export async function siteName(id){
  return (await manifest())[id].name;
}

// Loads the app and starts collecting errors from the page that hosts it.
// The iframe's own errors are collected by the app and surfaced as warnings.
// Home is Python, so the sites are opened in Explore unless a test names a link.
// The services the API examples call (todo-api, currency-api, product-editor)
// answer from a recording, so no test waits on the network: a mutant's request
// the recording lacks fails at once, as a service would refuse it, instead of
// waiting out its timeout. LIVETEST_RECORD_APIS=1 records it again, from the
// real services, as the tests ask.
const APIS = /^https:\/\/(jsonplaceholder\.typicode\.com|dummyjson\.com|api\.frankfurter\.dev)\//;
// Pyodide and the TypeScript compiler come from CDNs, and every test starts
// with an empty browser cache, so each would download them again. The tests
// keep one copy on disk instead, fetched the first time a file is asked for;
// delete node_modules/.cache/livetest-cdn to fetch them again.
const CDN = /^https:\/\/(cdn\.jsdelivr\.net\/pyodide|cdnjs\.cloudflare\.com\/ajax\/libs\/typescript)\//;
const CDN_CACHE = resolve(ROOT, 'node_modules/.cache/livetest-cdn');
// What a worker needs to load the file: its type, and leave to read it from another origin
const KEEP = ['content-type', 'access-control-allow-origin', 'cross-origin-resource-policy'];
async function fromCache(route){
  const file = resolve(CDN_CACHE, createHash('sha256').update(route.request().url()).digest('hex'));
  try {
    // The headers are written first and the body last, so a body on disk is a whole file
    const body = await readFile(file);
    return await route.fulfill({ ...JSON.parse(await readFile(`${file}.json`, 'utf8')), body });
  } catch { /* not cached yet */ }
  const res = await route.fetch();
  const body = await res.body();
  if (res.ok()){
    const headers = Object.fromEntries(Object.entries(res.headers()).filter(([k]) => KEEP.includes(k)));
    const tmp = `${file}.${process.pid}.${Date.now()}`;
    await mkdir(CDN_CACHE, { recursive: true });
    await writeFile(`${tmp}.json`, JSON.stringify({ status: res.status(), headers }));
    await writeFile(tmp, body);
    await rename(`${tmp}.json`, `${file}.json`);
    await rename(tmp, file);
  }
  return route.fulfill({ response: res, body });
}

const routed = new WeakSet();
async function routeContext(context){
  if (routed.has(context)) return;
  routed.add(context);
  await context.route(CDN, fromCache);
  await context.routeFromHAR(resolve(ROOT, 'tests/e2e/apis.har'), { url: APIS, notFound: 'abort',
    update: !!process.env.LIVETEST_RECORD_APIS, updateMode: 'minimal', updateContent: 'embed' });
}

export async function openApp(page, { site, hash = '#e2e', mode, tab } = {}){
  await routeContext(page.context());
  const errors = [];
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
  await page.goto('/index.html' + hash);
  // Without js-yaml nothing parses, so say so plainly.
  await page.waitForFunction(() => typeof window.jsyaml !== 'undefined', null, { timeout: 30_000 })
    .catch(() => { throw new Error('js-yaml did not load from vendor/. Run npm run vendor.'); });
  await page.waitForFunction(() => typeof window.livetest?.selectSite === 'function');
  // Attached rather than visible: a link may open on the Mutation or Smells tab
  await expect(page.locator('#results .test').first()).toBeAttached();
  if (site) await selectSite(page, site);
  // The app opens in Explore on the Results tab: a test that reads another
  // says which mode or tab it is about.
  if (mode) await setMode(page, mode);
  if (tab) await setTab(page, tab);
  return { errors };
}

// A code mode's picker folds its groups: open the one a row is in (picker.js)
export async function unfold(row){
  const group = row.locator('xpath=..');
  if (await group.evaluate(g => g.classList.contains('folded'))) await group.locator('.pop-fold').click();
  return row;
}

export async function selectSite(page, id){
  await page.evaluate(id => window.livetest.selectSite(id), id);
  await expect(page.locator(`#tabs .tab[data-site="${id}"]`)).toHaveAttribute('aria-pressed', 'true');
  // The site's tests are fetched, so wait for the editor to hold them
  await expect(page.locator('#spec')).not.toHaveValue('');
  // and Results to draw them, unless the file is Create's titles with no tests yet
  await expect.poll(() => page.evaluate(() => !!document.querySelector('#results .test')
    || !/^test\s*:/m.test(document.getElementById('spec').value))).toBe(true);
}

export async function setSpeed(page, value){
  await page.selectOption('#speed', value);
}

// Unit mode's language and framework wait in the setup chip's list, a row per
// pair: open it, then click the row. A language alone is its row with the
// framework it would open on; a framework alone, its row in the language on screen.
export async function chooseSetup(page, { lang, fw }){
  if (await page.locator('#setupPop').isHidden()) await page.click('#setupBtn');
  lang ??= await page.locator('#setupBtn').getAttribute('data-lang');
  await page.click(`#setupList [data-lang="${lang}"]${fw ? `[data-fw="${fw}"]` : '[data-kept]'}`);
}

// The mode decides what the editor holds. The bar asks Code or Site; in Site,
// the Results panel's Create tab is Create and any other tab Explore; in Code,
// the Tests panel's switch picks the language ("javascript" here is its JavaScript).
export async function setMode(page, value){
  const area = ['python', 'javascript'].includes(value) ? 'code' : 'html';
  await page.click(`.area-seg [data-area="${area}"]`);
  await expect(page.locator(`.area-seg [data-area="${area}"]`)).toHaveAttribute('aria-pressed', 'true');
  if (area === 'code'){
    const lang = value === 'python' ? 'python' : 'js';
    await chooseSetup(page, { lang });
    await expect(page.locator('#setupBtn')).toHaveAttribute('data-lang', lang);
    return;
  }
  // Create is the Results panel's Create tab, and Explore any other tab
  const tab = value === 'create' ? 'create' : 'results';
  await page.click(`.res-seg [data-resview="${tab}"]`);
  await expect(page.locator(`.res-seg [data-resview="${tab}"]`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-mode', value);
}

// Mutation and Smells are tabs beside Results.
export async function setTab(page, value){
  await page.click(`.res-seg [data-resview="${value}"]`);
  await expect(page.locator(`.res-seg [data-resview="${value}"]`)).toHaveAttribute('aria-pressed', 'true');
}

// Presses a button that starts a run (Run tests unless told) and waits for
// that run to end. Run tests is Stop meanwhile, so it never disables.
export async function runAll(page, { timeout = RUN_TIMEOUT, click = '#run' } = {}){
  const before = await page.evaluate(() => window.livetest.runs());
  await page.click(click);
  // Every 100ms: expect.poll otherwise backs off to once a second, and each run waits out the rest of it
  await expect.poll(() => page.evaluate(() => window.livetest.runs()), { timeout, intervals: [100] }).toBeGreaterThan(before);
  await expect(page.locator('#run .lbl')).toHaveText('Run tests');
  return readResults(page);
}

// The run's outcome, shaped for assertions and for readable failure messages.
export async function readResults(page){
  return page.evaluate(() => {
    const summary = document.getElementById('summary');
    return {
      summary: summary.textContent,
      state: summary.className,          // 'ok' when everything passed, 'bad' otherwise
      site: document.querySelector('#siteName').textContent,
      tests: [...document.querySelectorAll('#results .test')].map(sec => ({
        title: sec.dataset.title,
        state: sec.dataset.state,
        error: sec.querySelector('li.failed .err')?.textContent || '',
        failedStep: sec.querySelector('li.failed .desc')?.textContent || '',
        warnings: [...sec.querySelectorAll('.warn')].map(w => w.textContent)
      }))
    };
  });
}

// A failure message that names the test and the step, not just a count.
export function describeFailures(res){
  const bad = res.tests.filter(t => t.state !== 'passed');
  if (!bad.length) return res.summary;
  return [`${res.site}: ${res.summary}`, ...bad.map(t => `  ✕ ${t.title}\n    ${t.failedStep || t.state}\n    ${t.error}`)].join('\n');
}

// The code modes (Python, JS/TS). Their runtimes download on first use, so
// waits are long.
export const CODE_LOAD = 120_000;
// Until the runtime says it is ready: a label such as "Python 3.14.2"
export const codeReady = (page, label, timeout = CODE_LOAD) => expect(page.locator('#codeState')).toHaveText(label, { timeout });
// Run the tests on screen, and what the summary says when they are done
// The app bar's menu holds the theme, Test LiveTest and Reset: open it, then choose one
export async function fromMenu(page, item){
  await page.click('#menuBtn');
  await page.click(item);
}
export async function codeRun(page, timeout = CODE_LOAD){
  await page.click('#codeRun');
  await expect(page.locator('#codeSummary')).not.toHaveText(/Running|^$/, { timeout });
  return page.locator('#codeSummary').textContent();
}
// How many tests a Results head says all passed, or null if it says otherwise
export const allPassed = said => (/^The test passed in [\d.]+s$/.test(said) ? 1 : Number(/^All (\d+) tests passed in [\d.]+s$/.exec(said)?.[1]) || null);
