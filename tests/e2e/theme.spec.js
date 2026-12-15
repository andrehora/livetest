// The theme switch in a browser: the stored theme is on <html> before the
// stylesheet paints, survives a reload and Reset, and turns the panels dark
// whatever the system prefers. The example sites keep their own colours.
import { test, expect } from '@playwright/test';
import { openApp } from './app.mjs';

const bg = page => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const LIGHT_BG = 'rgb(238, 241, 245)', DARK_BG = 'rgb(14, 19, 27)';

test.describe('Theme', () => {
  test('the switch shows both, starts on the system\'s, and keeps your choice through a reload and Reset', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    const { errors } = await openApp(page, { hash: '#python' });
    const light = page.locator('#theme [data-theme-choice="light"]'), dark = page.locator('#theme [data-theme-choice="dark"]');
    const html = page.locator('html');
    await expect(page.getByRole('group', { name: 'Theme' })).toBeVisible();
    await expect(light).toHaveAttribute('aria-pressed', 'true');
    await expect(dark).toHaveAttribute('aria-pressed', 'false');
    await expect(html).not.toHaveAttribute('data-theme');
    expect(await bg(page)).toBe(LIGHT_BG);

    await dark.click();
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await expect(dark).toHaveAttribute('aria-pressed', 'true');
    await expect(light).toHaveAttribute('aria-pressed', 'false');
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
    await expect(dark).toHaveAttribute('aria-pressed', 'true');

    // Reset clears your work, not your theme
    await page.click('#reset');
    await expect(html).toHaveAttribute('data-theme', 'dark');

    await light.click();
    await expect(html).toHaveAttribute('data-theme', 'light');
    expect(await page.evaluate(() => localStorage.getItem('live-test-runner:theme'))).toBe('light');
    expect(await bg(page)).toBe(LIGHT_BG);
    expect(errors).toEqual([]);
  });

  test('on a dark system it starts on Dark', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await openApp(page, { hash: '#python' });
    await expect(page.locator('#theme [data-theme-choice="dark"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#theme [data-theme-choice="light"]')).toHaveAttribute('aria-pressed', 'false');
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

  test('on a phone the switch ends the row of Unit and E2E, worth tapping, and the first row keeps its three', async ({ page }) => {
    await openApp(page, { hash: '#python' });
    const top = async s => Math.round((await page.locator(s).boundingBox()).y);
    for (const width of [360, 390, 430]){
      await page.setViewportSize({ width, height: 740 });
      const first = await Promise.all(['#reset', '#share', '.repo-link'].map(top));
      expect(new Set(first).size, `${width}px: ${first}`).toBe(1);
      const area = await page.locator('.area-seg').boundingBox(), theme = await page.locator('#theme').boundingBox();
      expect(Math.abs(area.y + area.height / 2 - (theme.y + theme.height / 2)), `${width}px`).toBeLessThanOrEqual(2);
      expect(theme.x).toBeGreaterThan(area.x + area.width);
      for (const b of await page.locator('#theme button').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(28);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    }
  });
});
