// The theme switch, in the app bar's menu, in a browser: the stored theme is on <html> before the
// stylesheet paints, survives a reload and Reset, and turns the panels dark
// whatever the system prefers. The example sites keep their own colours.
import { test, expect } from '@playwright/test';
import { fromMenu, openApp } from './app.mjs';

const bg = page => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const LIGHT_BG = 'rgb(238, 241, 245)', DARK_BG = 'rgb(14, 19, 27)';

test.describe('Theme', () => {
  test('the menu\'s switch starts on the system\'s, and keeps your choice through a reload and Reset', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    const { errors } = await openApp(page, { hash: '#python#pytest#counter' });
    const dark = page.locator('#theme'), html = page.locator('html');
    await page.click('#menuBtn');
    await expect(page.getByRole('menuitemcheckbox', { name: 'Dark theme' })).toBeVisible();
    await expect(dark).toHaveAttribute('aria-checked', 'false');
    await expect(html).not.toHaveAttribute('data-theme');
    expect(await bg(page)).toBe(LIGHT_BG);

    await dark.click();
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await expect(dark).toHaveAttribute('aria-checked', 'true');
    // Chosen, the menu closes
    await expect(page.locator('#appMenu')).toBeHidden();
    expect(await bg(page)).toBe(DARK_BG);
    // the parts the browser draws follow it too
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark');

    // Dark from the first paint: set before the stylesheet, not after main.js
    await page.addInitScript(() => document.addEventListener('readystatechange', () => {
      if (document.readyState === 'interactive') window.__themeAtParse = document.documentElement.dataset.theme;
    }, { once: true }));
    await page.reload();
    await page.waitForFunction(() => typeof window.livetest?.theme?.get === 'function');
    expect(await page.evaluate(() => window.__themeAtParse)).toBe('dark');
    await expect(dark).toHaveAttribute('aria-checked', 'true');

    // Reset clears your work, not your theme
    await fromMenu(page, '#reset');
    await expect(html).toHaveAttribute('data-theme', 'dark');

    await fromMenu(page, '#theme');
    await expect(html).toHaveAttribute('data-theme', 'light');
    expect(await page.evaluate(() => localStorage.getItem('live-test-runner:theme'))).toBe('light');
    expect(await bg(page)).toBe(LIGHT_BG);
    expect(errors).toEqual([]);
  });

  test('on a dark system it starts on Dark', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await openApp(page, { hash: '#python#pytest#counter' });
    await expect(page.locator('#theme')).toHaveAttribute('aria-checked', 'true');
  });

  test('Light holds on a dark system, and the example sites keep their own colours', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    const { errors } = await openApp(page, { site: 'login' });
    expect(await bg(page)).toBe(DARK_BG);
    await page.evaluate(() => window.livetest.theme.set('light'));
    expect(await bg(page)).toBe(LIGHT_BG);
    await page.evaluate(() => window.livetest.theme.set('dark'));
    const siteBg = await page.frameLocator('#app').locator('body').evaluate(b => getComputedStyle(b).backgroundColor);
    expect(siteBg).toBe('rgb(255, 255, 255)');
    expect(errors).toEqual([]);
  });

  test('on a phone the menu ends the first row, on the right, worth tapping, and opens inside the screen', async ({ page }) => {
    await openApp(page, { hash: '#python#pytest#counter' });
    const box = s => page.locator(s).boundingBox();
    const mid = b => Math.round(b.y + b.height / 2);
    for (const width of [360, 390, 430, 520]){
      await page.setViewportSize({ width, height: 740 });
      const [brand, repo, menu] = await Promise.all(['.brand', '.repo-link', '#menuBtn'].map(box));
      expect(Math.max(mid(brand), mid(repo), mid(menu)) - Math.min(mid(brand), mid(repo), mid(menu)), `${width}px`).toBeLessThanOrEqual(2);
      expect(menu.x).toBeGreaterThan(repo.x + repo.width);
      expect(menu.x + menu.width).toBeGreaterThan(width - 24);
      expect(menu.height).toBeGreaterThanOrEqual(28);
      // Unit and E2E fill the first row between the name and the repository,
      // and the name stays whole
      const area = await box('.area-seg');
      expect(Math.abs(mid(area) - mid(menu)), `${width}px`).toBeLessThanOrEqual(2);
      expect(area.x).toBeGreaterThanOrEqual(brand.x + brand.width);
      expect(area.x + area.width).toBeLessThanOrEqual(repo.x);
      await expect(page.locator('.brand-name')).toBeVisible();
      expect(await page.locator('.brand-name').evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
      await page.click('#menuBtn');
      const list = await box('#appMenu');
      expect(list.x).toBeGreaterThanOrEqual(0);
      expect(list.x + list.width).toBeLessThanOrEqual(width);
      await page.keyboard.press('Escape');
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    }
  });
});
