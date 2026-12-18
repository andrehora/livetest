// Python mode: unittest and pytest on Python modules, run in the browser by
// Pyodide. These download Python from jsDelivr, so they need network access.
import { test, expect } from '@playwright/test';
import { CODE_LOAD as PYTHON, allPassed, codeReady, codeRun, mutatedCodeIds, openApp, realWorldCode, setMode, steadyCodeIds, fromMenu, chooseSetup, unfold } from './app.mjs';

// The Tests panel's "+" menu: Test, Equals, Before, Replace, …
const add = async (page, name) => {
  await page.click('#codeAddBtn');
  await page.getByRole('menuitem', { name, exact: true }).click();
};
const overflow = page => page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight);
// Language first, then framework: "Python 3.14.2 · unittest"
const ready = page => codeReady(page, /^Python 3\.\d+\.\d+ · (unittest|pytest)/);
const choose = async (page, name) => {
  await page.click('#siteBtn');
  await (await unfold(page.locator('#tabs .tab').filter({ has: page.locator('.tname', { hasText: new RegExp(`^${name}$`) }) }))).click();
  await expect(page.locator('#siteName')).toHaveText(name);
};

test.describe('Python mode', () => {
  test('has its own panels, its own examples, and pytest first', async ({ page }) => {
    const { errors } = await openApp(page);
    await setMode(page, 'python');
    // Choosing the mode is what starts the download; the toolbar says so, and Results keeps quiet
    await expect(page.locator('#codeState')).toContainText('Loading Python');
    await expect(page.locator('#codeResults .code-note')).toBeHidden();
    for (const p of ['.code-tests-panel', '.console-panel', '.code-module-panel']) await expect(page.locator(p)).toBeVisible();
    for (const p of ['.tests-panel', '.results-panel', '.browser']) await expect(page.locator(p)).toBeHidden();
    expect(await overflow(page)).toBeLessThanOrEqual(0);

    // The picker lists the Python examples, Counter first
    await expect(page.locator('#siteName')).toHaveText('Counter');
    await expect(page.locator('#siteCount')).toHaveText('1 of 88');
    await expect(page.locator('#codeFile')).toHaveText('counter.py');
    await expect(page.locator('#codeTestsFile')).toHaveText('test_counter.py');
    await expect(page.locator('#setupBtn')).toHaveAttribute('data-fw', 'pytest');
    await expect(page.locator('#setupList [data-lang="python"]').first()).toHaveAttribute('data-fw', 'pytest');
    await expect(page.locator('#codeTestsEd textarea')).toHaveValue(/^def test_starts_at_zero\(\)/m);
    await expect(page.locator('#codeCount')).toHaveText('5 tests');
    await expect(page.locator('#codeResults .code-name').first()).toHaveText('test_starts_at_zero');
    expect(new URL(page.url()).hash).toBe('#python#pytest#counter');
    // What the example teaches sits beside its name in the picker's button
    await expect(page.locator('#siteGoal')).toHaveText('First tests');

    // Another example, and the link follows
    await choose(page, 'Stack');
    await expect(page.locator('#codeFile')).toHaveText('stack.py');
    expect(new URL(page.url()).hash).toBe('#python#pytest#stack');
    await page.click('#nextSite');
    await expect(page.locator('#siteName')).toHaveText('Notes file');

    // The same tests in unittest, and edits survive the switch back
    const tests = page.locator('#codeTestsEd textarea');
    await expect(tests).toHaveValue(/def test_saved_notes_load_back\(tmp_path\)/);
    await tests.fill((await tests.inputValue()) + '\n# mine\n');
    await chooseSetup(page, { fw: 'unittest' });
    await expect(tests).toHaveValue(/class NotesFileTest/);
    await chooseSetup(page, { fw: 'pytest' });
    await expect(tests).toHaveValue(/# mine/);

    // Leaving the mode brings the sites back to the picker
    await setMode(page, 'explore');
    await expect(page.locator('.browser')).toBeVisible();
    await expect(page.locator('#siteCount')).toHaveText(/ of 105$/);
    expect(errors).toEqual([]);
  });

  test('New gives a blank code file and tests, in the language the Tests panel picks', async ({ page }) => {
    test.setTimeout(2 * PYTHON);
    const { errors } = await openApp(page, { mode: 'python' });
    const newBtn = page.locator('#srcNew'), code = page.locator('#codeEd textarea'), tests = page.locator('#codeTestsEd textarea');
    // New is the switch's second, between Examples and Open
    await expect(page.locator('#sourceSeg button')).toHaveText(['Examples', 'New', 'Open…']);
    await newBtn.click();
    await expect(newBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#siteName')).toHaveText('New');
    // It lists only the files saved from it: none yet
    await expect(page.locator('#siteCount')).toHaveText('No saved files yet.');
    // New has no neighbours to step to
    await expect(page.locator('#nextSite')).toBeHidden();
    await expect(page.locator('#codeFile')).toHaveText('new.py');
    await expect(page.locator('#codeTestsFile')).toHaveText('test_new.py');
    await expect(code).toHaveValue('');
    await expect(tests).toHaveValue('');
    expect(new URL(page.url()).hash).toBe('#python#pytest#new');

    // What you write there runs like any example's tests
    await code.fill('def double(n):\n    return n * 2\n');
    await tests.fill('from new import double\n\ndef test_doubles():\n    assert double(2) == 4\n');
    await ready(page);
    expect(allPassed(await codeRun(page))).toBe(1);

    // The language switch keeps you on New, in that language
    await chooseSetup(page, { lang: 'ts' });
    await expect(page.locator('#codeFile')).toHaveText('new.ts');
    await expect(code).toHaveValue('');
    await chooseSetup(page, { lang: 'python' });
    await expect(code).toHaveValue(/def double/);

    // Examples goes back to the example last shown
    await page.click('#srcExamples');
    await expect(page.locator('#siteName')).toHaveText('Counter');
    await expect(page.locator('#nextSite')).toBeVisible();

    // Only the unit modes have it, and not their Create, which needs an example's names
    await newBtn.click();
    await page.click('.code-seg [data-codetab="create"]');
    await expect.poll(() => page.evaluate(() => window.livetest.modes.get())).toBe('python-create');
    await expect(newBtn).toBeDisabled();
    await expect(page.locator('#siteName')).toHaveText('Counter');
    await setMode(page, 'explore');
    await expect(newBtn).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('Reset after New is back where the page opens: the first example, as it ships', async ({ page }) => {
    const { errors } = await openApp(page, { mode: 'python' });
    const code = page.locator('#codeEd textarea'), tests = page.locator('#codeTestsEd textarea');
    const [shipCode, shipTests] = [await code.inputValue(), await tests.inputValue()];
    await page.click('#srcNew');
    await code.fill('def double(n):\n    return n * 2\n');
    await fromMenu(page, '#reset');
    await expect(page.locator('#siteName')).toHaveText('Counter');
    await expect(page.locator('#siteCount')).toHaveText(/^1 of /);
    await expect(code).toHaveValue(shipCode);
    await expect(tests).toHaveValue(shipTests);
    expect(new URL(page.url()).hash).not.toContain('new');
    // Any other example stays where it is, named as itself
    await page.click('#nextSite');
    const name = await page.locator('#siteName').textContent();
    await fromMenu(page, '#reset');
    await expect(page.locator('#siteName')).toHaveText(name);
    expect(errors).toEqual([]);
  });

  test('the tests resize, and Results and Console collapse to their head', async ({ page }) => {
    const { errors } = await openApp(page, { mode: 'python' });
    const h = sel => page.locator(sel).boundingBox().then(b => Math.round(b.height));
    const was = await h('#codeTestsEd');
    const handle = await page.locator('#codeResizer').boundingBox();
    const y = handle.y + handle.height / 2;
    // Dragged up, the code shrinks by as much (down, the window may have less
    // room to give than the drag asks for)
    await page.mouse.move(handle.x + handle.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(handle.x + handle.width / 2, y - 60, { steps: 4 });
    await page.mouse.up();
    expect(Math.abs(await h('#codeTestsEd') - (was - 60))).toBeLessThanOrEqual(2);
    // and however far down it is dragged, Results keeps its floor and the page does not scroll
    await page.mouse.move(handle.x + handle.width / 2, y - 60);
    await page.mouse.down();
    await page.mouse.move(handle.x + handle.width / 2, y + 2000, { steps: 4 });
    await page.mouse.up();
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    expect(await h('.console-panel')).toBeGreaterThanOrEqual(129);
    // Double-click puts it back
    await page.locator('#codeResizer').dblclick();
    expect(Math.abs(await h('#codeTestsEd') - was)).toBeLessThanOrEqual(2);

    // Collapsed, the panel is its head, the code takes the room, nothing scrolls
    await page.click('#foldCode');
    await expect(page.locator('#foldCode')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#codeResults')).toBeHidden();
    await expect(page.locator('#codeSummary')).toBeAttached();
    expect(await h('#codeTestsEd')).toBeGreaterThan(was + 100);
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    await page.click('#foldCode');
    await expect(page.locator('#codeResults')).toBeVisible();
    expect(Math.abs(await h('#codeTestsEd') - was)).toBeLessThanOrEqual(2);
    expect(errors).toEqual([]);
  });

  test('Coverage folds with the rest of the panel', async ({ page }) => {
    await openApp(page);
    await setMode(page, 'python');
    await page.click('.code-seg [data-codetab="coverage"]');
    await expect(page.locator('#codeRanking')).toBeVisible();
    await page.click('#foldCode');
    await expect(page.locator('#codeRanking')).toBeHidden();
    await page.click('#foldCode');
    await expect(page.locator('#codeRanking')).toBeVisible();
  });

  test('a phone shows the source last, below the tests and their results', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page);
    await setMode(page, 'python');
    const y = async sel => (await page.locator(sel).boundingBox()).y;
    const [tests, results, source] = [await y('.code-tests-panel'), await y('.console-panel'), await y('.code-module-panel')];
    expect(results).toBeGreaterThan(tests);
    expect(source).toBeGreaterThan(results);
  });

  // Practice is last; a phone under 480px gives the tabs the row, and the fold the next
  for (const [width, foldBeside] of [[480, true], [360, false]]) test(`a phone shows every tab but Create on one row, the fold ${foldBeside ? 'beside them' : 'below'}, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openApp(page);
    await setMode(page, 'python');
    const y = async sel => (await page.locator(sel).boundingBox()).y;
    const row = await y('.code-seg [data-codetab="results"]');
    for (const t of ['console', 'coverage', 'mutation', 'smells', 'practice']){
      const tab = page.locator(`.code-seg [data-codetab="${t}"]`);
      await expect(tab).toBeVisible();
      expect(Math.abs(await y(`.code-seg [data-codetab="${t}"]`) - row), `${t} is not on the first row`).toBeLessThan(5);
      expect(await tab.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(12);
    }
    await expect(page.locator('.code-seg [data-codetab="create"]')).toBeHidden();
    const fold = await page.locator('#foldCode').boundingBox(), tabs = await page.locator('.code-seg').boundingBox();
    expect(Math.abs(fold.y + fold.height / 2 - (tabs.y + tabs.height / 2)) < 8, 'the fold\'s row').toBe(foldBeside);
    for (const b of await page.locator('.code-seg button:visible').all())
      expect(await b.evaluate(el => el.scrollWidth <= el.clientWidth), `${await b.textContent()} is cut short`).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  });

  test('a phone keeps the source\'s Reset and fold beside its name, and the scores in a row below', async ({ page }) => {
    test.setTimeout(3 * PYTHON);
    await page.setViewportSize({ width: 360, height: 800 });
    await openApp(page, { mode: 'python' });
    await choose(page, 'Water');
    await ready(page);
    await page.click('.code-seg [data-codetab="coverage"]');
    await expect(page.locator('#codeBranch')).toBeVisible({ timeout: PYTHON });
    const box = sel => page.locator(sel).boundingBox();
    const name = await box('.code-module-panel h2'), head = await box('.code-module-panel .panel-head');
    for (const sel of ['#codeReset', '#foldSource'])
      expect(Math.abs((await box(sel)).y + (await box(sel)).height / 2 - (name.y + name.height / 2)), `${sel} left the name's row`).toBeLessThan(8);
    const flow = await box('.code-flowseg [data-codeview="code"]');
    for (const sel of ['#codeCov', '#codeBranch']){
      const b = await box(sel);
      expect(Math.abs(b.y - flow.y), `${sel} is not beside Code/Flow`).toBeLessThan(8);
      expect(b.x + b.width).toBeLessThanOrEqual(head.x + head.width);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  });

  test('the tests, large, link the framework\'s names they use to a search in a new tab, and close by an icon', async ({ page }) => {
    await openApp(page);
    await setMode(page, 'python');
    await chooseSetup(page, { fw: 'unittest' });
    await page.click('#codeTestsOpen');
    const link = page.locator('#cmpMine .cmp-terms a.api', { hasText: /^assertEqual$/ });
    await expect(link).toHaveAttribute('href', 'https://www.google.com/search?btnI=1&q=assertEqual%20site%3Adocs.python.org');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener/);
    // Close is an icon, named for screen readers
    const close = page.locator('#cmpClose');
    await expect(close).toHaveAttribute('aria-label', 'Close');
    await expect(close).toHaveText('');
    await close.click();
    await expect(page.locator('#cmp')).toBeHidden();
  });

  test('Tests and the source fold to their head, and going to a line opens them', async ({ page }) => {
    await openApp(page);
    await setMode(page, 'python');
    for (const [btn, ed, what] of [['#foldTests', '#codeTestsEd', 'tests'], ['#foldSource', '#codeEd', 'code']]){
      const b = page.locator(btn);
      await expect(b).toHaveAttribute('aria-label', `Collapse the ${what}`);
      await b.click();
      await expect(page.locator(ed)).toBeHidden();
      await expect(b).toHaveAttribute('aria-expanded', 'false');
      await expect(b).toHaveAttribute('aria-label', `Expand the ${what}`);
    }
    // Run stays, folded
    await expect(page.locator('#codeRun')).toBeVisible();
    // A test's name goes to its line, so the tests open again
    await page.locator('#codeResults .code-name').first().click();
    await expect(page.locator('#codeTestsEd')).toBeVisible();
    await expect(page.locator('#foldTests')).toHaveAttribute('aria-expanded', 'true');
    await page.click('#foldSource');
    await expect(page.locator('#codeEd')).toBeVisible();
  });

  test('each panel\'s Reset puts its own file back as it ships, and undo takes it back', async ({ page }) => {
    const { errors } = await openApp(page, { hash: '#python#pytest#calculator' });
    const tests = page.locator('#codeTestsEd textarea'), code = page.locator('#codeEd textarea');
    await expect(tests).toHaveValue(/^def test_adds_two_numbers\(\)/m);
    const shippedTests = await tests.inputValue(), shippedCode = await code.inputValue();
    await tests.fill('# mine\n');
    await code.fill('# mine too\n');

    await page.click('#codeTestsReset');
    await expect(tests).toHaveValue(shippedTests);
    await expect(page.locator('#toast')).toHaveText('Tests reset');
    await expect(code).toHaveValue('# mine too\n');
    await tests.focus();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(tests).toHaveValue('# mine\n');
    await page.click('#codeReset');
    await expect(code).toHaveValue(shippedCode);
    await expect(page.locator('#toast')).toHaveText('Code reset');

    // In Create, the tests go back to the names
    await page.click('.code-seg [data-codetab="create"]');
    await expect(tests).toHaveValue(/^# test_adds_two_numbers$/m);
    const skeleton = await tests.inputValue();
    await tests.fill('# mine\n');
    await page.click('#codeTestsReset');
    await expect(tests).toHaveValue(skeleton);
    expect(errors).toEqual([]);
  });

  test('runs the selected framework, says where a test failed, and can be stopped', async ({ page }) => {
    test.setTimeout(4 * PYTHON);
    const { errors } = await openApp(page, { mode: 'python' });
    await choose(page, 'Cart');
    await chooseSetup(page, { fw: 'unittest' });
    await ready(page);
    const summary = page.locator('#codeSummary'), rows = page.locator('#codeResults .test');

    await page.click('#codeRun');
    await expect(summary).toHaveText(/^All 4 tests passed in [\d.]+s$/, { timeout: PYTHON });
    await expect(summary).toHaveClass('ok');
    await expect(rows.and(page.locator('[data-state="passed"]'))).toHaveCount(4);
    // unittest's own runner, not pytest's
    await page.click('.code-seg [data-codetab="console"]');
    await expect(page.locator('#codeConsole')).toContainText('Ran 4 tests');
    await page.click('.code-seg [data-codetab="results"]');

    // A bug in the code: the coupon test fails, and its row takes you to the line
    const code = page.locator('#codeEd textarea');
    await code.fill((await code.inputValue()).replace('100 - self.discount', '100 + self.discount'));
    await page.keyboard.press('ControlOrMeta+Enter');
    await expect(summary).toHaveText(/^1 of 4 tests failed \([\d.]+s\)$/, { timeout: PYTHON });
    const failed = rows.and(page.locator('[data-state="failed"]'));
    await expect(failed.locator('.err')).toContainText('AssertionError: 44.0 != 36');
    await expect(page.locator('#codeTestsEd .hl .l.bad')).toHaveCount(1);
    await failed.locator('.code-at').click();
    const at = await page.locator('#codeTestsEd textarea').evaluate(t => t.value.slice(t.selectionStart, t.selectionEnd));
    expect(at).toBe('self.assertEqual(cart.total(), 36)');

    await expect(page.locator('#codeState')).toHaveText(/^Python 3\.\d+\.\d+ · unittest$/);
    // pytest says the same thing in its own words, and the label names its version
    await chooseSetup(page, { fw: 'pytest' });
    await expect(page.locator('#codeState')).toHaveText(/^Python 3\.\d+\.\d+ · pytest \d+\.\d+\.\d+$/);
    await page.click('#codeRun');
    await expect(summary).toHaveText(/^1 of 4 tests failed \([\d.]+s\)$/, { timeout: PYTHON });
    await expect(failed.locator('.err')).toContainText('assert 44.0 == 36');
    await page.click('.code-seg [data-codetab="console"]');
    await expect(page.locator('#codeConsole')).toContainText('test session starts');
    await page.click('.code-seg [data-codetab="results"]');

    // One test runs on its own, and the others keep what they had
    await rows.first().locator('.run-one').click();
    await expect(summary).toHaveText(/^The test passed in [\d.]+s$/, { timeout: PYTHON });
    await expect(failed).toHaveCount(1);

    // A test that never ends is stopped, and Python comes back for the next run
    const tests = page.locator('#codeTestsEd textarea');
    await tests.fill('def test_forever():\n    while True:\n        pass\n');
    await expect(page.locator('#codeCount')).toHaveText('1 test');
    await page.click('#codeRun');
    // While it runs, Run tests is Stop
    await expect(page.locator('#codeRun .lbl')).toHaveText('Stop');
    await page.waitForTimeout(500);
    await page.click('#codeRun');
    await expect(page.locator('#codeRun .lbl')).toHaveText('Run tests');
    await expect(summary).toHaveText('Stopped. 0 of 1 test passed.');
    await tests.fill('def test_quick():\n    assert True\n');
    await page.click('#codeRun');
    await expect(summary).toHaveText(/^The test passed in [\d.]+s$/, { timeout: PYTHON });
    expect(errors).toEqual([]);
  });

  test('Repeat runs the tests several times, and a test that went both ways says so', async ({ page }) => {
    test.setTimeout(2 * PYTHON);
    const { errors } = await openApp(page, { mode: 'python' });
    await ready(page);
    // Python's files outlive a run, so this test passes and fails by turns
    await page.locator('#codeTestsEd textarea').fill([
      'import os', '', 'def test_steady():', '    assert True', '',
      'def test_flips():', "    there = os.path.exists('/tmp/flip')",
      "    if there: os.remove('/tmp/flip')", "    else: open('/tmp/flip', 'w').close()", '    assert not there', ''
    ].join('\n'));
    await page.selectOption('#codeRepeat', '5');
    expect(await codeRun(page)).toMatch(/^8 of 10 runs passed over 5 repetitions \([\d.]+s\)$/);
    await expect(page.locator('#codeSummary')).toHaveClass('bad');
    const rows = page.locator('#codeResults .test');
    await expect(rows.nth(0).locator('.hist i.h-pass')).toHaveCount(5);
    await expect(rows.nth(0).locator('.flaky')).toBeHidden();
    await expect(rows.nth(1).locator('.hist i')).toHaveCount(5);
    await expect(rows.nth(1).locator('.hist i.h-fail')).toHaveCount(2);
    await expect(rows.nth(1).locator('.flaky')).toBeVisible();
    await page.click('.code-seg [data-codetab="console"]');
    await expect(page.locator('#codeConsole')).toContainText('Repetition 5 of 5');

    // Once, the head says it the usual way and the bars go
    await page.selectOption('#codeRepeat', '1');
    expect(await codeRun(page)).toMatch(/^1 of 2 tests failed/);
    await expect(page.locator('#codeResults .hist i')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('every run measures which lines of the code ran, and the Coverage tab shades them in the code', async ({ page }) => {
    test.setTimeout(3 * PYTHON);
    const { errors } = await openApp(page, { mode: 'python' });
    await choose(page, 'Bank account');
    await chooseSetup(page, { fw: 'unittest' });
    await ready(page);
    const tab = t => page.click(`.code-seg [data-codetab="${t}"]`), score = page.locator('#codeCov'), branch = page.locator('#codeBranch');
    const note = page.locator('#codeCovNote');
    const lines = cls => page.locator(`#codeEd .hl .l.${cls}`);
    const texts = cls => lines(cls).evaluateAll(ls => ls.map(l => l.textContent.trim()));
    const code = page.locator('#codeEd textarea');
    await expect(page.locator('#codeConsole')).toHaveText('Press Run to run the tests.');
    // The Coverage check is on top of the code in every tab, off to start with
    const covShow = page.locator('#codeCovShow');
    await expect(covShow).toBeVisible();
    await expect(covShow).not.toBeChecked();

    // Measured on every run, and the code stays plain until the tab is open or the check on
    await codeRun(page);
    await expect(score).toBeHidden();
    await expect(lines('cov-hit')).toHaveCount(0);
    await covShow.check();
    await expect(lines('cov-hit')).toHaveCount(11);
    await expect(score).toBeHidden();
    await covShow.uncheck();
    await expect(lines('cov-hit')).toHaveCount(0);
    await tab('coverage');
    // The tab shows coverage anyway: its check says so and cannot be turned off
    await expect(covShow).toBeChecked();
    await expect(covShow).toBeDisabled();
    await expect(score).toHaveText(/^Line: 84%\s*\(11 of 13\)$/);
    await expect(score).toHaveAttribute('data-band', 'warn');
    await expect(branch).toHaveText(/^Branch: 50%\s*\(2 of 4\)$/);
    await expect(branch).toHaveAttribute('data-band', 'bad');
    // By lines: each ran or did not
    await expect(score).toHaveAttribute('aria-pressed', 'true');
    await expect(lines('cov-hit')).toHaveCount(11);
    await expect(lines('cov-part')).toHaveCount(0);
    expect(await texts('cov-miss')).toEqual(['raise ValueError("Deposit must be positive")', 'self.balance -= amount']);
    // By branches: only the lines with one, and each if ran but only ever one way
    await branch.click();
    await expect(branch).toHaveAttribute('aria-pressed', 'true');
    expect(await texts('cov-part')).toEqual(['if amount <= 0:', 'if amount > self.balance:']);
    await expect(lines('cov-hit')).toHaveCount(0);
    await expect(lines('cov-miss')).toHaveCount(0);

    // The flow of each method with a branch, coloured the same way; a box takes you to its line
    const flow = page.locator('#codeFlow');
    await page.click('[data-codeview="flow"]');
    await expect(page.locator('#codeEd')).toBeHidden();
    await expect(flow.locator('.flow-fn h3')).toHaveText(['Account.deposit', 'Account.withdraw']);
    const box = line => flow.locator(`.fnode[data-line="${line}"]`);
    await expect(box(9)).toHaveClass(/\bdec part\b/);
    await expect(box(10)).toHaveClass(/\bmiss\b/);
    await score.click();
    await expect(box(9)).toHaveClass(/\bdec hit\b/);
    await box(10).click();
    await expect(page.locator('#codeEd')).toBeVisible();
    expect(await code.evaluate(t => t.value.slice(t.selectionStart, t.selectionEnd))).toBe('raise ValueError("Deposit must be positive")');
    await page.click('[data-codeview="flow"]');
    // On another tab, the code is plain, and the flow goes with the scores
    await tab('results');
    await expect(page.locator('#codeEd')).toBeVisible();
    await expect(flow).toBeHidden();
    await expect(page.locator('.code-flowseg')).toBeHidden();
    await expect(lines('cov-miss')).toHaveCount(0);
    await expect(score).toBeHidden();
    await expect(branch).toBeHidden();

    // An edit moves the lines, so the measure waits for the next run, and says so
    await tab('coverage');
    await code.fill((await code.inputValue()) + '\n');
    await expect(note).toHaveText('Run the tests again...');
    await expect(lines('cov-miss')).toHaveCount(0);
    await expect(score).toBeHidden();

    // One test on its own measures only what it ran
    await tab('results');
    await page.locator('#codeResults .test').first().locator('.run-one').click();
    await expect(page.locator('#codeSummary')).toHaveText(/^The test passed/, { timeout: PYTHON });
    await tab('coverage');
    await expect(lines('cov-miss')).not.toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('the Mutation tab changes the code in small ways and says which changes the tests caught', async ({ page }) => {
    test.setTimeout(3 * PYTHON);
    const { errors } = await openApp(page, { mode: 'python' });
    await choose(page, 'Bank account');
    await chooseSetup(page, { fw: 'unittest' });
    await ready(page);
    const panel = page.locator('#codeMutation'), runBtn = panel.locator('.mut-run'), score = panel.locator('.mut-score');
    const group = state => panel.locator(`.bug-group[data-state="${state}"]`);
    await page.click('.code-seg [data-codetab="mutation"]');
    await expect(panel).not.toContainText('Run mutations to change the code');
    // Before a run, what a run would try, none of it checked yet
    await expect(score).toHaveText('6 mutations');
    await expect(group('unchecked').locator('.mut-row')).toHaveCount(6);
    await expect(runBtn).toHaveText('Run mutations');
    // and the list follows the code
    const codeTa = page.locator('#codeEd textarea');
    await codeTa.evaluate(t => { t.value = t.value.replace('self.balance += amount', 'self.balance += amount * 1'); t.dispatchEvent(new Event('input')); });
    await expect(score).toHaveText(/^[7-9] mutations$/);
    await codeTa.evaluate(t => { t.value = t.value.replace('self.balance += amount * 1', 'self.balance += amount'); t.dispatchEvent(new Event('input')); });
    await expect(score).toHaveText('6 mutations');

    // Inject puts one into the code, to run by hand, and Repair takes it out
    const plus = group('unchecked').locator('.bug-row', { hasText: '+= → -=' });
    await plus.locator('.mut-inject').click();
    await expect(codeTa).toHaveValue(/self\.balance -= amount\n\n {4}def withdraw/);
    await expect(plus).toContainText('in the code now');
    await expect(page.locator('#codeEd .hl .l.bad')).toHaveCount(1);
    await page.click('#codeRun');
    await expect(page.locator('#codeSummary')).toHaveText(/^1 of 3 tests failed/, { timeout: PYTHON });
    await expect(score).toHaveText('6 mutations');
    await plus.locator('.mut-inject').click();
    await expect(codeTa).toHaveValue(/self\.balance \+= amount\n\n {4}def withdraw/);
    await expect(plus).not.toContainText('in the code now');
    // and ⌘/Ctrl+Z takes one out as well
    await plus.locator('.mut-inject').click();
    await codeTa.focus();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(codeTa).toHaveValue(/self\.balance \+= amount\n\n {4}def withdraw/);
    await expect(plus.locator('.mut-inject')).toHaveText('Inject');

    await runBtn.click();
    await expect(runBtn).toHaveText('Run mutations', { timeout: PYTHON });
    await expect(score).toHaveText('1 of 6 mutations killed (16%)');
    await expect(score).toHaveAttribute('data-band', 'bad');
    await expect(group('escaped').locator('.mut-row')).toHaveCount(4);
    await expect(group('caught').locator('.mut-what')).toHaveText(['+= → -=']);
    // A bug before the number of each line a mutation survived on, and a red edge at the line's start, unshaded
    await expect(page.locator('#codeEd .gutter div.survived')).toHaveText(['6', '10', '15']);
    expect(await page.locator('#codeEd .gutter div.survived').first().evaluate(l => getComputedStyle(l, '::before').maskImage)).toMatch(/svg/);
    expect(await page.locator('#codeEd .hl .l.survived').first().evaluate(l => getComputedStyle(l).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
    await expect(page.locator('#codeEd .hl .l.survived')).toHaveCount(3);
    // and a check, just the icon, on the line one was killed on
    await expect(page.locator('#codeEd .hl .l.killed')).toHaveText(['        self.balance += amount']);
    expect(await page.locator('#codeEd .gutter div.killed').evaluate(l => getComputedStyle(l, '::before').maskImage)).toMatch(/svg/);
    // The Coverage check shades the code by lines, and off takes it away
    const covShow = page.locator('#codeCovShow');
    await expect(covShow).toBeVisible();
    await expect(covShow).not.toBeChecked();
    await expect(page.locator('#codeEd .hl .l.cov-hit')).toHaveCount(0);
    await covShow.check();
    await expect(page.locator('#codeCovNote')).toHaveText(/Run the tests again/);
    await page.click('#codeRun');
    await expect(page.locator('#codeEd .hl .l.cov-miss')).toHaveText([/raise ValueError/, /self\.balance -= amount/], { timeout: PYTHON });
    // A survived line covered reads green, with its red edge and its bug
    const six = page.locator('#codeEd .hl .l').nth(5);
    await expect(six).toHaveClass(/survived/);
    await expect(six).toHaveClass(/cov-hit/);
    expect(await six.evaluate(l => getComputedStyle(l).boxShadow)).toMatch(/inset/);
    await expect(page.locator('#codeEd .hl .l.survived')).toHaveCount(3);
    // Only while the tab is open
    await page.click('.code-seg [data-codetab="results"]');
    await expect(page.locator('#codeEd .hl .l.survived')).toHaveCount(0);
    await expect(page.locator('#codeEd .hl .l.survived')).toHaveCount(0);
    await page.click('.code-seg [data-codetab="mutation"]');
    await expect(page.locator('#codeEd .hl .l.survived')).toHaveCount(3);
    await expect(page.locator('#codeEd .hl .l.cov-hit').first()).toBeVisible();
    await expect(page.locator('#codeCov')).toBeHidden();
    await covShow.uncheck();
    await expect(page.locator('#codeEd .hl .l.cov-hit')).toHaveCount(0);
    // See operators opens a dialog of what a mutation can change, one per row with an example
    const info = page.getByRole('dialog', { name: 'Mutation operators' });
    await panel.locator('[data-mutview="operators"]').click();
    await expect(info.locator('.mut-ops tbody tr')).toHaveCount(11);
    await expect(info.locator('.mut-ops tbody tr').first()).toHaveText('Relationalx < 10 → x <= 10');
    await page.keyboard.press('Escape');
    await expect(info).toBeHidden();
    await expect(panel.locator('[data-mutview="operators"]')).toBeFocused();
    await expect(group('escaped').locator('.mut-row')).toHaveCount(4);
    // No test withdraws successfully, so nothing could catch a change there
    await expect(group('unrun').locator('.mut-text')).toHaveText(['self.balance -= amount']);
    // One mutation can be run alone, and the others keep what they said
    const boundary = group('escaped').locator('.bug-row', { hasText: '> → >=' });
    await boundary.locator('.mut-one').click();
    await expect(runBtn).toHaveText('Run mutations', { timeout: PYTHON });
    await expect(group('escaped').locator('.mut-row')).toHaveCount(4);
    await expect(score).toHaveText('1 of 6 mutations killed (16%)');
    // A row takes you to the line it changed
    await group('escaped').locator('.mut-row', { hasText: '<= → <' }).click();
    const code = page.locator('#codeEd textarea');
    expect(await code.evaluate(t => t.value.slice(t.selectionStart, t.selectionEnd))).toBe('if amount <= 0:');

    // A test for the boundary catches the < mutation, and an edit makes the last run stale
    const tests = page.locator('#codeTestsEd textarea');
    await tests.evaluate(t => {
      t.value = t.value.replace('class AccountTest(unittest.TestCase):\n', 'class AccountTest(unittest.TestCase):\n    def test_zero_is_refused(self):\n        with self.assertRaises(ValueError):\n            Account(100).deposit(0)\n\n');
      t.dispatchEvent(new Event('input'));
    });
    await expect(panel).toContainText('changed after this run');
    await expect(page.locator('#codeEd .hl .l.survived')).toHaveCount(0);
    await runBtn.click();
    await expect(runBtn).toHaveText('Run mutations', { timeout: PYTHON });
    await expect(group('caught').locator('.mut-what')).toHaveText(['<= → <', '+= → -=']);
    // Line 10 has one of each now: a check and a bug
    const ten = page.locator('#codeEd .gutter div').nth(9);
    await expect(ten).toHaveClass(/killed/);
    await expect(ten).toHaveClass(/survived/);
    expect(await ten.evaluate(l => [getComputedStyle(l, '::before').maskImage, getComputedStyle(l, '::after').maskImage].every(m => /svg/.test(m)))).toBe(true);

    // A failing test leaves nothing to judge by, so the run refuses
    await tests.evaluate(t => { t.value = t.value.replace('150)', '151)'); t.dispatchEvent(new Event('input')); });
    await runBtn.click();
    await expect(panel).toContainText('The tests must all pass first', { timeout: PYTHON });
    await expect(runBtn).toBeEnabled();

    expect(errors).toEqual([]);
  });

  test('a mutation over several lines is injected in place, and Repair puts every line back', async ({ page }) => {
    test.setTimeout(3 * PYTHON);
    const { errors } = await openApp(page, { mode: 'python' });
    await choose(page, 'Password check');
    await ready(page);
    const panel = page.locator('#codeMutation'), rows = panel.locator('.bug-group[data-state="unchecked"] .bug-row');
    await page.click('.code-seg [data-codetab="mutation"]');
    await expect(rows.first()).toBeVisible({ timeout: PYTHON });
    // Every mutation can be injected, the ones on the return over several lines too
    await expect(rows.locator('.mut-inject')).toHaveCount(await rows.count());
    const code = page.locator('#codeEd textarea'), was = await code.inputValue();
    // and → or swaps both, where they are written, keeping the lines
    const or = rows.filter({ hasText: 'and → or' });
    await or.locator('.mut-inject').click();
    await expect(code).toHaveValue(/>= 8\n {8}or any\(c\.isdigit\(\) for c in password\)\n {8}or any\(/);
    expect((await code.inputValue()).split('\n')).toHaveLength(was.split('\n').length);
    await expect(page.locator('#codeEd .hl .l.bad')).toHaveCount(2);
    await or.locator('.mut-inject').click();
    await expect(code).toHaveValue(was);
    // returns None takes the whole return, and leaves its other lines blank
    const none = rows.filter({ hasText: 'returns None' });
    await none.locator('.mut-inject').click();
    await expect(code).toHaveValue(/^def is_strong\(password\):\n {4}return None\n\n\n\n\n/);
    await page.click('#codeRun');
    await expect(page.locator('#codeSummary')).toHaveText(/failed/, { timeout: PYTHON });
    await none.locator('.mut-inject').click();
    await expect(code).toHaveValue(was);
    expect(errors).toEqual([]);
  });

  test('the Smells tab finds the site modes\' four smells in Python tests, as they are typed', async ({ page }) => {
    test.setTimeout(3 * PYTHON);
    const { errors } = await openApp(page, { mode: 'python' });
    await choose(page, 'Bank account');
    await chooseSetup(page, { fw: 'unittest' });
    await ready(page);
    const panel = page.locator('#codeSmells'), score = panel.locator('.smell-score');
    const group = id => panel.locator(`.smell-group[data-smell="${id}"]`);
    const tests = page.locator('#codeTestsEd textarea');
    const edit = (from, to) => tests.evaluate((t, [a, b]) => { t.value = t.value.replace(a, b); t.dispatchEvent(new Event('input')); }, [from, to]);
    await page.click('.code-seg [data-codetab="smells"]');
    // Every test opens by making the same account
    await expect(score).toHaveText('1 smell in 3 tests');
    await expect(group('duplication-of-setup').locator('.smell-what')).toHaveText(['account = Account(100)']);
    await expect(group('duplication-of-setup').locator('.smell-why')).toContainText('Move those lines to setUp.');

    // A test that checks nothing, and one that checks too much
    await edit('    def test_deposit_adds_to_the_balance(self):\n', [
      '    def test_nothing(self):', '        account = Account(100)', '        account.deposit(1)', '',
      '    def test_everything(self):', '        account = Account(100)',
      ...Array.from({ length: 6 }, (_, i) => `        self.assertEqual(account.balance, ${100 + i * 0})`), '',
      '    def test_deposit_adds_to_the_balance(self):', ''].join('\n'));
    await expect(group('unknown-test').locator('.smell-what')).toHaveText(['test_nothing']);
    await expect(group('assertion-roulette').locator('.smell-m')).toHaveText(['6 checks in one test']);
    await group('unknown-test').locator('.smell-line').click();
    expect(await tests.evaluate(t => t.value.slice(t.selectionStart, t.selectionEnd))).toBe('def test_nothing(self):');

    // setUp making something no test uses
    await edit('class AccountTest(unittest.TestCase):\n', 'class AccountTest(unittest.TestCase):\n    def setUp(self):\n        self.x = 1\n\n');
    await expect(group('general-fixture').locator('.smell-what')).toHaveText(['self.x = 1']);
    await expect(group('general-fixture').locator('.smell-m')).toHaveText(['used by no test']);

    // A file that does not parse has nothing to say
    await edit('def test_nothing(self):', 'def test_nothing(self:');
    await expect(panel).toContainText('Fix the tests first');

    // pytest: a fixture a test replaces at once
    await chooseSetup(page, { fw: 'pytest' });
    await expect(score).toHaveText('1 smell in 3 tests');
    await edit('def test_deposit_adds_to_the_balance', [
      '@pytest.fixture', 'def account():', '    return Account(100)', '', '', 'def test_given(account):', '    account = Account(5)',
      '    assert account.balance == 5', '', '', 'def test_deposit_adds_to_the_balance'].join('\n'));
    await expect(group('general-fixture').locator('.smell-what')).toHaveText(['def account():']);
    await expect(group('general-fixture').locator('.smell-why')).toHaveText('Give a test only the fixtures it uses.');

    expect(errors).toEqual([]);
  });

  test('the All examples tab lists every smell and the Python examples that have one', async ({ page }) => {
    test.setTimeout(3 * PYTHON);
    const { errors } = await openApp(page, { mode: 'python' });
    await ready(page);
    const panel = page.locator('#codeSmells'), score = panel.locator('.smell-score');
    const group = id => panel.locator(`.smell-group[data-smell="${id}"]`);
    await page.click('.code-seg [data-codetab="smells"]');
    await panel.locator('[data-codesmells="all"]').click();
    await expect(panel.locator('[data-codesmells="all"]')).toHaveAttribute('aria-pressed', 'true');
    // Bank account and Cart repeat their setup, on purpose
    await expect(score).toHaveText(/^\d+ of 86 examples have one$/);
    await expect(group('duplication-of-setup').locator('.smell-what')).toContainText(['Cart', 'Bank account']);
    // Every smell is named, whether or not an example has it, the most common first
    await expect(panel.locator('.smell-group')).toHaveCount(4);
    const counts = await panel.locator('.smell-group').evaluateAll(gs => gs.map(g => Number(g.querySelector('.list-n')?.textContent) || 0));
    expect(counts).toEqual([...counts].sort((a, b) => b - a));

    // A row opens the example at its line, on This example
    await group('duplication-of-setup').locator('.smell-line', { hasText: 'Bank account' }).click();
    await expect(page.locator('#codeTestsFile')).toHaveText('test_bank_account.py');
    await expect(panel.locator('[data-codesmells="all"]')).toHaveAttribute('aria-pressed', 'false');
    const tests = page.locator('#codeTestsEd textarea');
    expect(await tests.evaluate(t => t.value.slice(t.selectionStart, t.selectionEnd))).toBe('account = Account(100)');

    // See smells opens a dialog of only the smells, each with what it means
    const smellInfo = page.getByRole('dialog', { name: 'Test smells' });
    await panel.locator('[data-codesmells="catalog"]').click();
    await expect(smellInfo.locator('.smell-cat tbody tr')).toHaveCount(4);
    await smellInfo.getByRole('button', { name: 'Close' }).click();
    await expect(smellInfo).toBeHidden();

    // pytest has its own list
    await chooseSetup(page, { fw: 'pytest' });
    await panel.locator('[data-codesmells="all"]').click();
    await expect(group('duplication-of-setup').locator('.smell-why')).toContainText('a fixture');
    await expect(group('duplication-of-setup').locator('.smell-what')).toContainText(['Cart', 'Bank account']);
    expect(errors).toEqual([]);
  });

  test('the Coverage tab shows this example\'s, and ranks every example by how much of it the tests run', async ({ page }) => {
    test.setTimeout(3 * PYTHON);
    const { errors } = await openApp(page, { mode: 'python' });
    await ready(page);
    const panel = page.locator('#codeRanking'), rows = panel.locator('.rank-row');
    // Before Mutation
    const tabs = await page.locator('.code-seg [data-codetab]').evaluateAll(bs => bs.map(b => b.dataset.codetab));
    expect(tabs.indexOf('coverage')).toBe(tabs.indexOf('mutation') - 1);
    await page.click('.code-seg [data-codetab="coverage"]');
    // This example first, measured by running its tests as the tab opens
    await expect(panel.locator('[data-codecov="all"]')).toHaveAttribute('aria-pressed', 'false');
    await expect(rows).toHaveCount(1, { timeout: PYTHON });
    await expect(rows.locator('.rank-line')).toHaveText('counter.py');
    await expect(rows.locator('.rank-lines')).toHaveText('100%');
    await expect(panel.locator('.rank-missed .list-note')).toHaveText('Every line ran, and every branch went both ways.');
    // See coverage opens a dialog that says what lines and branches mean
    const info = page.getByRole('dialog', { name: 'Line and branch coverage' });
    await panel.locator('[data-codecov="about"]').click();
    await expect(info.getByRole('heading')).toHaveText(['Line and branch coverage', 'Line coverage', 'Branch coverage', '100% is not enough']);
    await page.keyboard.press('Escape');
    await expect(info).toBeHidden();

    // All examples runs every example as it is chosen
    await panel.locator('[data-codecov="all"]').click();
    await expect(panel.locator('.rank-score')).toHaveText(/^\d+ of 86 files fully covered$/, { timeout: PYTHON });
    await expect(rows).toHaveCount(86);
    const pcts = await panel.locator('.rank-lines').allTextContents();
    expect(pcts.map(parseFloat)).toEqual(pcts.map(parseFloat).sort((a, b) => b - a));
    // Water teaches coverage: its tests leave a line unrun
    const water = rows.filter({ hasText: 'water.py' });
    await expect(water.locator('.rank-lines')).not.toHaveText('100%');
    // A column for lines and one for branches, under a header
    await expect(panel.locator('th')).toHaveText(['File', 'Lines', 'Branches']);
    await expect(water.locator('.rank-branches')).toHaveText(/^\d+%$/);

    // A row opens that example's source, on This example, with what its tests never ran
    await water.locator('.rank-line').click();
    await expect(page.locator('#codeFile')).toHaveText('water.py');
    await expect(page.locator('#codeEd textarea')).toBeFocused();
    await expect(panel.locator('[data-codecov="all"]')).toHaveAttribute('aria-pressed', 'false');
    await expect(rows.locator('.rank-line')).toHaveText('water.py');
    const unrun = panel.locator('.bug-group[data-state="uncovered"] .smell-line');
    await expect(unrun.first()).toContainText('line');
    const at = Number((await unrun.first().locator('.smell-what').textContent()).match(/\d+/)[0]);
    await unrun.first().click();
    const ed = page.locator('#codeEd textarea');
    expect(await ed.evaluate(t => t.value.slice(0, t.selectionStart).split('\n').length)).toBe(at);
    // Back on All examples, the ranking is still up to date, so nothing runs
    await panel.locator('[data-codecov="all"]').click();
    await expect(rows).toHaveCount(86);
    await expect(panel.locator('.rank-score')).toHaveText(/^\d+ of 86 files fully covered$/);
    // An edit makes it stale, so choosing it again measures again
    await panel.locator('[data-codecov="all"]').click();
    await ed.evaluate(t => { t.value += '\n'; t.dispatchEvent(new Event('input')); });
    await expect(panel.locator('.list-note')).toHaveText('The code changed after the last run. Run the tests to measure it again.');
    await panel.locator('[data-codecov="all"]').click();
    await expect(panel.locator('.rank-score')).toHaveText(/^Measuring/);
    await expect(panel.locator('.rank-score')).toHaveText(/^\d+ of 86 files fully covered$/, { timeout: PYTHON });
    await expect(panel.locator('.list-note')).toHaveCount(0);
    // The tab has no Run button: Measure all examples is what measures it, beside the ?
    await expect(panel.locator('.mut-head > button')).toHaveCount(2);
    await expect(panel.locator('.mut-head > button').last()).toHaveAttribute('data-codecov', 'about');
    expect(errors).toEqual([]);
  });

  test('All examples sorts by Lines or Branches, the most covered first, and again the other way', async ({ page }) => {
    test.setTimeout(3 * PYTHON);
    const { errors } = await openApp(page, { mode: 'python' });
    await ready(page);
    const panel = page.locator('#codeRanking'), head = col => panel.locator(`th[data-col="${col}"]`);
    await page.click('.code-seg [data-codetab="coverage"]');
    // This example's one row has nothing to sort
    await expect(panel.locator('.rank-row')).toHaveCount(1, { timeout: PYTHON });
    await expect(panel.locator('.rank-sort')).toHaveCount(0);
    await panel.locator('[data-codecov="all"]').click();
    await expect(panel.locator('.rank-score')).toHaveText(/^\d+ of 86 files fully covered$/, { timeout: PYTHON });
    const pcts = col => panel.locator(`.rank-${col}`).allTextContents();
    const nums = list => list.filter(t => t.endsWith('%')).map(parseFloat);
    const desc = list => [...list].sort((a, b) => b - a), asc = list => [...list].sort((a, b) => a - b);
    // Lines, the most covered first, to begin with
    await expect(head('lines')).toHaveAttribute('aria-sort', 'descending');
    await expect(head('branches')).toHaveAttribute('aria-sort', 'none');
    expect(nums(await pcts('lines'))).toEqual(desc(nums(await pcts('lines'))));
    // Lines again: the least covered first
    await head('lines').getByRole('button').click();
    await expect(head('lines')).toHaveAttribute('aria-sort', 'ascending');
    expect(nums(await pcts('lines'))).toEqual(asc(nums(await pcts('lines'))));
    // Branches: the most covered first, and a file with none last, whichever way
    for (const [way, order] of [['descending', desc], ['ascending', asc]]){
      await head('branches').getByRole('button').click();
      await expect(head('branches')).toHaveAttribute('aria-sort', way);
      await expect(head('lines')).toHaveAttribute('aria-sort', 'none');
      const br = await pcts('branches'), n = nums(br);
      expect(n).toEqual(order(n));
      expect(br.slice(n.length).every(t => t === '–'), 'a file with no branch is not last').toBe(true);
    }
    await expect(panel.locator('.rank-row')).toHaveCount(86);
    expect(errors).toEqual([]);
  });

  test('mutations run on every example, in both frameworks', async ({ page }) => {
    test.setTimeout(4 * PYTHON);
    const { errors } = await openApp(page, { mode: 'python' });
    await ready(page);
    await page.click('.code-seg [data-codetab="mutation"]');
    const ids = await page.evaluate(() => [...document.querySelectorAll('#tabs .tab')].map(b => b.dataset.site));
    const runBtn = page.locator('.mut-run'), problems = [];
    // Real world examples have no Create
    for (const fw of ['unittest', 'pytest']){
      await page.evaluate(fw => window.livetest.code.framework(fw), fw);
      for (const id of await mutatedCodeIds(ids, [fw])){
        await page.evaluate(id => window.livetest.code.select(id), id);
        await expect(page.locator('#codeFile')).toHaveText(`${id.replace(/-/g, '_')}.py`);
        await runBtn.click();
        await expect(runBtn).toHaveText('Run mutations', { timeout: PYTHON });
        const said = await page.locator('.mut-score').textContent();
        if (!/^\d+ of \d+ mutations killed/.test(said)) problems.push(`${fw} ${id}: ${await page.locator('#codeMutation').innerText()}`);
      }
    }
    expect(problems).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('a Real world example runs a package\'s own tests on its installed code, as the code panel has it', async ({ page }) => {
    test.setTimeout(2 * PYTHON);
    const { errors } = await openApp(page, { mode: 'python' });
    await choose(page, 'Rich truncate');
    await expect(page.locator('#codeFile')).toHaveText('text.py');
    await expect(page.locator('#codeTestsFile')).toHaveText('test_rich_truncate.py');
    await expect(page.locator('#setupList [data-lang="python"][data-fw="unittest"]')).toBeDisabled();
    // Nothing mutates a package's code
    await expect(page.locator('.code-seg [data-codetab="mutation"]')).toBeHidden();
    await expect(page.locator('.code-seg [data-codetab="create"]')).toBeHidden();
    await expect(page.locator('.code-seg [data-codetab="coverage"]')).toBeVisible();
    await ready(page);
    expect(allPassed(await codeRun(page))).toBe(9);

    // Measured in rich's own file, counted in the code panel's lines: only the crop branch never runs
    await page.click('.code-seg [data-codetab="coverage"]');
    await expect(page.locator('#codeCov')).toHaveText(/^Line: 92%\s*\(13 of 14\)$/);
    await expect(page.locator('#codeBranch')).toHaveText(/^Branch: 75%\s*\(6 of 8\)$/);
    await expect(page.locator('#codeEd .hl .l.cov-miss')).toHaveText(['self.plain = set_cell_size(self.plain, max_width)']);

    // An edit to the code is what the tests run
    const code = page.locator('#codeEd textarea');
    await code.fill((await code.inputValue()).replace('+ "…"', '+ "..."'));
    expect(await codeRun(page)).toMatch(/^5 of 9 tests failed/);
    expect(errors).toEqual([]);
  });

  test('a standard library example runs a copy of its module, as the code panel has it, and the next example the real one', async ({ page }) => {
    test.setTimeout(2 * PYTHON);
    const { errors } = await openApp(page, { mode: 'python' });
    await choose(page, 'Calendar isleap');
    await expect(page.locator('#codeFile')).toHaveText('calendar.py');
    await expect(page.locator('#setupBtn')).toHaveAttribute('data-fw', 'unittest');
    await expect(page.locator('#setupList [data-lang="python"][data-fw="pytest"]')).toBeDisabled();
    await ready(page);
    expect(allPassed(await codeRun(page))).toBe(1);
    // 2000 is a leap year only by the 400 rule
    const code = page.locator('#codeEd textarea');
    await code.fill((await code.inputValue()).replace('year % 400 == 0', 'year % 400 == 1'));
    expect(await codeRun(page)).toMatch(/^1 of 1 test failed/);
    // The module is the real one again for the next example
    await page.evaluate(() => window.livetest.code.select('calendar-monthrange'));
    await expect(page.locator('#codeFile')).toHaveText('calendar.py');
    expect(allPassed(await codeRun(page))).toBe(7);
    expect(errors).toEqual([]);
  });

  test('every Real world example passes on its installed code, in its framework, its file names linking to its source', async ({ page }) => {
    test.setTimeout(2 * PYTHON);
    const examples = await realWorldCode();
    expect(examples).toHaveLength(6);
    const { errors } = await openApp(page, { mode: 'python' });
    await ready(page);
    const failures = [];
    for (const { id, label, source } of examples){
      await page.evaluate(id => window.livetest.code.select(id), id);
      await expect(page.locator('#codeFile')).toHaveText(label);
      // Both file names link to where they come from, in a tab of their own
      await expect(page.locator('#codeFile a')).toHaveAttribute('href', source.code[0]);
      await expect(page.locator('#codeTestsFile a')).toHaveAttribute('href', source.tests[0]);
      await expect(page.locator('#codeFile a')).toHaveAttribute('target', '_blank');
      const said = await codeRun(page);
      if (!allPassed(said)) failures.push(`${id}: ${said}`);
    }
    expect(failures).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('an example written for pytest alone opens in pytest, and its tests call a real API', async ({ page }) => {
    test.setTimeout(2 * PYTHON);
    const { errors } = await openApp(page, { mode: 'python' });
    await page.evaluate(() => window.livetest.code.framework('unittest'));
    await page.evaluate(() => window.livetest.code.select('todo-api'));
    await expect(page.locator('#codeTestsFile')).toHaveText('test_todo_api.py');
    await expect(page.locator('#setupBtn')).toHaveAttribute('data-fw', 'pytest');
    await expect(page.locator('#setupList [data-lang="python"][data-fw="unittest"]')).toBeDisabled();
    await ready(page);
    expect(allPassed(await codeRun(page))).toBe(6);
    await page.evaluate(() => window.livetest.code.select('calculator'));
    await expect(page.locator('#setupList [data-lang="python"][data-fw="unittest"]')).toBeEnabled();
    await expect(page.locator('#codeFile a')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('every example passes as it ships, in both frameworks', async ({ page }) => {
    test.setTimeout(4 * PYTHON);
    const { errors } = await openApp(page, { mode: 'python' });
    await ready(page);
    const ids = await page.evaluate(() => [...document.querySelectorAll('#tabs .tab')].map(b => b.dataset.site));
    expect(ids).toHaveLength(88);
    const failures = [];
    for (const fw of ['unittest', 'pytest']){
      await page.evaluate(fw => window.livetest.code.framework(fw), fw);
      for (const id of await steadyCodeIds(ids, [fw])){
        await page.evaluate(id => window.livetest.code.select(id), id);
        await expect.poll(() => page.evaluate(() => window.livetest.code.state().example)).toBe(id);
        await expect(page.locator('#codeFile')).not.toBeEmpty();
        const n = Number((await page.locator('#codeCount').textContent()).split(' ')[0]);
        const said = await codeRun(page);
        // a parametrized test runs once per case, so pytest may count more;
        // a skipped test did not run, so it is not counted
        const skipped = await page.locator('#codeResults .test[data-state="skipped"]').count();
        if (!(allPassed(said) >= n - skipped)) failures.push(`${fw} ${id}: ${said}`);
      }
    }
    expect(failures).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('Create starts from the names, sorts them as you write, and Check says what a test misses', async ({ page }) => {
    test.setTimeout(2 * PYTHON);
    const { errors } = await openApp(page, { hash: '#python-create#pytest#calculator' });
    await expect(page.locator('.area-seg [data-area="code"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#setupBtn')).toHaveAttribute('data-lang', 'python');
    await expect(page.locator('.code-seg [data-codetab="create"]')).toHaveAttribute('aria-pressed', 'true');
    const tests = page.locator('#codeTestsEd textarea');
    await chooseSetup(page, { fw: 'unittest' });
    await expect(tests).toHaveValue(/^import unittest\nfrom calculator import add, subtract, multiply, divide\n\n\n# test_calculator\n/);
    const group = state => page.locator(`#codeCreate .create-group[data-state="${state}"] .create-what`);
    await expect(group('todo')).toHaveText([
      'test_calculator', 'test_add', 'test_subtract', 'test_multiply', 'test_divide', 'test_adds_two_numbers', 'test_adds_negative_numbers', 'test_subtracts_two_numbers', 'test_multiplies_two_numbers', 'test_divides_into_a_decimal', 'test_divides_into_an_integer', 'test_refuses_to_divide_by_zero']);
    await expect(page.locator('.brief-score')).toHaveText('0 of 12 done');

    // Written is DOING until checked; a weak check is told what it misses
    await tests.fill(`import unittest
from calculator import add, divide


class MyTest(unittest.TestCase):
    def test_adds_two_numbers(self):
        self.assertEqual(add(2, 3), 5)

    def test_divides_into_a_decimal(self):
        self.assertTrue(divide(10, 2))
`);
    await expect(group('nocheck')).toHaveText(['test_adds_two_numbers', 'test_divides_into_a_decimal']);
    await expect(page.locator('#codeCreate .create-group[data-state="nocheck"] .create-m').first()).toHaveText('not checked yet');
    await ready(page);
    await page.click('.brief-run');
    await expect(page.locator('.brief-run')).toHaveText('Check', { timeout: PYTHON });
    await expect(group('done')).toHaveText(['test_adds_two_numbers']);
    await expect(group('nocheck')).toHaveText(['test_divides_into_a_decimal']);
    await expect(page.locator('#codeCreate .create-group[data-state="nocheck"] .create-m')).toHaveText(/^misses 1 of \d+: line 16, \/ → \*$/);
    await expect(page.locator('.brief-score')).toHaveText('1 of 12 done');
    expect(new URL(page.url()).hash).toBe('#python-create#unittest#calculator');

    // An edit to a test makes only that one unchecked
    await tests.fill((await tests.inputValue()).replace('add(2, 3), 5', 'add(2, 2), 4'));
    await expect(group('nocheck')).toHaveText(['test_adds_two_numbers', 'test_divides_into_a_decimal']);

    // Explore keeps the example's tests, and Create gives yours back
    await page.click('.code-seg [data-codetab="results"]');
    expect(await page.evaluate(() => window.livetest.modes.get())).toBe('python');
    await expect(tests).toHaveValue(/class CalculatorTest/);
    await expect(page.locator('.code-seg [data-codetab="create"]')).toHaveAttribute('aria-pressed', 'false');
    await page.click('.code-seg [data-codetab="create"]');
    await expect(tests).toHaveValue(/class MyTest/);
    expect(errors).toEqual([]);
  });

  test('the example\'s own tests are all done in Create, in both frameworks', async ({ page }) => {
    test.setTimeout(4 * PYTHON);
    const { errors } = await openApp(page, { hash: '#python-create#pytest#counter' });
    await ready(page);
    const ids = await page.evaluate(() => [...document.querySelectorAll('#tabs .tab')].map(b => b.dataset.site));
    const tests = page.locator('#codeTestsEd textarea'), problems = [];
    // Real world examples have no Create
    for (const fw of ['unittest', 'pytest']){
      await page.evaluate(fw => window.livetest.code.framework(fw), fw);
      for (const id of await mutatedCodeIds(ids, [fw])){
        await page.evaluate(id => window.livetest.code.select(id), id);
        const file = `test_${id.replace(/-/g, '_')}.py`;
        await expect(page.locator('#codeTestsFile')).toHaveText(file);
        await expect(page.locator('.brief-score')).toHaveText(/ done$/);
        await tests.fill(await page.evaluate(u => fetch(u).then(r => r.text()), `examples/python/${id}/${fw}/${file}`));
        await page.click('.brief-run');
        await expect(page.locator('.brief-run')).toHaveText('Check', { timeout: PYTHON });
        const said = await page.locator('.brief-score').textContent();
        if (!/^All \d+ tests? written$/.test(said)) problems.push(`${fw} ${id}: ${await page.locator('#codeCreate').innerText()}`);
      }
    }
    expect(problems).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('autocomplete writes a test, and the checks the framework has', async ({ page }) => {
    test.setTimeout(2 * PYTHON);
    const { errors } = await openApp(page, { hash: '#python#pytest#calculator' });
    const tests = page.locator('#codeTestsEd textarea'), pop = page.locator('#codeAc');
    await expect(tests).toHaveValue(/import pytest/);
    // At the end of the file, on a line of its own
    await tests.evaluate(t => { t.focus(); t.setSelectionRange(t.value.length, t.value.length); });
    await page.keyboard.press('Enter');
    await page.keyboard.type('te');
    await expect(pop).toBeVisible();
    await expect(pop.locator('.ac-item').first()).toContainText('test');
    await page.keyboard.press('Enter');
    await expect(pop).toBeHidden();
    // The name is selected, so typing replaces it; the body is indented
    await page.keyboard.type('doubles');
    // Tab goes on to the body
    await page.keyboard.press('Tab');
    await page.keyboard.type('asser');
    await expect(pop.locator('.ac-item').first()).toContainText('assert');
    await page.keyboard.press('Enter');
    await page.keyboard.type('multiply(2, 3)');
    expect(await tests.inputValue()).toContain('def test_doubles():\n    assert multiply(2, 3) == expected');
    // unittest offers its own asserts, not pytest's
    await chooseSetup(page, { fw: 'unittest' });
    await expect(tests).toHaveValue(/import unittest/);
    await tests.evaluate(t => { t.focus(); const at = t.value.indexOf('self.assertEqual(add(2, 3), 5)'); t.setSelectionRange(at, at); });
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.type('        self.assertIsN');
    await expect(pop.locator('.ac-label')).toHaveText(['self.assertIsNone', 'self.assertIsNotNone']);
    await page.keyboard.press('Escape');
    await expect(pop).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('⌘/Ctrl+/ comments the selected lines, again uncomments them, and ⌘/Ctrl+Z undoes', async ({ page }) => {
    await openApp(page, { mode: 'python' });
    const tests = page.locator('#codeTestsEd textarea');
    await chooseSetup(page, { fw: 'unittest' });
    await expect(tests).toHaveValue(/import unittest/);
    await tests.evaluate(t => { t.focus(); t.setSelectionRange(0, 0); });
    await page.keyboard.press('ControlOrMeta+/');
    await expect(tests).toHaveValue(/^# import unittest\n/);
    await page.keyboard.press('ControlOrMeta+/');
    await expect(tests).toHaveValue(/^import unittest\n/);
    // Pasting into the tests is allowed, unlike in the YAML editor: nothing cancels it
    const pasteRefused = sel => page.evaluate(sel => {
      const data = new DataTransfer();
      data.setData('text/plain', '# pasted');
      const e = new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true });
      document.querySelector(sel).dispatchEvent(e);
      return e.defaultPrevented;
    }, sel);
    expect(await pasteRefused('#codeTestsEd textarea')).toBe(false);
    // ⌘/Ctrl+Z takes back each, typing too, and ⇧ puts them back
    await page.keyboard.press('ControlOrMeta+z');
    await expect(tests).toHaveValue(/^# import unittest\n/);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(tests).toHaveValue(/^import unittest\n/);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(tests).toHaveValue(/^# import unittest\n/);
    await page.keyboard.press('ControlOrMeta+z');
    const before = await tests.inputValue();
    await tests.evaluate(t => t.setSelectionRange(t.value.length, t.value.length));
    await page.keyboard.press('Enter');
    await page.keyboard.type('x = 1');
    for (let i = 0; i < 4; i++) await page.keyboard.press('ControlOrMeta+z');
    await expect(tests).toHaveValue(before);
    // and the YAML editor, in the other modes
    await setMode(page, 'explore');
    const spec = page.locator('#spec');
    await spec.evaluate(t => { t.focus(); t.setSelectionRange(0, 0); });
    const first = (await spec.inputValue()).split('\n')[0];
    await page.keyboard.press('ControlOrMeta+/');
    expect((await spec.inputValue()).split('\n')[0]).toBe(first.startsWith('#') ? first.replace(/^#\s?/, '') : '# ' + first);
    await page.keyboard.press('ControlOrMeta+z');
    expect((await spec.inputValue()).split('\n')[0]).toBe(first);
  });

  test('the tests count turns green when all passed and red when any failed', async ({ page }) => {
    await openApp(page);
    await setMode(page, 'python');
    await ready(page);
    const count = page.locator('#codeCount');
    await expect(count).toHaveText('5 tests');
    await expect(count).not.toHaveClass(/good|bad/);
    await codeRun(page);
    await expect(count).toHaveText('5 passed');
    await expect(count).toHaveClass(/good/);
    const tests = page.locator('#codeTestsEd textarea');
    await tests.fill((await tests.inputValue()) + '\n\ndef test_breaks():\n    assert False\n');
    await codeRun(page);
    await expect(count).toHaveText('1 of 6 failed');
    await expect(count).toHaveClass(/bad/);
  });

  test('the tests take half the width, and each area keeps its own dragged width', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openApp(page, { mode: 'python' });
    const w = sel => page.locator(sel).boundingBox().then(b => Math.round(b.width));
    expect(Math.abs(await w('#left') - await w('.code-module-panel'))).toBeLessThanOrEqual(2);
    await setMode(page, 'explore');
    expect(await w('#left')).toBe(480);
    const handle = await page.locator('#colResizer').boundingBox();
    const y = handle.y + 200;
    await page.mouse.move(handle.x + handle.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(handle.x + handle.width / 2 + 100, y, { steps: 4 });
    await page.mouse.up();
    expect(Math.abs(await w('#left') - 580)).toBeLessThanOrEqual(2);
    // The width dragged on a site is not Python's
    await setMode(page, 'python');
    expect(Math.abs(await w('#left') - await w('.code-module-panel'))).toBeLessThanOrEqual(2);
  });

  test('the ? opens the framework\'s basics on the one in use, with links to its docs', async ({ page }) => {
    const { errors } = await openApp(page, { hash: '#python#unittest#calculator' });
    await page.click('#guideBtn');
    const dlg = page.getByRole('dialog', { name: 'Testing framework basics' });
    await expect(dlg).toBeVisible();
    await expect(dlg.getByRole('tab', { name: 'unittest' })).toHaveAttribute('aria-selected', 'true');
    await expect(dlg.getByRole('tab', { name: 'unittest' })).toBeFocused();
    await expect(dlg.getByRole('heading', { name: 'Set up and tear down' })).toBeVisible();
    await expect(dlg.getByRole('link', { name: 'assertRaises' })).toHaveAttribute('href', /docs\.python\.org\/3\/library\/unittest\.html#unittest\.TestCase\.assertRaises$/);
    // The arrows move between frameworks
    await page.keyboard.press('ArrowLeft');
    await expect(dlg.getByRole('tab', { name: 'pytest' })).toHaveAttribute('aria-selected', 'true');
    await expect(dlg.getByRole('tabpanel')).toContainText('pytest.raises');
    // An idea's tab shows that idea in every framework, and no framework is selected
    await dlg.getByRole('tab', { name: 'Expect an error' }).click();
    await expect(dlg.getByRole('tab', { name: 'pytest' })).toHaveAttribute('aria-selected', 'false');
    await expect(dlg.getByRole('tabpanel', { name: 'Expect an error' }).getByRole('heading')).toHaveText(['pytest', 'unittest', 'Jasmine', 'Mocha']);
    await expect(dlg.getByRole('tabpanel')).toContainText('assertRaises');
    await expect(dlg.getByRole('tabpanel')).not.toContainText('@pytest.fixture');
    await page.keyboard.press('ArrowRight');
    await expect(dlg.getByRole('tab', { name: 'Set up and tear down' })).toBeFocused();
    await expect(dlg.getByRole('tabpanel')).toContainText('beforeEach');
    // A framework's tab brings back its whole page
    await dlg.getByRole('tab', { name: 'unittest' }).click();
    await expect(dlg.getByRole('tab', { name: 'Set up and tear down' })).toHaveAttribute('aria-selected', 'false');
    await expect(dlg.getByRole('tabpanel', { name: 'unittest' }).getByRole('heading', { name: '1. Write a test' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dlg).toBeHidden();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });

  test('Test and Fixture write a test and autouse fixtures where they belong, and the tests run', async ({ page }) => {
    test.setTimeout(2 * PYTHON);
    const { errors } = await openApp(page, { hash: '#python#pytest#counter' });
    const tests = page.locator('#codeTestsEd textarea');
    await add(page, 'Test');
    // The name is selected, and Tab goes on to the body
    await expect(tests).toBeFocused();
    await page.keyboard.type('starts_empty');
    await page.keyboard.press('Tab');
    await page.keyboard.type('assert Counter().value == 0');
    await expect(tests).toHaveValue(/\n\n\ndef test_starts_empty\(\):\n {4}assert Counter\(\)\.value == 0\n$/);
    // Each item's tooltip names the framework's own
    await page.click('#codeAddBtn');
    await expect(page.getByRole('menuitem', { name: 'Before all' })).toHaveAttribute('title', /module fixture/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#codeAddBtn')).toBeFocused();
    await add(page, 'Before');
    await add(page, 'After');
    await add(page, 'Before all');
    await expect(tests).toHaveValue(/^import pytest\nfrom counter import Counter\n\n\n@pytest\.fixture\(scope="module", autouse=True\)\ndef before_and_after_all\(\):\n {4}pass\n {4}yield\n\n\n@pytest\.fixture\(autouse=True\)\ndef before_and_after_each\(\):\n {4}pass\n {4}yield\n {4}pass\n\n\ndef test_starts_at_zero/);
    await ready(page);
    expect(allPassed(await codeRun(page))).toBe(6);
    // Parametrize: one test, parametrized, that runs once per case
    await add(page, 'Parametrize');
    await expect(tests).toHaveValue(/@pytest\.mark\.parametrize\("given, expected"/);
    expect(allPassed(await codeRun(page))).toBe(8);
    // Close to, and Mocking's: monkeypatch asked for by the test, a mock, and its call checked
    await tests.evaluate(t => { const at = t.value.indexOf('assert Counter().value == 0'); t.focus(); t.setSelectionRange(at, at); });
    await add(page, 'Close to');
    await page.keyboard.type('0.1 + 0.2');
    await add(page, 'Replace');
    await expect(tests).toHaveValue(/def test_starts_empty\(monkeypatch\):\n {4}assert Counter\(\)\.value == 0\n {4}assert 0\.1 \+ 0\.2 == pytest\.approx\(expected\)\n {4}monkeypatch\.setattr\(module, "name", value\)\n/);
    await add(page, 'Mock');
    await page.keyboard.type('1');
    await add(page, 'Called with');
    await expect(tests).toHaveValue(/^from unittest\.mock import Mock\n[\s\S]*\n {4}monkeypatch\.setattr\(module, "name", value\)\n {4}mock = Mock\(return_value=1\)\n {4}mock\.assert_called_once_with\(args\)\n/);
    expect(errors).toEqual([]);
  });

  test('New saved as a file is listed under New, keeps every edit, and is deleted, by Reset too', async ({ page }) => {
    const { errors } = await openApp(page, { mode: 'python' });
    const code = page.locator('#codeEd textarea'), tests = page.locator('#codeTestsEd textarea'), save = page.locator('#saveFile');
    // Only New and its files have it
    await expect(save).toBeHidden();
    await page.click('#srcNew');
    await expect(save).toHaveAccessibleName('Save');
    await code.fill('def double(n):\n    return n * 2\n');
    await tests.fill('from new import double\n\ndef test_doubles():\n    assert double(2) == 4\n');

    // A name is asked for, and one already taken is refused
    await save.click();
    const dlg = page.locator('#saveDlg');
    await expect(dlg).toBeVisible();
    await expect(page.locator('#saveInput')).toBeFocused();
    await page.click('#saveOk');
    await expect(page.locator('#saveError')).toHaveText('Type a name for the file.');
    await page.fill('#saveInput', 'Bank');
    await page.keyboard.press('Enter');
    await expect(dlg).toBeHidden();

    // It shows, New still pressed, linked by its id, and New's picker lists it alone
    await expect(page.locator('#siteName')).toHaveText('Bank');
    await expect(page.locator('#srcNew')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#codeFile')).toHaveText('new.py');
    await expect(code).toHaveValue(/def double/);
    await expect(save).toHaveAccessibleName('Delete');
    expect(new URL(page.url()).hash).toBe('#python#pytest#saved:bank');
    await page.click('#siteBtn');
    await expect(page.locator('#tabs .tab:not([hidden]) .tname')).toHaveText(['Bank']);
    await expect(page.locator('#siteCount')).toHaveText('1 of 1');
    await page.keyboard.press('Escape');
    // New file, in New's list, starts another, blank; a name already used is refused
    await page.click('#siteBtn');
    await page.click('#newMore');
    await expect(page.locator('#siteName')).toHaveText('New');
    await expect(code).toHaveValue('');
    await page.click('#saveFile');
    await page.fill('#saveInput', 'bank');
    await page.click('#saveOk');
    await expect(page.locator('#saveError')).toHaveText('A file is already called bank. Choose another name.');
    await page.fill('#saveInput', 'Wallet');
    await page.click('#saveOk');
    await expect(page.locator('#siteName')).toHaveText('Wallet');
    await page.click('#siteBtn');
    await expect(page.locator('#tabs .tab:not([hidden]) .tname')).toHaveText(['Bank', 'Wallet']);
    await page.keyboard.press('Escape');
    await page.click('#prevSite');
    await expect(page.locator('#siteName')).toHaveText('Bank');
    // New is a source, as Examples: pressed again it stays, and coming back opens the file last shown
    await page.click('#srcNew');
    await expect(page.locator('#siteName')).toHaveText('Bank');
    await page.click('#srcExamples');
    await expect(page.locator('#siteName')).toHaveText('Counter');
    await page.click('#srcNew');
    await expect(page.locator('#siteName')).toHaveText('Bank');

    // Every edit is kept: a reload opens it as it was left, and it runs
    await code.evaluate(t => { t.focus(); t.setSelectionRange(t.value.length, t.value.length); });
    await page.keyboard.type('\nRATE = 2\n');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('live-test-runner:saved'))).toContain('RATE = 2');
    await page.reload();
    await expect(page.locator('#siteName')).toHaveText('Bank');
    await expect(code).toHaveValue(/RATE = 2/);
    await ready(page);
    expect(allPassed(await codeRun(page))).toBe(1);
    await expect(page.locator('#siteBtn')).toHaveAttribute('data-status', 'pass');

    // Delete asks first, then it is gone, and the next one shows
    await save.click();
    await expect(page.locator('#saveHead')).toHaveText('Delete Bank?');
    await expect(page.locator('#saveCancel')).toBeFocused();
    await page.click('#saveOk');
    await expect(page.locator('#siteName')).toHaveText('Wallet');
    expect(await page.evaluate(() => window.livetest.saved.list().map(f => f.name))).toEqual(['Wallet']);
    // Reset deletes every one, and is back where the page opens, with nothing stored
    await fromMenu(page, '#reset');
    await expect(page.locator('#siteName')).toHaveText('Counter');
    expect(await page.evaluate(() => window.livetest.saved.list())).toEqual([]);
    expect(await page.evaluate(() => localStorage.getItem('live-test-runner:saved'))).toBeNull();
    await page.click('#srcNew');
    await expect(page.locator('#siteName')).toHaveText('New');
    await expect(code).toHaveValue('');
    await expect(page.locator('#siteCount')).toHaveText('No saved files yet.');
    expect(errors).toEqual([]);
  });

  test('New and its saved files switch to any language and framework, onto New there', async ({ page }) => {
    const { errors } = await openApp(page, { mode: 'python' });
    const hash = () => new URL(page.url()).hash;
    await page.click('#srcNew');
    await page.locator('#codeEd textarea').fill('def double(n):\n    return n * 2\n');
    await page.click('#saveFile');
    await page.fill('#saveInput', 'Bank');
    await page.keyboard.press('Enter');
    await expect(page.locator('#siteName')).toHaveText('Bank');
    // A saved file's other frameworks are not locked: they open New in it
    await page.click('#setupBtn');
    await expect(page.locator('#setupList [data-lang="python"][data-fw="unittest"]')).toBeEnabled();
    await chooseSetup(page, { lang: 'python', fw: 'unittest' });
    await expect(page.locator('#siteName')).toHaveText('New');
    expect(hash()).toBe('#python#unittest#new');
    // So do the other languages, from a saved file too, never an example
    await page.click('#siteBtn');
    await page.locator('#tabs .tab:not([hidden])', { hasText: 'Bank' }).click();
    await expect(page.locator('#siteName')).toHaveText('Bank');
    for (const [lang, fw, link] of [['js', 'mocha', '#javascript#mocha#new'], ['ts', 'jasmine', '#typescript#jasmine#new'], ['python', 'pytest', '#python#pytest#new']]){
      await chooseSetup(page, { lang, fw });
      await expect(page.locator('#siteName')).toHaveText('New');
      await expect(page.locator('#srcNew')).toHaveAttribute('aria-pressed', 'true');
      expect(hash()).toBe(link);
    }
    expect(errors).toEqual([]);
  });

  test('a saved file\'s Share in the top bar carries its code and tests, and opening it saves the file shared', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const { errors } = await openApp(page, { mode: 'python' });
    const code = page.locator('#codeEd textarea'), tests = page.locator('#codeTestsEd textarea');
    const hash = () => new URL(page.url()).hash;
    const names = () => page.evaluate(() => window.livetest.saved.list().map(f => f.name));
    await page.click('#srcNew');
    await code.fill('def double(n):\n    return n * 2  # ✓\n');
    await tests.fill('from new import double\n\ndef test_doubles():\n    assert double(2) == 4\n');
    await page.click('#saveFile');
    await page.fill('#saveInput', 'Bank');
    await page.keyboard.press('Enter');
    await expect(page.locator('#siteName')).toHaveText('Bank');

    // The top bar's link, on a saved file only, builds it on the click; the address keeps the short one
    const share = page.locator('#shareFile');
    await expect(share).toBeVisible();
    await expect(share).toHaveAccessibleName('Export');
    await share.click();
    await expect(page.locator('#toast')).toHaveText('Link copied! Anyone who opens it gets this file.');
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toMatch(/\/#python#pytest#saved:bank#[\w-]+$/);
    expect(hash()).toBe('#python#pytest#saved:bank');
    // The menu's Copy link stays the page's short link
    await fromMenu(page, '#share');
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
    await page.click('#srcNew');
    await page.click('#siteBtn');
    await page.click('#newMore');
    await expect(share).toBeHidden();
    await page.click('#siteBtn');
    await page.locator('#tabs .tab:not([hidden])', { hasText: 'Bank' }).click();

    // Opened where it is not saved, it is saved and shows, under its short link
    await page.evaluate(() => window.livetest.saved.removeAll());
    await page.goto('about:blank');
    await page.goto(link);
    await expect(page.locator('#siteName')).toHaveText('Bank');
    await expect(page.locator('#toast')).toHaveText('Saved as Bank');
    await expect(code).toHaveValue('def double(n):\n    return n * 2  # ✓\n');
    await expect(tests).toHaveValue(/def test_doubles/);
    expect(hash()).toBe('#python#pytest#saved:bank');
    expect(await names()).toEqual(['Bank']);

    // Pasted again, it is the same file, not another
    await page.evaluate(url => { location.href = url; }, link);
    await expect.poll(hash).toBe('#python#pytest#saved:bank');
    expect(await names()).toEqual(['Bank']);

    // One too big to share copies nothing, and says how to fix it
    await page.evaluate(() => navigator.clipboard.writeText('before'));
    await code.evaluate(t => {
      let seed = 1;
      t.value = Array.from({ length: 12000 }, () => String.fromCharCode(33 + ((seed = (seed * 1103515245 + 12345) % 2147483648) >> 16) % 94)).join('');
      t.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.click('#shareFile');
    await expect(page.locator('#toast')).toHaveText('This file is too big to share. Make its code and tests shorter, then try again.');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('before');

    // A broken one says so, and opens home
    await page.evaluate(() => { location.hash = '#python#pytest#saved:bank#broken'; });
    await expect(page.locator('#toast')).toHaveText('This link’s file couldn’t be opened. Ask for a new link.');
    await expect(page.locator('#siteName')).toHaveText('Counter');
    expect(errors).toEqual([]);
  });

  test('autocomplete in a saved file imports from New\'s module, not its id', async ({ page }) => {
    const { errors } = await openApp(page, { mode: 'python' });
    const tests = page.locator('#codeTestsEd textarea'), pop = page.locator('#codeAc');
    await page.click('#srcNew');
    await page.locator('#codeEd textarea').fill('def double(n):\n    return n * 2\n');
    await page.click('#saveFile');
    await page.fill('#saveInput', 'Bank');
    await page.keyboard.press('Enter');
    await expect(page.locator('#siteName')).toHaveText('Bank');
    await tests.fill('');
    await tests.focus();
    await page.keyboard.type('from');
    await expect(pop.locator('.ac-label').first()).toHaveText('from new import');
    await page.keyboard.press('Enter');
    await page.keyboard.type('double');
    await expect(tests).toHaveValue(/^from new import double\n/);
    // and the function it imports is offered by its name
    await page.keyboard.press('Enter');
    await page.keyboard.type('dou');
    await expect(pop.locator('.ac-label').first()).toHaveText('double');
    expect(errors).toEqual([]);
  });
});
