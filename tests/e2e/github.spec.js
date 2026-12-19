// The bar's GitHub: a repo's code and test files, paired by name, as unit
// examples, each pair's tests run as it loads and only those that pass
// listed. GitHub is routed to the files below, so these run the same every
// time; running a Python pair's tests still downloads Python from jsDelivr.
import { test, expect } from '@playwright/test';
import { CODE_LOAD, allPassed, codeReady, codeRun, fromMenu, openApp, setMode } from './app.mjs';

const REPO = 'octo/shop';
const FILES = {
  'src/shop/cart.py': 'def total(prices):\n    return sum(prices)\n',
  'tests/test_cart.py': 'from shop.cart import total\n\n\ndef test_empty():\n    assert total([]) == 0\n\n\ndef test_sums():\n    assert total([1, 2]) == 3\n',
  'tests/test_cli.py': 'def test_unpaired():\n    assert True\n',
  'src/shop/tax.py': 'def tax(price):\n    return price\n',
  'tests/test_tax.py': 'from shop.tax import tax\n\n\ndef test_adds_tax():\n    assert tax(100) == 110\n',
  'lib/price.js': 'module.exports = n => n * 2;\n',
  'test/price.spec.js': "const { expect } = require('chai');\nconst price = require('../lib/price');\n\ndescribe('price', () => {\n  it('doubles', () => { expect(price(2)).to.equal(4); });\n});\n",
  'README.md': '# shop\n'
};

// The owner's picture: one pixel
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
// GitHub's API and raw files for REPO; any other repo is not there
async function routeGithub(page, files = FILES){
  await page.route('https://api.github.com/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === `/repos/${REPO}`)
      return route.fulfill({ json: { full_name: REPO, default_branch: 'main', owner: { avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4' } } });
    if (url.pathname === `/repos/${REPO}/git/trees/main`)
      return route.fulfill({ json: { tree: Object.keys(files).map(path => ({ path, type: 'blob' })), truncated: false } });
    return route.fulfill({ status: 404, json: { message: 'Not Found' } });
  });
  await page.route('https://avatars.githubusercontent.com/**', route => route.fulfill({ body: PNG, contentType: 'image/png' }));
  await page.route('https://raw.githubusercontent.com/**', route => {
    const path = new URL(route.request().url()).pathname.replace(`/${REPO}/main/`, '');
    return files[path] != null ? route.fulfill({ body: files[path], contentType: 'text/plain' }) : route.fulfill({ status: 404, body: '' });
  });
}
// The switch's GitHub, before a repo is open in the language on screen, asks for one
const openRepo = async (page, name) => {
  await page.click('#srcGithub');
  await expect(page.locator('#repoInput')).toBeFocused();
  await page.fill('#repoInput', name);
  await page.press('#repoInput', 'Enter');
};
// Every pair is run as the repo loads, which waits for Python the first time
// A pair shows its test file's name; its path is on hover
const named = (el, path, opts) => Promise.all([
  expect(el.locator('[aria-hidden="true"]')).toHaveText(path.split('/').pop(), opts),
  expect(el).toHaveAttribute('title', path, opts),
]);
const opened = (page, path) => named(page.locator('#siteName'), path, { timeout: CODE_LOAD });
test.describe.configure({ timeout: 2 * CODE_LOAD });

test.describe('Open GitHub repo', () => {
  test('runs every pair as it loads, lists those that pass, and opens the first', async ({ page }) => {
    await routeGithub(page);
    const { errors } = await openApp(page, { mode: 'python' });
    await openRepo(page, REPO);
    // While the pairs run, Open is Stop and the line beside it says how far it got
    await expect(page.locator('#repoOpen')).toHaveText('Stop');
    await expect(page.locator('#repoStatus')).toHaveText(/^Checking \d+ of 3…$/);
    await opened(page, 'tests/test_cart.py');
    await expect(page.locator('#repoForm')).toBeHidden();
    // The news says what loaded and what passed, and stays until closed (or 10 seconds pass)
    await expect(page.locator('#toast')).toContainText(`Found 3 test files in ${REPO}. 2 passed.`);
    await expect(page.locator('#toast .toast-pass')).toHaveText('2 passed.');
    await page.waitForTimeout(2500);
    await expect(page.locator('#toast')).toHaveClass(/show/);
    await page.click('#toast .toast-close');
    await expect(page.locator('#toast')).not.toHaveClass(/show/);
    await expect(page.locator('#toast .toast-close')).toHaveCount(0);
    await expect(page.locator('#codeCat')).toHaveText(REPO);
    await expect(page.locator('#codeCat a')).toHaveAttribute('href', `https://github.com/${REPO}`);
    // with the owner's picture, inline
    await expect(page.locator('#codeCat a img')).toHaveAttribute('src', /^data:image\/png;base64,/);
    // and in the picker, on the repo's group
    await page.click('#siteBtn');
    await expect(page.locator('.pop-cat', { hasText: REPO }).locator('img')).toHaveAttribute('src', /^data:image\/png;base64,/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#codeFile')).toHaveText('cart.py');
    await expect(page.locator('#codeFile a')).toHaveAttribute('href', `https://github.com/${REPO}/blob/main/src/shop/cart.py`);
    await expect(page.locator('#codeTestsFile')).toHaveText('test_cart.py');
    // The import of the code is pointed at the file beside the tests
    await expect(page.locator('#codeTestsEd textarea')).toHaveValue(/^from cart import total$/m);
    expect(new URL(page.url()).hash).toBe(`#python#pytest#github:${REPO}:tests/test_cart.py`);

    // The picker's group is the repo, each pair its test file's path alone, in
    // every language; the unpaired test file and the failing pair (test_tax.py) are left out
    await page.click('#siteBtn');
    const group = page.locator('#tabs .pop-group').filter({ has: page.locator('.pop-cat', { hasText: REPO }) });
    await expect(group.locator('.tab')).toHaveCount(2);
    await named(group.locator('.tab .tname').first(), 'test/price.spec.js');
    await named(group.locator('.tab .tname').last(), 'tests/test_cart.py');
    await expect(group.locator('.tab .tsub')).toHaveCount(0);
    await expect(group.locator('.tab .tnum')).toHaveText(['1', '2']);      // a repo's pairs count from 1
    await page.keyboard.press('Escape');

    await codeReady(page, /^Python 3\.\d+\.\d+ · pytest/);
    expect(await codeRun(page)).toMatch(/^All 2 tests passed in [\d.]+s$/);

    // The chip is the pair's to set, so it is locked; choosing the JS pair in
    // the picker opens it in JavaScript and Mocha, the runner its test file is written for
    await expect(page.locator('#setupBtn')).toBeDisabled();
    await page.click('#siteBtn');
    await page.locator('#tabs .tab', { hasText: 'price.spec.js' }).click();
    await opened(page, 'test/price.spec.js');
    await expect(page.locator('#setupBtn')).toBeDisabled();
    expect(await page.evaluate(() => window.livetest.modes.get())).toBe('javascript');
    await expect(page.locator('#setupBtn')).toHaveAttribute('data-fw', 'mocha');
    await expect(page.locator('#codeTestsEd textarea')).toHaveValue(/require\('\.\/price'\)/);
    expect(errors).toEqual([]);
  });

  test('Stop, or Esc, stops a repo loading, and lists none of it', async ({ page }) => {
    await routeGithub(page);
    // The files never come, so the repo loads until stopped
    await page.route('https://raw.githubusercontent.com/**', () => {});
    await openApp(page, { mode: 'python' });
    await openRepo(page, REPO);
    const open = page.locator('#repoOpen'), status = page.locator('#repoStatus');
    await expect(open).toHaveText('Stop');
    await expect(status).toHaveText(/^Checking 0 of 3…$/);
    await open.click();
    await expect(status).toHaveText('Stopped. Press Open to start again.');
    await expect(open).toHaveText('Open');
    await expect(page.locator('#repoError')).toBeEmpty();
    await expect(page.locator('#repoInput')).toBeFocused();
    // Open starts again; Esc stops it, and leaves the form open
    await page.press('#repoInput', 'Enter');
    await expect(open).toHaveText('Stop');
    await page.keyboard.press('Escape');
    await expect(status).toHaveText('Stopped. Press Open to start again.');
    await expect(page.locator('#repoForm')).toBeVisible();
    await page.click('#repoCancel');
    await page.click('#siteBtn');
    await expect(page.locator('#tabs .pop-cat', { hasText: REPO })).toHaveCount(0);
  });

  test('a repo with over 500 pairs, or too many files to list, is not checked', async ({ page }) => {
    const many = Object.fromEntries(Array.from({ length: 501 }, (_, i) => [[`m${i}.py`, ''], [`test_m${i}.py`, '']]).flat());
    await routeGithub(page, many);
    const fetched = [];
    page.on('request', r => { if (r.url().startsWith('https://raw.githubusercontent.com/')) fetched.push(r.url()); });
    await openApp(page, { mode: 'python' });
    await openRepo(page, REPO);
    await expect(page.locator('#repoError')).toHaveText(`${REPO} has 501 test files. LiveTest opens repos with up to 500. Try a smaller repo.`);
    await expect(page.locator('#repoOpen')).toHaveText('Open');
    // GitHub cut the list short
    await page.unroute('https://api.github.com/**');
    await page.route('https://api.github.com/**', route => {
      const url = new URL(route.request().url());
      if (url.pathname === `/repos/${REPO}`)
      return route.fulfill({ json: { full_name: REPO, default_branch: 'main', owner: { avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4' } } });
      return route.fulfill({ json: { tree: [{ path: 'a.py', type: 'blob' }, { path: 'test_a.py', type: 'blob' }], truncated: true } });
    });
    await page.press('#repoInput', 'Enter');
    await expect(page.locator('#repoError')).toHaveText(`${REPO} has too many files for GitHub to list. Try a smaller repo.`);
    expect(fetched).toEqual([]);
  });

  test('a link to a pair fetches the repo again and opens it', async ({ page }) => {
    await routeGithub(page);
    await openApp(page, { hash: `#python#pytest#github:${REPO}:tests/test_cart.py` });
    await opened(page, 'tests/test_cart.py');
    expect(new URL(page.url()).hash).toBe(`#python#pytest#github:${REPO}:tests/test_cart.py`);
  });

  test('a reload keeps the repo for the session, without asking GitHub again', async ({ page }) => {
    await routeGithub(page);
    await openApp(page, { mode: 'python' });
    await openRepo(page, REPO);
    await opened(page, 'tests/test_cart.py');
    // Only the files of the pairs that passed are kept: the cart's and the price's, not the tax's
    const files = await page.evaluate(() => Object.keys(JSON.parse(sessionStorage.getItem('live-test-runner:github')).files).sort());
    expect(files).toEqual(['lib/price.js', 'src/shop/cart.py', 'test/price.spec.js', 'tests/test_cart.py'].map(f => `${REPO}@main:${f}`));
    const asked = [];
    page.on('request', r => { if (/github(usercontent)?\.com/.test(r.url())) asked.push(r.url()); });
    await page.reload();
    await opened(page, 'tests/test_cart.py');
    await expect(page.locator('#codeTestsEd textarea')).toHaveValue(/^from cart import total$/m);
    await page.click('#siteBtn');
    await expect(page.locator('#tabs .pop-cat', { hasText: REPO })).toBeVisible();
    expect(asked).toEqual([]);
    // Reset forgets it: the next reload opens home
    await page.keyboard.press('Escape');
    await fromMenu(page, '#reset');
    await page.goto('/index.html');
    await expect(page.locator('#siteName')).toHaveText('Counter');
    await page.click('#siteBtn');
    await expect(page.locator('#tabs .pop-cat', { hasText: REPO })).toHaveCount(0);
  });

  test('an example to try fills in the box', async ({ page }) => {
    await openApp(page, { mode: 'python' });
    await page.click('#srcGithub');
    await page.click('#repoForm [data-repo="TheAlgorithms/Python"]');
    await expect(page.locator('#repoInput')).toHaveValue('TheAlgorithms/Python');
    await expect(page.locator('#repoInput')).toBeFocused();
    await expect(page.locator('#repoForm')).toBeVisible();
  });

  test('the repos to try are the language\'s, and More shows every one', async ({ page }) => {
    await openApp(page, { mode: 'python' });
    await page.click('#srcGithub');
    const row = lang => page.locator(`#repoForm .repo-try-row[data-lang="${lang}"]`);
    const extra = page.locator('#repoForm [data-repo="mahmoud/boltons"]');
    await expect(row('python')).toBeVisible();
    await expect(row('js')).toBeHidden();
    await expect(row('ts')).toBeHidden();
    await expect(extra).toBeHidden();
    // Only the language's first repo, until More
    await expect(row('python').locator('button:visible')).toHaveText(['TheAlgorithms/Python']);
    await page.click('#repoTryMore');
    await expect(page.locator('#repoTryMore')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#repoTryMore')).toHaveText('Fewer');
    for (const lang of ['python', 'js', 'ts']) await expect(row(lang)).toBeVisible();
    await extra.click();
    await expect(page.locator('#repoInput')).toHaveValue('mahmoud/boltons');
    await page.click('#repoTryMore');
    await expect(page.locator('#repoTryMore')).toHaveAttribute('aria-expanded', 'false');
    await expect(row('js')).toBeHidden();
    await expect(extra).toBeHidden();
  });

  test('in TypeScript, the repos to try are TypeScript\'s', async ({ page }) => {
    await openApp(page, { hash: '#typescript#jasmine' });
    await page.click('#srcGithub');
    await expect(page.locator('#repoForm .repo-try-row[data-lang="ts"]')).toBeVisible();
    await expect(page.locator('#repoForm .repo-try-row[data-lang="python"]')).toBeHidden();
    await expect(page.locator('#repoForm .repo-try-row[data-lang="js"]')).toBeHidden();
  });

  test('a link to a repo alone opens it on its first pair', async ({ page }) => {
    await routeGithub(page);
    // GitHub answers once the address has been seen to keep the link as typed
    let answer;
    const held = new Promise(resolve => { answer = resolve; });
    await page.route(`https://api.github.com/repos/${REPO}/git/trees/**`, async route => { await held; return route.fallback(); });
    await openApp(page, { hash: `#python#github:${REPO}` });
    await page.waitForTimeout(500);
    expect(new URL(page.url()).hash).toBe(`#python#github:${REPO}`);
    answer();
    await opened(page, 'tests/test_cart.py');
    await expect(page.locator('#codeCat')).toHaveText(REPO);
    await expect.poll(() => new URL(page.url()).hash).toBe(`#python#pytest#github:${REPO}:tests/test_cart.py`);
    await expect(page.locator('#toast')).toContainText(`Found 3 test files in ${REPO}. 2 passed.`);
    await page.waitForTimeout(2500);
    await expect(page.locator('#toast')).toHaveClass(/show/);
  });

  test('says how to fix a name that is not a repo', async ({ page }) => {
    await routeGithub(page);
    await openApp(page, { mode: 'python' });
    await openRepo(page, 'shop');
    await expect(page.locator('#repoError')).toHaveText('Type the repo as owner/name, for example TheAlgorithms/Python.');
    await expect(page.locator('#repoInput')).toHaveAttribute('aria-invalid', 'true');
    await page.fill('#repoInput', 'octo/nothing');
    await page.press('#repoInput', 'Enter');
    await expect(page.locator('#repoError')).toHaveText('No public repo octo/nothing on GitHub. Check the spelling.');
    await page.keyboard.press('Escape');
    await expect(page.locator('#repoForm')).toBeHidden();
    await expect(page.locator('#srcGithub')).toBeFocused();
  });

  test('its ? explains how pairs are found, and closing it goes back to the form', async ({ page }) => {
    await openApp(page, { mode: 'python' });
    await page.click('#srcGithub');
    await page.click('#repoHelpBtn');
    const help = page.getByRole('dialog', { name: 'Open a GitHub repository' });
    await expect(help).toBeVisible();
    await expect(help).toContainText('test_app.py');
    await page.keyboard.press('Escape');
    await expect(help).toBeHidden();
    await expect(page.locator('#repoForm')).toBeVisible();
    await expect(page.locator('#repoHelpBtn')).toBeFocused();
  });

  test('choosing the pair\'s twin in the picker opens it in its framework', async ({ page }) => {
    await routeGithub(page, {
      'app/stack.py': 'class Stack:\n    pass\n',
      'app/pytest/test_stack.py': 'from stack import Stack\n\n\ndef test_new():\n    assert Stack()\n',
      'app/unittest/test_stack.py': 'import unittest\nfrom stack import Stack\n\n\nclass StackTest(unittest.TestCase):\n    def test_new(self):\n        self.assertTrue(Stack())\n'
    });
    await openApp(page, { mode: 'python' });
    await openRepo(page, REPO);
    await opened(page, 'app/pytest/test_stack.py');
    await expect(page.locator('#setupBtn')).toHaveAttribute('data-fw', 'pytest');
    await page.click('#nextSite');
    await opened(page, 'app/unittest/test_stack.py');
    await expect(page.locator('#setupBtn')).toHaveAttribute('data-fw', 'unittest');
    await expect(page.locator('#codeTestsEd textarea')).toHaveValue(/class StackTest/);
  });

  test('a repo with nothing in the language on screen opens in the language it has', async ({ page }) => {
    await routeGithub(page, {
      'src/total.ts': 'export const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0);\n',
      'src/total.test.ts': "import { total } from './total';\n\ntest.each([[[1, 2], 3], [[], 0]])('totals %p', (xs, sum) => {\n  expect(total(xs)).toStrictEqual(sum);\n});\n"
    });
    await openApp(page, { mode: 'python' });
    await openRepo(page, REPO);
    await opened(page, 'src/total.test.ts');
    expect(await page.evaluate(() => window.livetest.modes.get())).toBe('javascript');
    await expect(page.locator('#setupBtn')).toHaveAttribute('data-fw', 'jasmine');
    await expect(page.locator('#toast')).toContainText(`Found 1 test file in ${REPO}. 1 passed.`);
    // Jest's test.each and toStrictEqual run on Jasmine
    await expect(page.locator('#codeState')).toHaveText(/Jasmine/, { timeout: CODE_LOAD });
    expect(await codeRun(page)).toMatch(/^All 2 tests passed in [\d.]+s$/);
  });

  test('says so when no pair passes, and lists none', async ({ page }) => {
    await routeGithub(page, { 'a.js': 'module.exports = 1;\n', 'a.test.js': "it('fails', () => { expect(require('./a')).toBe(2); });\n" });
    await openApp(page, { mode: 'javascript' });
    await openRepo(page, REPO);
    await expect(page.locator('#repoError')).toHaveText(`Found 1 test file in ${REPO}. None passed.`, { timeout: CODE_LOAD });
  });

  test('its tests, large, offer only its own language', async ({ page }) => {
    await routeGithub(page);
    await openApp(page, { mode: 'python' });
    await openRepo(page, REPO);
    await opened(page, 'tests/test_cart.py');
    await page.click('#codeTestsOpen');
    const mine = page.locator('#cmpMine');
    await mine.locator('.setup-btn').click();
    const row = (lang, fw) => mine.locator(`.setup-list [data-lang="${lang}"][data-fw="${fw}"]`);
    await expect(row('python', 'pytest')).toBeEnabled();
    await expect(row('python', 'unittest')).toBeEnabled();
    await expect(row('js', 'jasmine')).toBeDisabled();
    await expect(row('js', 'jasmine')).toHaveAttribute('title', 'Not written for JavaScript');
    await expect(row('ts', 'mocha')).toBeDisabled();
    await row('python', 'unittest').click();
    await expect(mine.locator('.setup-btn')).toHaveAttribute('data-fw', 'unittest');
    await mine.locator('.setup-btn').click();
    await expect(row('python', 'pytest')).toBeEnabled();
  });

  test('is only in the unit modes', async ({ page }) => {
    await openApp(page);
    await expect(page.locator('#srcGithub')).toBeHidden();
  });

  // The switch says where the code on screen came from, and the picker lists that one's
  test('the switch follows the repo, and Examples goes back to the example', async ({ page }) => {
    await routeGithub(page);
    await openApp(page, { mode: 'python' });
    await page.click('#nextSite');
    const example = await page.locator('#siteName').textContent();
    await openRepo(page, REPO);
    await opened(page, 'tests/test_cart.py');
    await expect(page.locator('#srcGithub')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#srcExamples')).toHaveAttribute('aria-pressed', 'false');
    // The picker lists the repo's pairs alone, in every language, and its arrows stay in them
    await page.click('#siteBtn');
    await expect(page.locator('#siteCount')).toHaveText('2 of 2');
    await expect(page.locator('#tabs .tab:visible')).toHaveCount(2);
    // with Open another repo, which asks for one and closes back onto it
    await page.click('#repoMore');
    await expect(page.locator('#sitePop')).toBeHidden();
    await expect(page.locator('#repoInput')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('#repoForm')).toBeHidden();
    await expect(page.locator('#siteBtn')).toBeFocused();
    await page.click('#nextSite');
    await opened(page, 'test/price.spec.js');
    expect(await page.evaluate(() => window.livetest.modes.get())).toBe('javascript');
    await page.click('#prevSite');
    await opened(page, 'tests/test_cart.py');
    expect(await page.evaluate(() => window.livetest.modes.get())).toBe('python');
    // Examples goes back to the example last shown, and GitHub to the pair
    await page.click('#srcExamples');
    await expect(page.locator('#siteName')).toHaveText(example);
    await expect(page.locator('#srcExamples')).toHaveAttribute('aria-pressed', 'true');
    await page.click('#siteBtn');
    await expect(page.locator('#tabs .pop-cat', { hasText: REPO })).toBeHidden();
    await page.keyboard.press('Escape');
    await page.click('#srcGithub');
    await opened(page, 'tests/test_cart.py');
    await expect(page.locator('#repoForm')).toBeHidden();
  });

  test('Open… in a language with no repo open goes to one open in the other', async ({ page }) => {
    await routeGithub(page, { 'src/shop/cart.py': FILES['src/shop/cart.py'], 'tests/test_cart.py': FILES['tests/test_cart.py'] });
    await openApp(page, { mode: 'python' });
    await openRepo(page, REPO);
    await opened(page, 'tests/test_cart.py');
    await page.click('#srcExamples');
    await setMode(page, 'javascript');
    await page.click('#srcGithub');
    await opened(page, 'tests/test_cart.py');
    expect(await page.evaluate(() => window.livetest.modes.get())).toBe('python');
    await expect(page.locator('#repoForm')).toBeHidden();
    // From New as well
    await page.click('#srcExamples');
    await setMode(page, 'javascript');
    await page.click('#srcNew');
    await expect(page.locator('#siteName')).toHaveText('New');
    await page.click('#srcGithub');
    await opened(page, 'tests/test_cart.py');
    expect(await page.evaluate(() => window.livetest.modes.get())).toBe('python');
  });

  test('a JavaScript pair written as ES modules runs, with import and export', async ({ page }) => {
    await routeGithub(page, {
      'src/caesar.js': "const shift = (c, n) => String.fromCharCode((c.charCodeAt(0) - 97 + n + 26) % 26 + 97);\n\nexport const encrypt = (s, n) => [...s].map(c => shift(c, n)).join('');\nexport default encrypt;\n",
      'src/__test__/caesar.test.js': "import encrypt, { encrypt as named } from '../caesar';\n\ndescribe('caesar', () => {\n  it('shifts', () => { expect(encrypt('abc', 1)).toBe('bcd'); });\n  it('wraps', () => { expect(named('z', 1)).toBe('a'); });\n});\n"
    });
    const { errors } = await openApp(page, { mode: 'javascript' });
    await openRepo(page, REPO);
    await opened(page, 'src/__test__/caesar.test.js');
    await expect(page.locator('#toast')).toContainText(`Found 1 test file in ${REPO}. 1 passed.`);
    await expect(page.locator('#codeTestsEd textarea')).toHaveValue(/from '\.\/caesar'/);
    expect(await codeRun(page)).toMatch(/^All 2 tests passed in [\d.]+s$/);
    expect(errors).toEqual([]);
  });

  test('the picker sorts a repo\'s pairs by name or by how many tests', async ({ page }) => {
    await routeGithub(page, {
      'abs.py': 'def absolute(n):\n    return -n if n < 0 else n\n',
      'test_abs.py': 'from abs import absolute\n\n\ndef test_positive():\n    assert absolute(2) == 2\n',
      'sign.py': 'def sign(n):\n    return (n > 0) - (n < 0)\n',
      'test_sign.py': 'from sign import sign\n\n\ndef test_negative():\n    assert sign(-3) == -1\n\n\ndef test_zero():\n    assert sign(0) == 0\n'
    });
    const { errors } = await openApp(page, { mode: 'python' });
    await openRepo(page, REPO);
    // At the repo's root, the name is the whole path, so it has no hover
    await expect(page.locator('#siteName')).toHaveText('test_abs.py', { timeout: CODE_LOAD });
    await page.click('#siteBtn');
    const sort = page.getByRole('group', { name: 'Sort by' });
    const names = page.locator('#tabs .tab:not([hidden]) .tname');
    await expect(sort.getByRole('button', { name: 'Name' })).toHaveAttribute('aria-pressed', 'true');
    await expect(names).toHaveText(['test_abs.py', 'test_sign.py']);
    await sort.getByRole('button', { name: 'Tests' }).click();
    await expect(names).toHaveText(['test_sign.py', 'test_abs.py']);
    await expect(page.locator('#siteCount')).toHaveText('2 of 2');
    await sort.getByRole('button', { name: 'Name' }).click();
    await expect(names).toHaveText(['test_abs.py', 'test_sign.py']);
    // Examples have no sort
    await page.keyboard.press('Escape');
    await page.click('#srcExamples');
    await page.click('#siteBtn');
    await expect(sort).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('a pair\'s Share in the top bar carries its code and tests as edited, and opens as a saved file with its names', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await routeGithub(page);
    const { errors } = await openApp(page, { mode: 'python' });
    await openRepo(page, REPO);
    await opened(page, 'tests/test_cart.py');
    const tests = page.locator('#codeTestsEd textarea');
    await tests.evaluate(t => { t.focus(); t.setSelectionRange(t.value.length, t.value.length); });
    await page.keyboard.type('\n\ndef test_one():\n    assert total([1]) == 1\n');
    await page.click('#shareFile');
    await expect(page.locator('#toast')).toHaveText('Link copied! Anyone who opens it gets this file.');
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toMatch(/\/#python#pytest#saved:test-cart-py#[\w-]+$/);

    // Opened anywhere, it is a saved file under the pair's file names, edits and all, and it runs
    await page.evaluate(() => sessionStorage.clear());
    await page.goto('about:blank');
    await page.goto(link);
    await expect(page.locator('#siteName')).toHaveText('test_cart.py');
    await expect(page.locator('#codeFile')).toHaveText('cart.py');
    await expect(page.locator('#codeTestsFile')).toHaveText('test_cart.py');
    await expect(tests).toHaveValue(/^from cart import total$[\s\S]*def test_one\(\)/m);
    expect(new URL(page.url()).hash).toBe('#python#pytest#saved:test-cart-py');
    await codeReady(page, /^Python 3\.\d+\.\d+ · pytest/);
    expect(allPassed(await codeRun(page))).toBe(3);
    expect(errors).toEqual([]);
  });
});
