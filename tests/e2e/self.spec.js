// LiveTest testing itself: the picker's last category, LiveTest, holds one site
// per feature, whose page is the app opened where that feature is. Its YAML
// tests run on that copy, which keeps its storage to itself. The menu's Test
// LiveTest is a shortcut to the category's first site.
import { test, expect } from '@playwright/test';
import { CODE_LOAD, describeFailures, fromMenu, openApp, runAll, selectSite, siteIds } from './app.mjs';

const ids = await siteIds();

test.describe('LiveTest testing itself', () => {
  test('is the picker\'s last category, and the menu opens its first site', async ({ page }) => {
    await openApp(page);
    await page.click('#siteBtn');
    await expect(page.locator('#tabs .pop-cat').last()).toContainText('LiveTest');
    await expect(page.locator('#tabs .tab:visible').last()).toHaveAttribute('data-site', 'smells');
    await page.keyboard.press('Escape');

    // The shortcut opens the category's first site
    await fromMenu(page, '#selfTest');
    await expect(page.locator('#siteName')).toHaveText('Navigation');
    expect(new URL(page.url()).hash).toBe('#e2e#navigation');
    await expect(page.locator('#siteCount')).toHaveText(`${ids.length - 4} of ${ids.length}`);

    // The copy opens where the feature is, and has no shortcut of its own
    const inner = page.frameLocator('#app');
    await expect(inner.locator('#codeFile')).toHaveText('counter.py', { timeout: CODE_LOAD });
    await inner.locator('#menuBtn').click();
    await expect(inner.locator('#selfTest')).toBeHidden();
  });

  test('Unit tests: its tests pass on a copy of the app, which keeps its storage to itself', async ({ page }) => {
    test.setTimeout(4 * CODE_LOAD);
    const { errors } = await openApp(page);
    const stored = () => page.evaluate(() => Object.fromEntries(
      Object.keys(localStorage).filter(k => k.startsWith('live-test-runner')).map(k => [k, localStorage.getItem(k)])));
    await selectSite(page, 'unit-tests');

    const before = await stored();
    const res = await runAll(page, { timeout: 3 * CODE_LOAD });
    expect(res.tests.every(t => t.state === 'passed'), describeFailures(res)).toBe(true);
    expect(res.tests.flatMap(t => t.warnings), 'page errors in the copy').toEqual([]);
    // The run's own history and status are the outer copy's to keep; nothing else
    // changed, though the copy ran its tests and failed them once.
    const after = await stored();
    for (const k of ['live-test-runner:status', 'live-test-runner:history']){ delete before[k]; delete after[k]; }
    expect(after).toEqual(before);
    expect(errors).toEqual([]);
  });

  test('exports to the address the app is served at, opened where the feature is', async ({ page }) => {
    await openApp(page, { site: 'unit-tests' });
    await expect(page.locator('#spec')).toHaveValue(/test: Runs the tests and all pass/);
    const ex = await page.evaluate(() => {
      const { validate, toPlaywright, toCypress } = window.livetest;
      const { spec } = validate(document.getElementById('spec').value);
      return { pw: toPlaywright(spec), cy: toCypress(spec) };
    });
    expect(ex.pw).toContain('baseURL: "http://localhost:4173"');
    expect(ex.pw).toContain("await page.goto('/index.html#python#pytest#counter');");
    expect(ex.cy).toContain('const BASE = "http://localhost:4173"');
    expect(ex.cy).toContain("cy.visit(BASE + '/index.html#python#pytest#counter');");
  });
});
