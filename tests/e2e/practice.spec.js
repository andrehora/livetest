// Practice: a lesson's code, tests to finish, and the answer once every test
// passes and covers every line. These run Python in Pyodide, from jsDelivr,
// so like python.spec they need network access.
import { test, expect } from '@playwright/test';
import { CODE_LOAD, allPassed, codeReady, codeRun, fromMenu, openApp, chooseSetup } from './app.mjs';

test.describe('Practice', () => {
  test('opens the answer once every test passes and covers every line', async ({ page }) => {
    test.setTimeout(2 * CODE_LOAD);
    const { errors } = await openApp(page, { hash: '#python#pytest#calculator' });
    // Calculator's lesson, from the Example | Practice switch after the picker
    const practice = page.locator('#practiceBtn');
    await practice.click();
    await expect(practice).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.area-seg [data-area="code"]')).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => window.livetest.modes.get())).toBe('python-practice');
    expect(new URL(page.url()).hash).toBe('#python-practice#pytest#username');

    // The picker names the lesson, with its idea; the panels hold it, with pytest
    // alone and no other grader
    await expect(page.locator('#siteName')).toHaveText('Username');
    await expect(page.locator('#siteGoal')).toHaveText('Naming tests');
    await expect(page.locator('#siteBtn')).toHaveAccessibleName('Practice: Naming tests Username');
    await expect(page.locator('#exampleBtn')).toHaveAttribute('title', 'Back to Calculator');
    await expect(page.locator('#codeFile')).toHaveText('username.py');
    await expect(page.locator('#codeTestsFile')).toHaveText('test_username.py');
    await expect(page.locator('#newCode')).not.toHaveAttribute('hidden');
    // Python and pytest show chosen, locked with the rest of the bar
    await expectPythonPytest(page);
    for (const tab of ['coverage', 'mutation', 'smells', 'create'])
      await expect(page.locator(`.code-seg [data-codetab="${tab}"]`)).toBeHidden();
    // Every lesson keeps Repeat, and Open large, locked
    await expect(page.locator('.code-tests-panel .repeat-field')).toBeVisible();
    await expect(page.locator('#codeTestsOpen')).toBeVisible();
    await expect(page.locator('#codeTestsOpen')).toBeDisabled();
    // The lesson opens on its Goal tab, before Results and Output, which say why a test failed
    const goalTab = page.locator('.code-seg [data-codetab="lesson"]');
    await expect(page.locator('.code-seg button:visible')).toHaveText(['Goal', 'Results', 'Output']);
    await expect(goalTab).toHaveAttribute('aria-pressed', 'true');
    const lesson = page.locator('#codeLesson'), answerBtn = lesson.locator('.lesson-answer');
    await expect(lesson).toBeVisible();
    await expect(lesson.locator('.lesson-from')).toHaveText('Practice: Naming tests | Username');
    await expect(answerBtn).toBeDisabled();

    // The tests it starts with pass, but leave lines unrun: still locked
    await codeReady(page, /^Python 3\.\d+\.\d+ · pytest/);
    expect(allPassed(await codeRun(page))).toBe(1);
    await expect(lesson.locator('.lesson-goals li').nth(0)).toHaveAttribute('data-done', 'true');
    await expect(lesson.locator('.lesson-goals li').nth(1)).toHaveAttribute('data-done', 'false');
    await expect(answerBtn).toBeDisabled();
    // Coverage on top of the code is by line alone, the lesson's goal
    await expect(page.locator('#codeLineCov')).toHaveText(/^Line coverage: 38%/);
    await expect(page.locator('.cov-seg')).toBeHidden();
    await expect(page.locator('.code-flowseg')).toBeHidden();

    // The functions the tests import are offered, and write their call
    const tests = page.locator('#codeTestsEd textarea'), pop = page.locator('#codeAc');
    await tests.evaluate(t => { t.focus(); t.setSelectionRange(t.value.length, t.value.length); });
    await page.keyboard.type('    x = sugg');
    await expect(pop.locator('.ac-item').first()).toContainText('suggest');
    await page.keyboard.press('Enter');
    await expect(tests).toHaveValue(/x = suggest\(username, existing\)$/);
    await tests.fill(await tests.evaluate(t => t.value.replace(/\n {4}x = .*$/, '\n')));

    // Tests that run every line open it
    await tests.fill(`${await tests.inputValue()}
def test_removes_spaces():
    assert make_username("Ana", "da Silva") == "adasilva"


def test_refuses_a_missing_name():
    with pytest.raises(ValueError):
        make_username("", "Souza")


def test_suggests_the_next_free_username():
    assert suggest("asouza", ["asouza", "asouza2"]) == "asouza3"
`);
    expect(allPassed(await codeRun(page))).toBe(4);
    await expect(lesson.locator('.lesson-goals li[data-done="true"]')).toHaveCount(2);
    await expect(answerBtn).toBeEnabled();
    // It opens large, in a dialog, as the tests do
    await answerBtn.click();
    const dlg = page.locator('#answer');
    await expect(dlg).toBeVisible();
    await expect(dlg.locator('#answerTheirs .code-file')).toHaveText('test_username.py');
    await expect(dlg.locator('#answerTheirs .cmp-code')).toContainText('def test_counts_up_until_a_username_is_free');
    // Compare puts your tests beside it, to read side by side
    await expect(dlg.locator('#answerMine')).toBeHidden();
    await dlg.locator('#answerCompare').click();
    await expect(dlg.locator('#answerCompare')).toHaveAttribute('aria-pressed', 'true');
    await expect(dlg.locator('#answerMine .cmp-code')).toContainText('def test_suggests_the_next_free_username');
    await expect(dlg.locator('#answer .l.diff')).toHaveCount(0);
    await dlg.locator('#answerCompare').click();
    await expect(dlg.locator('#answerMine')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(dlg).toBeHidden();

    // Example, the switch's other side, goes back to the example
    await expect(page.locator('#exampleBtn')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#exampleBtn')).toHaveAttribute('title', 'Back to Calculator');
    await page.click('#exampleBtn');
    await expect(page.locator('#exampleBtn')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => page.evaluate(() => window.livetest.modes.get())).toBe('python');
    await expect(page.locator('#siteName')).toHaveText('Calculator');
    await expect(practice).toHaveAttribute('aria-pressed', 'false');
    // and Unit has every tool back
    await expect(page.locator('.code-tests-panel .repeat-field')).toBeVisible();
    for (const tab of ['coverage', 'mutation', 'smells', 'create'])
      await expect(page.locator(`.code-seg [data-codetab="${tab}"]`)).toBeVisible();
    await expect(page.locator('#codeLesson')).toBeHidden();
    await expect(page.locator('.code-seg [data-codetab="lesson"]')).toBeHidden();
    for (const tab of ['results', 'console']) await expect(page.locator(`.code-seg [data-codetab="${tab}"]`)).toBeVisible();
    await expect(page.locator('.code-seg [data-codetab="results"]')).toHaveAttribute('aria-pressed', /true|false/);
    await expect(page.locator('#siteBtn')).toHaveAccessibleName(/^Naming tests Calculator/);
    expect(errors).toEqual([]);
  });

  test('the Practice button is locked on an example without a lesson, and a lesson locks the bar until Example is pressed', async ({ page }) => {
    const { errors } = await openApp(page, { hash: '#python#pytest#palindrome' });
    const practice = page.locator('#practiceBtn'), now = () => page.evaluate(() => window.livetest.modes.get());
    await expect(practice).toBeEnabled();
    await expect(practice).toHaveAttribute('aria-pressed', 'false');
    // Counter has no lesson, and JS/TS none at all: shown, but locked. E2E has no lessons: the switch leaves
    await page.evaluate(() => window.livetest.code.select('counter'));
    await expect(page.locator('#siteName')).toHaveText('Counter');
    await expect(practice).toBeVisible();
    await expect(practice).toBeDisabled();
    await page.evaluate(() => window.livetest.code.select('palindrome'));
    await expect(practice).toBeEnabled();
    await chooseSetup(page, { lang: 'js' });
    await expect(practice).toBeVisible();
    await expect(practice).toBeDisabled();
    await page.click('.area-seg [data-area="html"]');
    await expect(practice).toBeHidden();
    await page.click('.area-seg [data-area="code"]');
    await chooseSetup(page, { lang: 'python' });

    // Palindrome's lesson is Anagram, which the picker names, its list still on Palindrome
    await expect(practice).toBeEnabled();
    await practice.click();
    expect(await now()).toBe('python-practice');
    expect(new URL(page.url()).hash).toBe('#python-practice#pytest#anagram');
    await expect(page.locator('#siteName')).toHaveText('Anagram');
    await expect(page.locator('#siteGoal')).toHaveText('Parametrized tests');
    await expect(page.locator('#tabs .tab[data-site="palindrome"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#codeFile')).toHaveText('anagram.py');

    // The lesson holds the bar: no other mode, example or New until Practice lets go
    for (const el of ['.area-seg [data-area="code"]', '.area-seg [data-area="html"]', '#setupBtn', '#siteBtn', '#prevSite', '#nextSite', '#newCode'])
      await expect(page.locator(el), el).toBeDisabled();
    await expect(page.locator('#siteBtn')).toHaveAttribute('title', 'Choose Example to leave the lesson');
    // The menu's other items still work, and skip New
    await page.click('#menuBtn');
    await expect(page.locator('#theme')).toBeFocused();
    await page.keyboard.press('Escape');
    // Practice again stays in the lesson
    await practice.click();
    expect(await now()).toBe('python-practice');
    // Example unlocks it, back on the example
    await page.click('#exampleBtn');
    await expect.poll(now).toBe('python');
    await expect(page.locator('#siteName')).toHaveText('Palindrome');
    for (const el of ['.area-seg [data-area="html"]', '#siteBtn', '#prevSite', '#nextSite', '#newCode', '#codeTestsOpen'])
      await expect(page.locator(el), el).toBeEnabled();
    await expect(page.locator('#siteBtn')).toHaveAttribute('title', 'Choose an example');

    // A lesson opened by its link is locked as well
    await page.evaluate(() => { location.hash = '#python-practice#pytest#anagram'; });
    await expect.poll(now).toBe('python-practice');
    await expect(page.locator('#nextSite')).toBeDisabled();
    expect(errors).toEqual([]);
  });

  // What every lesson shows, and a lesson naming no tools shows nothing beyond
  async function expectPracticeDefault(page){
    await expect(page.locator('.code-seg button:visible')).toHaveText(['Goal', 'Results', 'Output']);
    await expect(page.locator('.code-seg [data-codetab="lesson"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#codeLesson')).toBeVisible();
    for (const tab of ['coverage', 'mutation', 'smells', 'create']) await expect(page.locator(`.code-seg [data-codetab="${tab}"]`)).toBeHidden();
    await expect(page.locator('.code-tests-panel .repeat-field')).toBeVisible();
    await expect(page.locator('#codeTestsOpen')).toBeDisabled();
    await expect(page.locator('#newCode')).not.toHaveAttribute('hidden');
    await expectPythonPytest(page);
  }
  // A lesson's language and framework: Python and pytest, chosen, and locked
  async function expectPythonPytest(page){
    await expect(page.locator('#setupBtn')).toHaveAccessibleName('Python · pytest');
    await expect(page.locator('#setupList [aria-pressed="true"]')).toHaveCount(1);
    await expect(page.locator('#setupList [aria-pressed="true"]')).toHaveAttribute('data-fw', 'pytest');
    await expect(page.locator('#setupList [aria-pressed="true"]')).toHaveAttribute('data-lang', 'python');
    for (const b of await page.locator('.appbar .code-switches button').all()) await expect(b).toBeDisabled();
  }
  // A lesson's goals, by whether each is met: [text, done]
  const goals = page => page.locator('#codeLesson .lesson-goals li').evaluateAll(lis =>
    lis.map(li => [li.querySelector('.lesson-goal').textContent, li.dataset.done === 'true']));
  // The lesson's own answer, written in as your tests, and run
  async function writeAnswer(page, id){
    const answer = await (await page.request.get(`/examples/practice/python/${id}/pytest/answer.py`)).text();
    await page.locator('#codeTestsEd textarea').fill(answer);
    return codeRun(page);
  }

  test('a lesson about parameterized tests waits for one, in words for any framework', async ({ page }) => {
    test.setTimeout(2 * CODE_LOAD);
    const { errors } = await openApp(page, { hash: '#python-practice#pytest#anagram' });
    await expect(page.locator('#siteName')).toHaveText('Anagram');
    // A lesson that names no tools looks as Username does: Practice's own panels and nothing more
    await expectPracticeDefault(page);
    await codeReady(page, /^Python 3\.\d+\.\d+ · pytest/);
    // The tests it starts with pass and run every line, but each is one case
    expect(allPassed(await codeRun(page))).toBe(5);
    expect(await goals(page)).toEqual([['Every test passes', true], ['100% line coverage', true], ['Uses parameterized tests', false]]);
    await expect(page.locator('#codeLesson .lesson-answer')).toBeDisabled();
    expect(allPassed(await writeAnswer(page, 'anagram'))).toBe(5);
    expect((await goals(page)).every(([, done]) => done)).toBe(true);
    await expect(page.locator('#codeLesson .lesson-m').nth(2)).toHaveText('1 test');
    await expect(page.locator('#codeLesson .lesson-answer')).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('a lesson about true and false waits for a check of each', async ({ page }) => {
    test.setTimeout(2 * CODE_LOAD);
    const { errors } = await openApp(page, { hash: '#python-practice#pytest#pin-code' });
    await expect(page.locator('#siteName')).toHaveText('Pin code');
    await expectPracticeDefault(page);
    await codeReady(page, /^Python 3\.\d+\.\d+ · pytest/);
    // It starts with the import alone: no test, so no goal is met
    await expect(page.locator('#codeTestsEd textarea')).toHaveValue('from pin_code import is_valid_pin\n');
    expect(await codeRun(page)).toBe('No tests found');
    expect(await goals(page)).toEqual([['Every test passes', false], ['100% line coverage', false], ['Checks both true and false', false]]);
    expect(allPassed(await writeAnswer(page, 'pin-code'))).toBe(4);
    expect((await goals(page)).every(([, done]) => done)).toBe(true);
    await expect(page.locator('#codeLesson .lesson-m').nth(2)).toHaveText('1 true, 3 false');
    await expect(page.locator('#codeLesson .lesson-answer')).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('a lesson about exceptions waits for a test that expects one', async ({ page }) => {
    test.setTimeout(2 * CODE_LOAD);
    const { errors } = await openApp(page, { hash: '#python-practice#pytest#elevator' });
    await expect(page.locator('#siteName')).toHaveText('Elevator');
    await expectPracticeDefault(page);
    await codeReady(page, /^Python 3\.\d+\.\d+ · pytest/);
    expect(allPassed(await codeRun(page))).toBe(1);
    expect(await goals(page)).toEqual([['Every test passes', true], ['100% line coverage', false], ['Checks for exceptions', false]]);
    await expect(page.locator('#codeLesson .lesson-answer')).toBeDisabled();
    expect(allPassed(await writeAnswer(page, 'elevator'))).toBe(4);
    expect((await goals(page)).every(([, done]) => done)).toBe(true);
    await expect(page.locator('#codeLesson .lesson-m').nth(2)).toHaveText('3 tests');
    await expect(page.locator('#codeLesson .lesson-answer')).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('a lesson about setup waits for tests that share it', async ({ page }) => {
    test.setTimeout(2 * CODE_LOAD);
    const { errors } = await openApp(page, { hash: '#python-practice#pytest#jukebox' });
    await expect(page.locator('#siteName')).toHaveText('Jukebox');
    await expectPracticeDefault(page);
    await codeReady(page, /^Python 3\.\d+\.\d+ · pytest/);
    // Each test builds its own jukebox: they pass and run every line, but share nothing
    expect(allPassed(await codeRun(page))).toBe(3);
    expect(await goals(page)).toEqual([['Every test passes', true], ['100% line coverage', true], ['Uses shared setup', false]]);
    expect(allPassed(await writeAnswer(page, 'jukebox'))).toBe(3);
    expect((await goals(page)).every(([, done]) => done)).toBe(true);
    await expect(page.locator('#codeLesson .lesson-m').nth(2)).toHaveText('3 tests');
    await expect(page.locator('#codeLesson .lesson-answer')).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('a lesson about flaky tests waits for 10 runs in a row', async ({ page }) => {
    test.setTimeout(2 * CODE_LOAD);
    const { errors } = await openApp(page, { hash: '#python-practice#pytest#password' });
    await expect(page.locator('#siteName')).toHaveText('Password');
    // Repeat, which every lesson has, is how it runs 10 in a row
    await expect(page.locator('.code-tests-panel .repeat-field')).toBeVisible();
    await codeReady(page, /^Python 3\.\d+\.\d+ · pytest/);
    // One run, green or not, is not 10 in a row
    await codeRun(page);
    await expect(page.locator('#codeLesson .lesson-m').nth(2)).toHaveText('run with Repeat 10×');
    await expect(page.locator('#codeLesson .lesson-answer')).toBeDisabled();
    // The answer, 10 times over, never fails
    await page.locator('#codeRepeat').selectOption('10');
    await writeAnswer(page, 'password');
    expect(await goals(page)).toEqual([['Every test passes', true], ['100% line coverage', true], ['Passes 10 runs in a row', true]]);
    await expect(page.locator('#codeLesson .lesson-m').nth(2)).toHaveText('10 of 10 runs');
    await expect(page.locator('#codeLesson .lesson-answer')).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('a lesson about a bug in the code opens the code, fixed, as its answer', async ({ page }) => {
    test.setTimeout(2 * CODE_LOAD);
    const { errors } = await openApp(page, { hash: '#python-practice#pytest#coupon' });
    await expect(page.locator('#siteName')).toHaveText('Coupon');
    await codeReady(page, /^Python 3\.\d+\.\d+ · pytest/);
    await page.locator('#codeRepeat').selectOption('10');
    // The tests are right from the start: the code is what gets fixed
    const fixed = await (await page.request.get('/examples/practice/python/coupon/answer.py')).text();
    await page.locator('#codeEd textarea').fill(fixed);
    await codeRun(page);
    expect(await goals(page)).toEqual([['Every test passes', true], ['100% line coverage', true], ['Passes 10 runs in a row', true]]);
    await page.locator('#codeLesson .lesson-answer').click();
    const dlg = page.locator('#answer');
    await expect(dlg.locator('#answerTheirs .code-file')).toHaveText('coupon.py');
    await expect(dlg.locator('#answerTheirs .cmp-code')).toContainText('random.shuffle(chars)');
    await dlg.locator('#answerCompare').click();
    await expect(dlg.locator('#answerMine h2')).toContainText('Your code');
    await expect(dlg.locator('#answerMine .cmp-code')).toContainText('random.shuffle(chars)');
    expect(errors).toEqual([]);
  });

  test('a lesson about too restrictive a check passes 10 runs in a row once it is loosened', async ({ page }) => {
    test.setTimeout(2 * CODE_LOAD);
    const { errors } = await openApp(page, { hash: '#python-practice#pytest#taxi' });
    await expect(page.locator('#siteName')).toHaveText('Taxi');
    await expect(page.locator('.code-tests-panel .repeat-field')).toBeVisible();
    await codeReady(page, /^Python 3\.\d+\.\d+ · pytest/);
    await page.locator('#codeRepeat').selectOption('10');
    await writeAnswer(page, 'taxi');
    expect(await goals(page)).toEqual([['Every test passes', true], ['100% line coverage', true], ['Passes 10 runs in a row', true]]);
    await expect(page.locator('#codeLesson .lesson-answer')).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('a lesson about a real service asks for no line coverage, since its answer never calls it', async ({ page }) => {
    test.setTimeout(2 * CODE_LOAD);
    const { errors } = await openApp(page, { hash: '#python-practice#pytest#stock' });
    await expect(page.locator('#siteName')).toHaveText('Stock');
    await codeReady(page, /^Python 3\.\d+\.\d+ · pytest/);
    await page.locator('#codeRepeat').selectOption('10');
    await writeAnswer(page, 'stock');
    expect(await goals(page)).toEqual([['Every test passes', true], ['Passes 10 runs in a row', true]]);
    await expect(page.locator('#codeLesson .lesson-answer')).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('a lesson about branches shows them, and waits for every one', async ({ page }) => {
    test.setTimeout(2 * CODE_LOAD);
    const { errors } = await openApp(page, { hash: '#python-practice#pytest#museum' });
    await expect(page.locator('#siteName')).toHaveText('Museum');
    await expect(page.locator('#siteGoal')).toHaveText('Code coverage');
    await codeReady(page, /^Python 3\.\d+\.\d+ · pytest/);
    // Every line runs, but each "if" has a way no test takes
    expect(allPassed(await codeRun(page))).toBe(1);
    expect(await goals(page)).toEqual([['Every test passes', true], ['100% line coverage', true], ['100% branch coverage', false]]);
    await expect(page.locator('#codeLesson .lesson-m').nth(2)).toHaveText('50% (2 of 4 branches)');
    // The tool it names: branch coverage, and the flow, on top of the code
    await expect(page.locator('#codeBranch')).toBeVisible();
    await expect(page.locator('.code-flowseg')).toBeVisible();
    await expect(page.locator('#codeLineCov')).toBeHidden();
    // and the code shaded by branch, where the lesson is
    await expect(page.locator('#codeBranch')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#codeEd .hl .l.cov-part').first()).toBeAttached();
    await expect(page.locator('#codeLesson .lesson-answer')).toBeDisabled();
    expect(allPassed(await writeAnswer(page, 'museum'))).toBe(4);
    expect((await goals(page)).every(([, done]) => done)).toBe(true);
    await expect(page.locator('#codeLesson .lesson-answer')).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('a failing test in a lesson says why in Results and Output, after Goal', async ({ page }) => {
    test.setTimeout(2 * CODE_LOAD);
    const { errors } = await openApp(page, { hash: '#python-practice#pytest#jukebox' });
    await codeReady(page, /^Python 3\.\d+\.\d+ · pytest/);
    const tests = page.locator('#codeTestsEd textarea');
    await tests.fill((await tests.inputValue()) + '\n\ndef test_breaks():\n    assert 1 == 2\n');
    await codeRun(page);
    // The Goal tab stays open, its first goal unmet
    await expect(page.locator('.code-seg [data-codetab="lesson"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#codeLesson .lesson-goals li').first()).toHaveAttribute('data-done', 'false');
    await page.click('.code-seg [data-codetab="results"]');
    await expect(page.locator('#codeResults')).toContainText('test_breaks');
    await page.click('.code-seg [data-codetab="console"]');
    await expect(page.locator('#codeConsole')).toContainText('assert 1 == 2');
    expect(errors).toEqual([]);
  });

  test('the picker shows each example\'s and lesson\'s last run, green or red, over a reload, until Reset', async ({ page }) => {
    test.setTimeout(3 * CODE_LOAD);
    const { errors } = await openApp(page, { hash: '#python#pytest#calculator' });
    const runs = () => page.evaluate(() => window.livetest.progress());
    const btn = page.locator('#siteBtn');
    await codeReady(page, /^Python 3\.\d+\.\d+ · pytest/);
    expect(await runs()).toEqual({});
    await expect(btn).not.toHaveAttribute('data-status');
    // A whole run that passes is a ✓ on the picker's button, as a site's last run is
    expect(allPassed(await codeRun(page))).toBeGreaterThan(0);
    expect(await runs()).toEqual({ calculator: 'pass' });
    await expect(btn).toHaveAttribute('data-status', 'pass');
    // A lesson's run that misses a goal is a ✕, and one that meets them all a ✓
    await page.click('#practiceBtn');
    await codeReady(page, /^Python 3\.\d+\.\d+ · pytest/);
    await expect(btn).not.toHaveAttribute('data-status');
    expect(allPassed(await codeRun(page))).toBe(1);
    await expect(btn).toHaveAttribute('data-status', 'fail');
    expect(allPassed(await writeAnswer(page, 'username'))).toBeGreaterThan(0);
    expect((await goals(page)).every(([, met]) => met)).toBe(true);
    expect(await runs()).toEqual({ calculator: 'pass', username: 'pass' });
    await expect(btn).toHaveAttribute('data-status', 'pass');
    await page.click('#exampleBtn');

    // Kept over a reload: the list says so right after the idea, in words too, and the lesson's answer stays open
    await page.reload();
    await page.waitForFunction(() => typeof window.livetest?.progress === 'function');
    expect(await runs()).toEqual({ calculator: 'pass', username: 'pass' });
    await btn.click();
    const row = page.locator('.ex-tab[data-site="calculator"]');
    await expect(row).toHaveAttribute('data-status', 'pass');
    await expect(row).toHaveAccessibleName('Naming tests passed Calculator');
    await expect(page.locator('.ex-tab[data-site="counter"]')).not.toHaveAttribute('data-status');
    await page.keyboard.press('Escape');
    await page.goto('/index.html#python-practice#pytest#username');
    await expect(page.locator('#codeLesson .lesson-from')).toHaveText('Practice: Naming tests | Username (solved before)');
    await expect(page.locator('#codeLesson .lesson-answer')).toBeEnabled();

    // Reset forgets every run
    await page.click('#exampleBtn');
    await fromMenu(page, '#reset');
    expect(await runs()).toEqual({});
    await btn.click();
    await expect(page.locator('.ex-tab[data-status]')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
