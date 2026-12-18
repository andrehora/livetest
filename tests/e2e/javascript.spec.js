// JS/TS mode: Jasmine, or Mocha with Chai, on JavaScript and TypeScript
// modules, run in the browser. The frameworks are the app's own (vendor/), but
// the TypeScript compiler comes from cdnjs, so the TS tests need network access.
import { test, expect } from '@playwright/test';
import { CODE_LOAD as LOAD, allPassed, codeReady, codeRun as run, openApp, setMode, steadyCodeIds, chooseSetup, unfold } from './app.mjs';

// The Tests panel's "+" menu: Import, Test, Equals, Before, …
const add = async (page, name) => {
  await page.click('#codeAddBtn');
  await page.getByRole('menuitem', { name, exact: true }).click();
};
const overflow = page => page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight);
// Language first, then framework: "JavaScript (Chrome 141) · Jasmine 7.0.2"
const ready = (page, label = /^(JavaScript \(.+\)|TypeScript [\d.]+) · (Jasmine|Mocha) \d/) => codeReady(page, label);

test.describe('JS/TS mode', () => {
  test('a phone shows the large tests alone, without Compare', async ({ page }) => {
    await openApp(page, { mode: 'python' });
    await page.setViewportSize({ width: 844, height: 390 });
    await page.click('#codeTestsOpen');
    await page.click('#cmpCompare');
    await expect(page.locator('#cmpOther')).toBeVisible();
    // Turned upright: one side, and nothing to compare with
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('#cmpOther')).toBeHidden();
    await expect(page.locator('#cmpCompare')).toBeHidden();
    await expect(page.locator('#cmpClose')).toBeVisible();
  });

  test('the tests open large, and Compare puts another framework beside them', async ({ page }) => {
    const { errors } = await openApp(page, { hash: '#python#pytest#calculator' });
    const dlg = page.locator('#cmp'), mine = page.locator('#cmpMine'), other = page.locator('#cmpOther');
    // Each side's setup chip, as the app bar's: it names the pair, and its list sets both
    const shows = async (pane, lang, fw) => {
      await expect(pane.locator('.setup-btn')).toHaveAttribute('data-lang', lang);
      await expect(pane.locator('.setup-btn')).toHaveAttribute('data-fw', fw);
    };
    const pick = async (pane, lang, fw) => {
      await pane.locator('.setup-btn').click();
      await pane.locator(`.setup-list [data-lang="${lang}"][data-fw="${fw}"]`).click();
      await expect(pane.locator('.setup-pop')).toBeHidden();
    };
    // Python: pytest first, with the app bar's own chip, and no select to pick from
    await page.click('#codeTestsOpen');
    await expect(dlg).toBeVisible();
    await expect(dlg.locator('select')).toHaveCount(0);
    await shows(mine, 'python', 'pytest');
    await expect(mine.locator('.cmp-code')).toContainText('import pytest');
    await expect(other).toBeHidden();
    // Compare: unittest beside it by default
    await page.click('#cmpCompare');
    await shows(other, 'python', 'unittest');
    await expect(other.locator('.cmp-code')).toContainText('import unittest');
    // Diff marks, on both sides, what the other lacks, and only while checked
    await expect(dlg.locator('.l.diff')).toHaveCount(0);
    await page.check('#cmpDiff');
    await expect(mine.locator('.l.diff mark', { hasText: 'pytest' }).first()).toBeVisible();
    await expect(other.locator('.l.diff mark', { hasText: 'assertEqual' }).first()).toBeVisible();
    await expect(mine.locator('.l.diff', { hasText: 'import pytest' })).toHaveCount(1);
    await page.uncheck('#cmpDiff');
    await expect(dlg.locator('.l.diff')).toHaveCount(0);
    // Either side changes, the language and framework at once
    await pick(other, 'ts', 'mocha');
    await shows(other, 'ts', 'mocha');
    await expect(other.locator('.code-file, .cmp-count')).toHaveCount(0);
    await expect(other.locator('.cmp-code')).toContainText('from "chai"');
    await pick(mine, 'python', 'unittest');
    // Escape in its list closes the list, not the dialog
    await mine.locator('.setup-btn').click();
    await page.keyboard.press('Escape');
    await expect(mine.locator('.setup-pop')).toBeHidden();
    await expect(dlg).toBeVisible();
    await expect(mine.locator('.cmp-code')).toContainText('import unittest');
    await page.keyboard.press('Escape');
    await expect(dlg).toBeHidden();
    // The modal never changed the panel's own choice
    await expect(page.locator('#setupBtn')).toHaveAttribute('data-fw', 'pytest');

    // JavaScript: Jasmine, and Mocha beside it; your edits are what is shown
    await setMode(page, 'javascript');
    await page.locator('#codeTestsEd textarea').fill('// mine\n');
    await page.click('#codeTestsOpen');
    await expect(mine.locator('.cmp-code')).toHaveText('// mine');
    await page.click('#cmpCompare');
    await shows(other, 'js', 'mocha');
    await expect(other.locator('.cmp-code')).toContainText('require("chai")');
    await page.click('#cmpClose');
    await expect(dlg).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('Compare keeps the same tests level, says what differs, and swaps; alone, the head picks the example', async ({ page }) => {
    const { errors } = await openApp(page, { mode: 'python' });
    await page.setViewportSize({ width: 1280, height: 480 });
    const dlg = page.locator('#cmp'), mine = page.locator('#cmpMine'), other = page.locator('#cmpOther');
    await page.click('#codeTestsOpen');
    // Alone, the head holds the app bar's own picker, arrows and all
    await expect(dlg.locator('.picker #prevSite')).toBeVisible();
    await expect(dlg.locator('.picker #nextSite')).toBeVisible();
    await dlg.locator('#siteBtn').click();
    await (await unfold(page.locator('#tabs .tab[data-site="stack"]'))).click();
    await expect(mine.locator('.code-file')).toHaveText('test_stack.py');
    await expect(mine.locator('.cmp-code')).toContainText('@pytest.fixture');
    await expect(page.locator('#siteName')).toHaveText('Stack');
    // Alone, it names every framework name it uses, each a link; the code itself links nothing
    await expect(mine.locator('.cmp-terms')).toHaveText('Setup @pytest.fixture · Check assert · Errors pytest.raises');
    await expect(mine.locator('.cmp-terms a.api', { hasText: 'pytest.raises' })).toHaveAttribute('href', /q=pytest\.raises%20site%3Adocs\.pytest\.org/);
    await expect(dlg.locator('.cmp-code a')).toHaveCount(0);

    // Comparing gives the picker back, and names what each side writes
    await page.click('#cmpCompare');
    await expect(dlg.locator('.picker')).toHaveCount(0);
    await expect(page.locator('.appbar .picker')).toHaveCount(1);
    await expect(mine.locator('.cmp-terms')).toHaveText('Setup @pytest.fixture · Check assert · Errors pytest.raises');
    await expect(other.locator('.cmp-terms')).toHaveText('Setup setUp · Check assertEqual · Errors assertRaises');

    // Pointing at a test lights it and the same test beside it, level with it
    const last = mine.locator('.cmp-code .l', { hasText: 'def test_pop_on_an_empty_stack_is_refused' });
    await last.hover();
    await expect(mine.locator('.l.pair').first()).toContainText('test_pop_on_an_empty_stack_is_refused');
    const match = other.locator('.l.pair').first();
    await expect(match).toContainText('test_pop_on_an_empty_stack_is_refused');
    const level = async () => Math.abs((await last.boundingBox()).y - (await match.boundingBox()).y);
    await expect.poll(level).toBeLessThan(4);
    // Scrolling one side scrolls the other by the same tests
    await mine.locator('.cmp-code').evaluate(c => { c.scrollTop = 0; });
    await expect.poll(() => other.locator('.cmp-code').evaluate(c => c.scrollTop)).toBe(0);

    // Swap trades the sides
    await page.click('#cmpSwap');
    await expect(mine.locator('.setup-btn')).toHaveAttribute('data-fw', 'unittest');
    await expect(other.locator('.setup-btn')).toHaveAttribute('data-fw', 'pytest');
    await expect(mine.locator('.cmp-terms')).toContainText('Setup setUp');
    await page.keyboard.press('Escape');
    await expect(page.locator('.appbar .picker')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('has the code panels, its own examples, and Jasmine on JavaScript first', async ({ page }) => {
    const { errors } = await openApp(page);
    await setMode(page, 'javascript');
    for (const p of ['.code-tests-panel', '.console-panel', '.code-module-panel']) await expect(page.locator(p)).toBeVisible();
    await expect(page.locator('.browser')).toBeHidden();
    expect(await overflow(page)).toBeLessThanOrEqual(0);

    await expect(page.locator('#siteName')).toHaveText('Counter');
    await expect(page.locator('#siteCount')).toHaveText('1 of 73');
    await expect(page.locator('#codeTitle')).toHaveText('JS source');
    await expect(page.locator('#codeFile')).toHaveText('counter.js');
    await expect(page.locator('#codeTestsFile')).toHaveText('counter.spec.js');
    await expect(page.locator('#setupBtn')).toHaveAttribute('data-fw', 'jasmine');
    await expect(page.locator('#setupBtn')).toHaveAttribute('data-lang', 'js');
    await expect(page.locator('#codeCount')).toHaveText('5 tests');
    await expect(page.locator('#codeResults .code-name').first()).toHaveText('starts at zero');
    expect(new URL(page.url()).hash).toBe('#javascript#jasmine#counter');

    // The other framework and language, and the files they name
    await chooseSetup(page, { fw: 'mocha' });
    await expect(page.locator('#codeTestsFile')).toHaveText('counter.test.js');
    await expect(page.locator('#codeTestsEd textarea')).toHaveValue(/require\("chai"\)/);
    await chooseSetup(page, { lang: 'ts' });
    await expect(page.locator('#codeTitle')).toHaveText('TS source');
    await expect(page.locator('#codeFile')).toHaveText('counter.ts');
    expect(new URL(page.url()).hash).toBe('#typescript#mocha#counter');
    await expect(page.locator('#codeTestsEd textarea')).toHaveValue(/import \{ expect \} from "chai"/);

    // Python keeps its own framework, and coming back finds this one as it was
    await setMode(page, 'python');
    await expect(page.locator('#codeFile')).toHaveText('counter.py');
    await expect(page.locator('#setupBtn')).toHaveAttribute('data-lang', 'python');
    await chooseSetup(page, { lang: 'ts' });
    await expect(page.locator('#codeFile')).toHaveText('counter.ts');
    await expect(page.locator('#codeTestsFile')).toHaveText('counter.test.ts');

    // Changing language keeps the example, and Code comes back to the one left
    await page.evaluate(() => window.livetest.code.select('stack'));
    await setMode(page, 'python');
    await expect(page.locator('#codeFile')).toHaveText('stack.py');
    await chooseSetup(page, { lang: 'ts' });
    await expect(page.locator('#codeFile')).toHaveText('stack.ts');
    await setMode(page, 'explore');
    await page.click('.area-seg [data-area="code"]');
    await expect(page.locator('#setupBtn')).toHaveAttribute('data-lang', 'ts');
    await expect(page.locator('#codeFile')).toHaveText('stack.ts');
    expect(errors).toEqual([]);
  });

  test('every run measures which lines and branches of the code ran, in JavaScript and through TypeScript', async ({ page }) => {
    test.setTimeout(3 * LOAD);
    const { errors } = await openApp(page, { mode: 'javascript' });
    await page.evaluate(() => window.livetest.code.select('bank-account'));
    await expect(page.locator('#codeFile')).toHaveText('bank-account.js');
    await ready(page);
    const score = page.locator('#codeCov');
    const missed = () => page.locator('#codeEd .hl .l.cov-miss').evaluateAll(ls => ls.map(l => l.textContent.trim()));
    const tab = t => page.click(`.code-seg [data-codetab="${t}"]`);

    await run(page);
    await tab('coverage');
    await expect(score).toHaveText(/^Line: 80%\s*\(8 of 10\)$/);
    expect(await missed()).toEqual(['throw new Error("Deposit must be positive");', 'this.balance -= amount;']);
    await expect(page.locator('#codeEd .hl .l.cov-hit')).toHaveCount(8);
    // Each if goes only one way: a deposit is never refused, a withdrawal always is
    await expect(page.locator('#codeBranch')).toHaveText(/^Branch: 50%\s*\(2 of 4\)$/);
    await page.click('.cov-seg [data-covby="branches"]');
    await expect(page.locator('#codeEd .hl .l.cov-part')).toHaveCount(2);
    // and each method with a branch has a flow, a box taking you to its line
    await page.click('.code-flowseg [data-codeview="flow"]');
    await expect(page.locator('#codeFlow .flow-fn h3')).toHaveText(['Account.deposit', 'Account.withdraw']);
    await expect(page.locator('#codeFlow .fnode.dec.part')).toHaveCount(2);
    await page.locator('#codeFlow .fnode.dec').first().click();
    await expect(page.locator('#codeEd')).toBeVisible();
    const code = page.locator('#codeEd textarea');
    expect(await code.evaluate(t => t.value.slice(t.selectionStart, t.selectionEnd))).toBe('if (amount <= 0) {');
    await page.click('.cov-seg [data-covby="lines"]');

    // TypeScript runs compiled, and the lines are mapped back to what was written
    await tab('results');
    await chooseSetup(page, { lang: 'ts' });
    await expect(page.locator('#codeFile')).toHaveText('bank-account.ts');
    await expect(score).toBeHidden();
    await ready(page, /^TypeScript/);
    await run(page);
    await tab('coverage');
    await expect(score).toHaveText(/^Line: 77%\s*\(7 of 9\)$/);
    expect(await missed()).toEqual(['throw new Error("Deposit must be positive");', 'this.balance -= amount;']);
    await expect(page.locator('#codeBranch')).toHaveText(/^Branch: 50%\s*\(2 of 4\)$/);

    // Mocha measures the same lines as Jasmine
    await tab('results');
    await chooseSetup(page, { fw: 'mocha' });
    await ready(page, /Mocha/);
    await run(page);
    await tab('coverage');
    await expect(score).toHaveText(/^Line: 77%\s*\(7 of 9\)$/);
    expect(errors).toEqual([]);
  });

  test('Repeat runs the tests several times, each on a fresh runner', async ({ page }) => {
    test.setTimeout(2 * LOAD);
    const { errors } = await openApp(page, { mode: 'javascript' });
    await ready(page);
    await page.selectOption('#codeRepeat', '5');
    expect(await run(page)).toMatch(/^25 of 25 runs passed over 5 repetitions \([\d.]+s\)$/);
    await expect(page.locator('#codeSummary')).toHaveClass('ok');
    await expect(page.locator('#codeResults .hist i.h-pass')).toHaveCount(25);
    await expect(page.locator('#codeResults .flaky:visible')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('every example passes as it ships, in both frameworks and both languages', async ({ page }) => {
    test.setTimeout(4 * LOAD);
    const { errors } = await openApp(page, { mode: 'javascript' });
    const ids = await page.evaluate(() => [...document.querySelectorAll('#tabs .tab')].map(b => b.dataset.site));
    expect(ids).toHaveLength(73);
    const failures = [];
    for (const fw of ['jasmine', 'mocha']) for (const lang of ['js', 'ts']){
      await page.evaluate(([fw, lang]) => { window.livetest.code.framework(fw); window.livetest.code.lang(lang); }, [fw, lang]);
      await ready(page, lang === 'ts' ? /^TypeScript \d/ : /^JavaScript /);
      for (const id of await steadyCodeIds(ids)){
        await page.evaluate(id => window.livetest.code.select(id), id);
        await expect(page.locator('#codeFile')).toHaveText(`${id}.${lang}`);
        // Palindrome writes one test that runs once per case, so a run may count more
        const n = Number((await page.locator('#codeCount').textContent()).split(' ')[0]);
        const said = await run(page);
        // A skipped test did not run, so it is not counted
        const skipped = await page.locator('#codeResults .test[data-state="skipped"]').count();
        if (!(allPassed(said) >= n - skipped))
          failures.push(`${fw} ${lang} ${id}: ${said} ${await page.locator('#codeResults .code-detail').first().textContent().catch(() => '')}`);
      }
    }
    expect(failures).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('the Mutation tab changes the code in small ways and says which changes the tests caught', async ({ page }) => {
    const { errors } = await openApp(page, { hash: '#javascript#jasmine#bank-account' });
    await ready(page);
    const panel = page.locator('#codeMutation'), runBtn = panel.locator('.mut-run'), score = panel.locator('.mut-score');
    const group = state => panel.locator(`.bug-group[data-state="${state}"]`);
    await page.click('.code-seg [data-codetab="mutation"]');
    await expect(score).toHaveText('6 mutations');
    await expect(group('unchecked').locator('.mut-row')).toHaveCount(6);

    // Inject puts one into the code, and Repair takes it out
    const codeTa = page.locator('#codeEd textarea');
    const plus = group('unchecked').locator('.bug-row', { hasText: '+= → -=' });
    await plus.locator('.mut-inject').click();
    await expect(codeTa).toHaveValue(/this\.balance -= amount;\n {2}\}\n\n {2}withdraw/);
    await expect(plus).toContainText('in the code now');
    await plus.locator('.mut-inject').click();
    await expect(codeTa).toHaveValue(/this\.balance \+= amount;\n {2}\}\n\n {2}withdraw/);

    await runBtn.click();
    await expect(runBtn).toHaveText('Run mutations', { timeout: LOAD });
    await expect(score).toHaveText('1 of 6 mutations killed (16%)');
    await expect(group('caught').locator('.mut-what')).toHaveText(['+= → -=']);
    await expect(group('escaped').locator('.mut-row')).toHaveCount(4);
    // No test withdraws successfully, so nothing could catch a change there
    await expect(group('unrun').locator('.mut-text')).toHaveText(['this.balance -= amount;']);

    // A test for the boundary catches the < mutation
    const tests = page.locator('#codeTestsEd textarea');
    await tests.evaluate(t => {
      t.value = t.value.replace('describe("Account", () => {\n', 'describe("Account", () => {\n  it("refuses a zero deposit", () => {\n    expect(() => new Account(100).deposit(0)).toThrowError();\n  });\n\n');
      t.dispatchEvent(new Event('input'));
    });
    await expect(panel).toContainText('changed after this run');
    await runBtn.click();
    await expect(runBtn).toHaveText('Run mutations', { timeout: LOAD });
    await expect(group('caught').locator('.mut-what')).toHaveText(['<= → <', '+= → -=']);

    // A failing test leaves nothing to judge by, so the run refuses
    await tests.evaluate(t => { t.value = t.value.replace('toBe(150)', 'toBe(151)'); t.dispatchEvent(new Event('input')); });
    await runBtn.click();
    await expect(panel).toContainText('The tests must all pass first', { timeout: LOAD });
    expect(errors).toEqual([]);
  });

  test('mutations run on every example, in both frameworks and both languages', async ({ page }) => {
    test.setTimeout(4 * LOAD);
    const { errors } = await openApp(page, { mode: 'javascript' });
    await page.click('.code-seg [data-codetab="mutation"]');
    const ids = await page.evaluate(() => [...document.querySelectorAll('#tabs .tab')].map(b => b.dataset.site));
    const runBtn = page.locator('.mut-run'), problems = [];
    for (const lang of ['js', 'ts']) for (const fw of ['jasmine', 'mocha']){
      await page.evaluate(([fw, lang]) => { window.livetest.code.framework(fw); window.livetest.code.lang(lang); }, [fw, lang]);
      for (const id of await steadyCodeIds(ids)){
        await page.evaluate(id => window.livetest.code.select(id), id);
        await expect(page.locator('#codeFile')).toHaveText(`${id}.${lang}`);
        await expect(page.locator('.mut-score')).toHaveText(/ mutations$/, { timeout: LOAD });
        await runBtn.click();
        await expect(runBtn).toHaveText('Run mutations', { timeout: LOAD });
        const said = await page.locator('.mut-score').textContent();
        if (!/^\d+ of \d+ mutations killed/.test(said)) problems.push(`${lang} ${fw} ${id}: ${await page.locator('#codeMutation').innerText()}`);
      }
    }
    expect(problems).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('the Coverage tab ranks every example, in JavaScript and TypeScript', async ({ page }) => {
    test.setTimeout(4 * LOAD);
    const { errors } = await openApp(page, { mode: 'javascript' });
    const panel = page.locator('#codeRanking'), score = panel.locator('.rank-score');
    await page.click('.code-seg [data-codetab="coverage"]');
    await panel.locator('[data-codecov="all"]').click();
    await expect(score).toHaveText(/^\d+ of 73 files fully covered$/, { timeout: 2 * LOAD });
    await expect(panel.locator('.rank-row')).toHaveCount(73);
    const pcts = (await panel.locator('.rank-lines').allTextContents()).map(parseFloat);
    expect(pcts).toEqual([...pcts].sort((a, b) => b - a));
    await expect(panel.locator('.rank-row', { hasText: 'water.js' }).locator('.rank-lines')).not.toHaveText('100%');
    // Another language forgets the ranking, and is measured on its own files
    await chooseSetup(page, { lang: 'ts' });
    await expect(score).toHaveText(/^\d+ of 73 files fully covered$/, { timeout: 2 * LOAD });
    await expect(panel.locator('.rank-line').first()).toHaveText(/\.ts$/);
    expect(errors).toEqual([]);
  });

  test('the Smells tab finds the four smells in Jasmine and Mocha tests, as they are typed', async ({ page }) => {
    const { errors } = await openApp(page, { hash: '#javascript#jasmine#bank-account' });
    const panel = page.locator('#codeSmells'), score = panel.locator('.smell-score');
    const group = id => panel.locator(`.smell-group[data-smell="${id}"]`);
    const tests = page.locator('#codeTestsEd textarea');
    const edit = (from, to) => tests.evaluate((t, [a, b]) => { t.value = t.value.replace(a, b); t.dispatchEvent(new Event('input')); }, [from, to]);
    await page.click('.code-seg [data-codetab="smells"]');
    // Every test opens by making the same account, and no runtime is needed to say so
    await expect(score).toHaveText('1 smell in 3 tests');
    await expect(group('duplication-of-setup').locator('.smell-what')).toHaveText(['const account = new Account(100);']);
    await expect(group('duplication-of-setup').locator('.smell-why')).toContainText('Move those lines to beforeEach.');

    // A test that checks nothing, and one that checks too much
    await edit('describe("Account", () => {\n', ['describe("Account", () => {',
      '  it("does nothing", () => {', '    new Account(100).deposit(1);', '  });', '',
      '  it("checks everything", () => {', '    const account = new Account(100);',
      ...Array.from({ length: 6 }, () => '    expect(account.balance).toBe(100);'), '  });', ''].join('\n'));
    await expect(group('unknown-test').locator('.smell-what')).toHaveText(['does nothing']);
    await expect(group('assertion-roulette').locator('.smell-m')).toHaveText(['6 checks in one test']);
    await group('unknown-test').locator('.smell-line').click();
    expect(await tests.evaluate(t => t.value.slice(t.selectionStart, t.selectionEnd))).toBe('it("does nothing", () => {');

    // beforeEach making something no test uses
    await edit('describe("Account", () => {\n', 'describe("Account", () => {\n  let x;\n  beforeEach(() => {\n    x = 1;\n  });\n');
    await expect(group('general-fixture').locator('.smell-what')).toHaveText(['x = 1;']);
    await expect(group('general-fixture').locator('.smell-m')).toHaveText(['used by no test']);

    // A file whose brackets do not close has nothing to say
    await edit('  it("does nothing", () => {', '  it("does nothing", () => {{');
    await expect(panel).toContainText('Fix the tests first');

    // All examples: Bank account and Cart repeat their setup, and Calculator's very bad test
    // checks everything, on purpose, in Mocha and TypeScript too
    await page.evaluate(() => { window.livetest.code.framework('mocha'); window.livetest.code.lang('ts'); });
    await expect(page.locator('#codeTestsFile')).toHaveText('bank-account.test.ts');
    await panel.locator('[data-codesmells="all"]').click();
    await expect(score).toHaveText('7 of 73 examples have one');
    await expect(group('duplication-of-setup').locator('.smell-what')).toContainText(['Cart', 'Bank account']);
    await expect(panel.locator('.smell-group')).toHaveCount(4);
    expect(errors).toEqual([]);
  });

  test('Create starts from the titles, and Check says what a test misses', async ({ page }) => {
    const { errors } = await openApp(page, { hash: '#javascript-create#jasmine#calculator' });
    await expect(page.locator('.code-seg [data-codetab="create"]')).toHaveAttribute('aria-pressed', 'true');
    const tests = page.locator('#codeTestsEd textarea');
    await expect(tests).toHaveValue('const { add, subtract, multiply, divide } = require("./calculator");\n\n'
      + ['// works', '// add', '// subtract', '// multiply', '// divide', '// adds two numbers', '// adds negative numbers', '// subtracts two numbers', '// multiplies two numbers', '// divides into a decimal', '// divides into an integer', '// refuses to divide by zero'].join('\n\n') + '\n');
    const group = state => page.locator(`#codeCreate .create-group[data-state="${state}"] .create-what`);
    await expect(group('todo')).toHaveCount(12);

    // The describe is yours to name; a weak check is told what it misses
    await tests.fill(`const { add, divide } = require("./calculator");

describe("Mine", () => {
  it("adds two numbers", () => {
    expect(add(2, 3)).toBe(5);
  });

  it("divides into a decimal", () => {
    expect(divide(10, 2)).toBeTruthy();
  });
});
`);
    await expect(group('nocheck')).toHaveText(['adds two numbers', 'divides into a decimal']);
    await ready(page);
    await page.click('.brief-run');
    await expect(page.locator('.brief-run')).toHaveText('Check', { timeout: LOAD });
    await expect(group('done')).toHaveText(['adds two numbers']);
    await expect(page.locator('#codeCreate .create-group[data-state="nocheck"] .create-m')).toHaveText(/^misses 1 of \d+: line 17, \/ → \*$/);
    await expect(page.locator('.brief-score')).toHaveText('1 of 12 done');

    expect(errors).toEqual([]);
  });

  test('the example\'s own tests are all done in Create, in both frameworks and both languages', async ({ page }) => {
    test.setTimeout(4 * LOAD);
    const { errors } = await openApp(page, { hash: '#javascript-create#jasmine#counter' });
    const ids = await page.evaluate(() => [...document.querySelectorAll('#tabs .tab')].map(b => b.dataset.site));
    const tests = page.locator('#codeTestsEd textarea'), problems = [];
    for (const lang of ['js', 'ts']) for (const fw of ['jasmine', 'mocha']){
      await page.evaluate(([fw, lang]) => { window.livetest.code.framework(fw); window.livetest.code.lang(lang); }, [fw, lang]);
      for (const id of await steadyCodeIds(ids)){
        await page.evaluate(id => window.livetest.code.select(id), id);
        const file = `${id}.${fw === 'mocha' ? 'test' : 'spec'}.${lang}`;
        await expect(page.locator('#codeTestsFile')).toHaveText(file);
        await expect(page.locator('.brief-score')).toHaveText(/ done$/);
        await tests.fill(await page.evaluate(u => fetch(u).then(r => r.text()), `examples/javascript/${id}/${fw}/${file}`));
        await page.click('.brief-run');
        await expect(page.locator('.brief-run')).toHaveText('Check', { timeout: LOAD });
        const said = await page.locator('.brief-score').textContent();
        if (!/^All \d+ tests? written$/.test(said)) problems.push(`${lang} ${fw} ${id}: ${await page.locator('#codeCreate').innerText()}`);
      }
    }
    expect(problems).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('autocomplete writes a test, and offers the framework\'s own checks', async ({ page }) => {
    test.setTimeout(2 * LOAD);
    const { errors } = await openApp(page, { hash: '#javascript#jasmine#calculator' });
    const tests = page.locator('#codeTestsEd textarea'), pop = page.locator('#codeAc');
    await expect(tests).toHaveValue(/describe\("Calculator"/);
    // A new test inside the describe, before its closing line
    await tests.evaluate(t => { t.focus(); const at = t.value.lastIndexOf('});'); t.setSelectionRange(at, at); });
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowUp');
    // "test" writes an it(...), as it writes a def test_ in Python
    await page.keyboard.type('  test');
    await expect(pop.locator('.ac-label')).toHaveText(['it']);
    await page.keyboard.press('Enter');
    await page.keyboard.type('adds negatives');
    await page.keyboard.press('Tab');
    await page.keyboard.type('expe');
    await page.keyboard.press('Enter');
    await page.keyboard.type('add(-2, -3)');
    expect(await tests.inputValue()).toContain('  it("adds negatives", () => {\n    expect(add(-2, -3)).toBe(expected);');
    // after expect(…). only Jasmine's matchers
    await tests.evaluate(t => { const at = t.value.indexOf('.toBe(expected)'); t.setRangeText('', at, at + '.toBe(expected)'.length, 'end'); });
    await page.keyboard.type('.toEq');
    await expect(pop.locator('.ac-label')).toHaveText(['.toEqual']);
    await page.keyboard.press('Tab');
    await page.keyboard.type('-5');
    await ready(page);
    expect(allPassed(await run(page))).toBe(13);
    // Mocha offers Chai's chains instead
    await chooseSetup(page, { fw: 'mocha' });
    await expect(tests).toHaveValue(/require\("chai"\)/);
    await tests.evaluate(t => { t.focus(); const at = t.value.indexOf('.to.equal(5)'); t.setSelectionRange(at, at + '.to.equal(5)'.length); });
    await page.keyboard.press('Backspace');
    await page.keyboard.type('.to.de');
    await expect(pop.locator('.ac-label')).toHaveText(['.to.deep.equal']);
    expect(errors).toEqual([]);
  });

  test('a failure says why and where, in each runner\'s words, and Stop ends a test that never does', async ({ page }) => {
    test.setTimeout(4 * LOAD);
    const { errors } = await openApp(page, { mode: 'javascript' });
    await page.evaluate(() => window.livetest.code.select('cart'));
    await expect(page.locator('#codeFile')).toHaveText('cart.js');
    const code = page.locator('#codeEd textarea'), tests = page.locator('#codeTestsEd textarea');
    const failed = page.locator('#codeResults .test[data-state="failed"]');
    const selected = () => tests.evaluate(t => t.value.slice(t.selectionStart, t.selectionEnd));
    await ready(page);
    await code.fill((await code.inputValue()).replace('100 - this.discount', '100 + this.discount'));
    expect(await run(page)).toMatch(/^1 of 4 tests failed \([\d.]+s\)$/);
    await expect(failed.locator('.err')).toHaveText('Expected 44 to be 36.');
    await failed.locator('.code-at').click();
    expect(await selected()).toBe('expect(cart.total()).toBe(36);');
    await page.click('.code-seg [data-codetab="console"]');
    await expect(page.locator('#codeConsole')).toContainText('4 specs, 1 failure');
    await page.click('.code-seg [data-codetab="results"]');

    // Mocha with Chai: the same bug, in Chai's words
    await chooseSetup(page, { fw: 'mocha' });
    await ready(page, /^JavaScript \(\w+ \d+\) · Mocha \d+\.\d+\.\d+ \+ Chai \d+\.\d+\.\d+ \+ Sinon \d+\.\d+\.\d+$/);
    expect(await run(page)).toMatch(/^1 of 4 tests failed \([\d.]+s\)$/);
    await expect(failed.locator('.err')).toHaveText('AssertionError: expected 44 to equal 36');
    await page.click('.code-seg [data-codetab="console"]');
    await expect(page.locator('#codeConsole')).toContainText('3 passing');
    await page.click('.code-seg [data-codetab="results"]');

    // TypeScript is compiled, and a line in the code is still the line written
    await chooseSetup(page, { lang: 'ts' });
    await ready(page, /^TypeScript \d+\.\d+\.\d+ · Mocha \d+\.\d+\.\d+ \+ Chai \d+\.\d+\.\d+ \+ Sinon \d+\.\d+\.\d+$/);
    const ts = (await code.inputValue()).replace('let subtotal = 0;', 'let subtotal = 0;\n    throw new Error("broken total");');
    await code.fill(ts);
    await run(page);
    const line = ts.split('\n').findIndex(l => l.includes('broken total')) + 1;
    await expect(page.locator('#codeResults .code-at').first()).toHaveText(`cart.ts, line ${line}`);

    // A test that never ends is stopped, and the runner comes back
    await tests.fill('import { expect } from "chai";\n\ndescribe("Forever", () => {\n  it("loops", () => {\n    while (true) {}\n  });\n});\n');
    await page.click('#codeRun');
    await expect(page.locator('#codeSummary')).toHaveText(/^Running 1 of 1/);
    await page.click('#codeRun');
    await expect(page.locator('#codeSummary')).toHaveText('Stopped. 0 of 1 test passed.');
    await tests.fill('import { expect } from "chai";\n\ndescribe("Quick", () => {\n  it("passes", () => {\n    expect(1).to.equal(1);\n  });\n});\n');
    await ready(page, /TypeScript/);
    expect(allPassed(await run(page))).toBe(1);
    expect(errors).toEqual([]);
  });

  test('a link names the language and the framework, and a switch writes them back', async ({ page }) => {
    const { errors } = await openApp(page, { hash: '#typescript#jasmine#stack' });
    await expect(page.locator('#setupBtn')).toHaveAttribute('data-lang', 'ts');
    await expect(page.locator('#codeFile')).toHaveText('stack.ts');
    expect(new URL(page.url()).hash).toBe('#typescript#jasmine#stack');
    await chooseSetup(page, { lang: 'js' });
    await expect(page.locator('#codeFile')).toHaveText('stack.js');
    expect(new URL(page.url()).hash).toBe('#javascript#jasmine#stack');
    await page.evaluate(() => { location.hash = '#typescript-create#jasmine#stack'; });
    await expect(page.locator('#codeFile')).toHaveText('stack.ts');
    // and the framework the link names is chosen with it
    await page.evaluate(() => { location.hash = '#javascript#mocha#stack'; });
    await expect(page.locator('#codeTestsFile')).toHaveText('stack.test.js');
    await page.evaluate(() => { location.hash = '#javascript#jasmine#stack'; });
    await expect(page.locator('#setupBtn')).toHaveAttribute('data-fw', 'jasmine');
    expect(errors).toEqual([]);
  });

  test('the ? opens Mocha\'s basics, Chai\'s checks among them', async ({ page }) => {
    const { errors } = await openApp(page, { hash: '#javascript#mocha#stack' });
    await page.click('#guideBtn');
    const dlg = page.getByRole('dialog', { name: 'Testing framework basics' });
    await expect(dlg.getByRole('tab', { name: 'Mocha' })).toHaveAttribute('aria-selected', 'true');
    await expect(dlg.getByRole('link', { name: 'Hooks' })).toHaveAttribute('href', 'https://mochajs.org/features/hooks/');
    await expect(dlg.getByRole('tabpanel')).toContainText('to.include');
    await expect(dlg.getByRole('heading', { name: '7. Mocking' })).toBeAttached();
    await expect(dlg.getByRole('link', { name: 'Stubs' })).toHaveAttribute('href', 'https://sinonjs.org/concepts/stubs');
    await dlg.getByRole('tab', { name: 'Jasmine' }).click();
    await expect(dlg.getByRole('tabpanel')).toContainText('toThrowError');
    await dlg.getByRole('button', { name: 'Close' }).click();
    await expect(dlg).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('Test adds an it to the describe, Before goes into its beforeEach, and After adds an afterEach', async ({ page }) => {
    const { errors } = await openApp(page, { hash: '#javascript#jasmine#stack' });
    const tests = page.locator('#codeTestsEd textarea');
    const before = await tests.inputValue();
    // The beforeEach it has takes the caret, and nothing is written
    await add(page, 'Before');
    await expect(tests).toHaveValue(before);
    expect(await tests.evaluate(t => t.value.slice(0, t.selectionStart).split('\n').at(-1))).toBe('    stack = new Stack();');
    await add(page, 'After');
    await expect(tests).toHaveValue(/stack = new Stack\(\);\n {2}\}\);\n\n {2}afterEach\(\(\) => \{\n {4}\n {2}\}\);\n\n {2}it\("pops/);
    await add(page, 'Test');
    await page.keyboard.type('starts empty');
    await page.keyboard.press('Tab');
    await page.keyboard.type('expect(stack.size).toBe(0);');
    await expect(tests).toHaveValue(/\n\n {2}it\("starts empty", \(\) => \{\n {4}expect\(stack\.size\)\.toBe\(0\);\n {2}\}\);\n\}\);\n$/);
    await ready(page);
    expect(allPassed(await run(page))).toBe(4);
    expect(errors).toEqual([]);
  });

  test('the + menu\'s Check and Skip go to the test the caret is in, and Parametrize adds an it per case that runs', async ({ page }) => {
    const { errors } = await openApp(page, { hash: '#javascript#jasmine#stack' });
    const tests = page.locator('#codeTestsEd textarea');
    const caretAt = text => tests.evaluate((t, s) => { const at = t.value.indexOf(s); t.focus(); t.setSelectionRange(at, at); }, text);
    // Every item showing, in a group a kind, and the arrows go through them all
    await expect(page.locator('#codeAddMenu [role="menuitem"]')).toHaveText(['Test', 'Parametrize', 'Error', 'Skip', 'Equals', 'Boolean',
      'Contains', 'Close to', 'Before', 'After', 'Before all', 'After all', 'Replace', 'Mock', 'Called with']);
    await page.focus('#codeAddBtn');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('group', { name: 'Assert' }).getByRole('menuitem')).toHaveCount(4);
    await expect(page.getByRole('group', { name: 'Fixture' }).getByRole('menuitem')).toHaveCount(4);
    await expect(page.getByRole('group', { name: 'Mocking' }).getByRole('menuitem')).toHaveCount(3);
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Equals' })).toBeFocused();
    await page.keyboard.press('End');
    await expect(page.getByRole('menuitem', { name: 'Called with' })).toBeFocused();
    await page.keyboard.press('Escape');
    const before = await tests.inputValue();
    await caretAt('expect(stack.peek())');
    await add(page, 'Equals');
    await expect(tests).toHaveValue(/expect\(stack\.peek\(\)\)\.toBe\(1\);\n {4}expect\(actual\)\.toBe\(expected\);\n {4}expect\(stack\.size\)/);
    // One edit, so one undo takes it back
    await page.keyboard.press('ControlOrMeta+z');
    await expect(tests).toHaveValue(before);
    await caretAt('stack.push(2)');
    await add(page, 'Skip');
    await expect(tests).toHaveValue(/\n {2}xit\("pops the last item pushed"/);
    await add(page, 'Parametrize');
    await expect(tests).toHaveValue(/\n {2}for \(const \[given, expected\] of \[\[1, 1\], \[2, 2\]\]\) \{\n {4}it\(`handles \$\{given\}`/);
    await ready(page);
    await run(page);
    await expect(page.locator('#codeResults')).toContainText('handles 2');
    expect(errors).toEqual([]);
  });

  test('a file saved from New in TypeScript is listed in TypeScript alone', async ({ page }) => {
    const { errors } = await openApp(page, { mode: 'javascript' });
    await chooseSetup(page, { lang: 'ts' });
    await page.click('#srcNew');
    await page.locator('#codeEd textarea').fill('export const twice = (n: number): number => n * 2;\n');
    await page.click('#saveFile');
    await page.fill('#saveInput', 'Twice');
    await page.click('#saveOk');
    await expect(page.locator('#siteName')).toHaveText('Twice');
    await expect(page.locator('#codeFile')).toHaveText('new.ts');
    expect(new URL(page.url()).hash).toBe('#typescript#jasmine#saved:twice');
    // JavaScript leaves it for New, whose list has nothing in JavaScript
    await chooseSetup(page, { lang: 'js' });
    await expect(page.locator('#siteName')).toHaveText('New');
    await expect(page.locator('#siteCount')).toHaveText('No saved files yet.');
    // A name is taken only in its own language's list
    await page.click('#saveFile');
    await page.fill('#saveInput', 'Twice');
    await page.click('#saveOk');
    await expect(page.locator('#siteName')).toHaveText('Twice');
    await expect(page.locator('#codeFile')).toHaveText('new.js');
    expect(new URL(page.url()).hash).toBe('#javascript#jasmine#saved:twice-2');
    await chooseSetup(page, { lang: 'ts' });
    await page.click('#srcNew');
    await page.click('#nextSite');
    await expect(page.locator('#siteName')).toHaveText('Twice');
    await expect(page.locator('#codeEd textarea')).toHaveValue(/twice/);
    expect(errors).toEqual([]);
  });
});
