// Modes: which panels the left column has at all. Explore is the tests, and
// Create adds a panel of its own. The choice is in the app bar, beside the
// example, because every panel below answers to it. Mutation and Smells are
// tabs beside Results in both.
import { test, expect } from '@playwright/test';
import { CODE_LOAD, openApp, runAll, setMode, setSpeed, setTab, chooseSetup } from './app.mjs';

const SITE = 'coupon-code';
const overflow = page => page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight);
// The panels on screen, top to bottom, named the way the column reads.
const panels = page => page.evaluate(() => [...document.querySelectorAll('.left > .panel')]
  .filter(p => p.getClientRects().length)
  .map(p => p.className.match(/([a-z]+)-panel/)[1]));
// What the column leaves unused below its last panel: a mode must not leave a
// gap, and a fold must not leave a panel stretched past its own rows.
const slack = page => page.evaluate(() => {
  const open = [...document.querySelectorAll('.left > .panel')].filter(p => p.getClientRects().length);
  return Math.round(document.getElementById('left').getBoundingClientRect().bottom
    - open[open.length - 1].getBoundingClientRect().bottom);
});

test.describe('Modes', () => {
  test('Create, Mutation and Smells are tabs beside Results', async ({ page }) => {
    const { errors } = await openApp(page, { site: SITE });

    // Explore is the tests and what they did.
    await expect(page.locator('.mode-seg')).toHaveCount(0);
    expect(await panels(page)).toEqual(['tests', 'results']);
    await expect(page.locator('.res-seg [data-resview="results"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#hunt')).toBeHidden();

    // Mutation asks whether these tests would notice the page going wrong.
    await setTab(page, 'mutation');
    expect(await panels(page)).toEqual(['tests', 'results']);
    await expect(page.locator('#results')).toBeHidden();
    await expect(page.locator('#hunt')).toBeVisible();
    await expect(page.locator('#bugs .bug-row')).toHaveCount(8);
    await expect(page.locator('#bugScore')).toHaveText('8 mutations');

    // Smells reads the tests rather than a run.
    await setTab(page, 'smells');
    await expect(page.locator('#bugTab')).toBeHidden();
    await expect(page.locator('#smellScore')).toHaveText('No smells in 3 tests');

    // Create is the tab that changes what the editor holds, so it is the mode too
    await setTab(page, 'create');
    expect(await page.evaluate(() => window.livetest.modes.get())).toBe('create');
    expect(await panels(page)).toEqual(['tests', 'results']);
    await expect(page.locator('#createTab')).toBeVisible();
    await expect(page.locator('#smellTab')).toBeHidden();

    await setTab(page, 'results');
    expect(await page.evaluate(() => window.livetest.modes.get())).toBe('explore');
    expect(await panels(page)).toEqual(['tests', 'results']);
    await expect(page.locator('#results .test').first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('no mode makes the desktop page scroll, or leaves the column half empty', async ({ page }) => {
    await openApp(page, { site: SITE });
    for (const mode of ['explore', 'create']) for (const tab of ['results', 'mutation', 'smells']){
      await setMode(page, mode);
      await setTab(page, tab);
      for (const height of [720, 900, 1000]){
        await page.setViewportSize({ width: 1440, height });
        expect(await overflow(page), `page scrolls at 1440x${height} in ${mode}, ${tab}`).toBeLessThanOrEqual(1);
        expect(await slack(page), `${mode}, ${tab} leaves a gap at 1440x${height}`).toBeLessThanOrEqual(2);
      }
    }
  });

  // Every fold is a way to hide a list, and between them they can leave the
  // column scrolling, half empty, or showing a panel stretched over a body it
  // is no longer drawing. None of the three is allowed in any mode.
  test('no combination of folds scrolls the page or leaves a panel blank', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await openApp(page, { site: SITE });
    const state = k => page.evaluate(k => document.getElementById('left').dataset[k] || 'open', k);
    const setResults = async want => {
      for (let i = 0; i < 4 && (await state('results') === 'collapsed') !== want; i++) await page.click('#foldAll');
    };
    const toggle = async (sel, k, want) => {
      if ((await state(k) === 'collapsed') !== want) await page.click(sel);
    };
    for (const [mode, foldSel, foldKey, tab = 'results'] of [['explore'],
      ['explore', null, null, 'mutation'], ['explore', null, null, 'smells'],
      ['create', null, null, 'create']]){
      await setMode(page, mode);
      await setResults(false);
      await setTab(page, tab);
      for (const results of [false, true]) for (const other of foldSel ? [false, true] : [false]) for (const spec of [false, true]){
        await setResults(results);
        if (foldSel) await toggle(foldSel, foldKey, other);
        await toggle('#foldSpec', 'spec', spec);
        const where = `${mode} ${tab}: results=${results} ${foldKey || ''}=${other} code=${spec}`;
        expect(await overflow(page), `page scrolls with ${where}`).toBeLessThanOrEqual(1);
        // Folding everything leaves nothing on screen that could grow, and a
        // gap is honester there than a panel stretched over its hidden body.
        if (!(spec && results && (!foldSel || other))) expect(await slack(page), `gap with ${where}`).toBeLessThanOrEqual(2);
        const blank = await page.evaluate(() => [...document.querySelectorAll('.left > .panel')]
          .filter(p => p.getClientRects().length && !p.classList.contains('tests-panel'))
          .filter(p => {
            const head = p.querySelector('.panel-head');
            const body = [...p.children].find(c => c !== head && c.getClientRects().length) || [...p.children].find(c => c !== head);
            return body && body.hidden && p.getBoundingClientRect().height > head.getBoundingClientRect().height + 4;
          }).map(p => p.className));
        expect(blank, `panel stretched over a hidden body with ${where}`).toEqual([]);
      }
      await setResults(false);
      if (foldSel) await toggle(foldSel, foldKey, false);
      await toggle('#foldSpec', 'spec', false);
    }
  });

  test('folding the code gives the room to Results', async ({ page }) => {
    await openApp(page, { site: SITE, tab: 'mutation' });
    const h = sel => page.locator(sel).boundingBox().then(b => Math.round(b.height));
    const was = await h('.results-panel');
    await page.click('#foldSpec');
    await expect(page.locator('#editor')).toBeHidden();
    expect(await h('.results-panel')).toBeGreaterThan(was);
    expect(await slack(page)).toBeLessThanOrEqual(2);
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    // Nothing above the editor's handle left to split.
    await expect(page.locator('#rowResizer')).toBeHidden();
  });

  test('the mode is remembered, and changing it repairs the page', async ({ page }) => {
    await openApp(page, { site: SITE, mode: 'create' });
    await page.reload();
    await page.waitForFunction(() => typeof window.livetest?.selectSite === 'function');
    expect(await page.evaluate(() => window.livetest.modes.get())).toBe('create');
    await setMode(page, 'explore');

    // A page left broken on purpose stays broken across tabs, with the bar
    // saying so, but not into another mode.
    await setTab(page, 'mutation');
    await page.locator('.bug-row', { hasText: 'The discount is 15%' }).locator('.bug-btn').click();
    await expect(page.locator('#bugbar')).toBeVisible();
    await setTab(page, 'results');
    await expect(page.locator('#bugbar')).toBeVisible();
    await setMode(page, 'create');
    await expect(page.locator('#bugbar')).toBeHidden();
    await setMode(page, 'explore');
    await expect(page.locator('#bugbar')).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.livetest.bugs.report().items.some(i => i.live))).toBe(false);

    // And the repaired page is the one the tests run against.
    await setSpeed(page, 'fast');
    expect((await runAll(page)).state).toBe('ok');
  });

  test('the Mutation tab follows the example it belongs to', async ({ page }) => {
    await openApp(page, { site: SITE, tab: 'mutation' });
    await expect(page.locator('#bugs .bug-row')).toHaveCount(8);
    await page.evaluate(() => window.livetest.selectSite('click-counter'));
    await expect(page.locator('#bugs .bug-row')).toHaveCount(0);
    await expect(page.locator('#bugs .list-note')).toContainText('ships no mutations yet');
  });

  // A link that names the mode is a link to what you were doing, not only to
  // what you were looking at. The example is left out when it is the mode's first.
  test('the mode is half the link, and the default half is left out', async ({ page }) => {
    await openApp(page, { site: SITE });
    expect(new URL(page.url()).hash).toBe('#e2e#coupon-code');

    await setMode(page, 'create');
    await expect.poll(() => new URL(page.url()).hash).toBe('#e2e-create#coupon-code');
    expect(await page.evaluate(() => window.livetest.share.url())).toMatch(/#e2e-create#coupon-code$/);

    // Home is the first example, so a link to it in a mode names only the mode.
    await page.evaluate(() => window.livetest.selectSite(window.livetest.SITE_IDS[0]));
    await expect.poll(() => new URL(page.url()).hash).toBe('#e2e-create');
    // Home is Python, so Explore on the first example names the mode too.
    await setMode(page, 'explore');
    await expect.poll(() => new URL(page.url()).hash).toBe('#e2e');
  });

  test('a pasted link opens the mode and the example it names', async ({ page }) => {
    await openApp(page);
    await page.evaluate(() => { location.hash = '#e2e-create#coupon-code'; });
    await expect.poll(() => page.evaluate(() => window.livetest.modes.get())).toBe('create');
    await expect(page.locator('#siteName')).toHaveText('Coupon code');
    await expect(page.locator('#createTab')).toBeVisible();

    // Explore names the sites' language and the example
    await page.evaluate(() => { location.hash = '#e2e#click-counter'; });
    await expect.poll(() => page.evaluate(() => window.livetest.modes.get())).toBe('explore');
    await expect(page.locator('#siteName')).toHaveText('Counter');

    // A code mode's link names its own example, read before the mode changes the address
    await page.evaluate(() => { location.hash = '#python-create#pytest#stack'; });
    await expect.poll(() => page.evaluate(() => window.livetest.modes.get())).toBe('python-create');
    await expect(page.locator('#siteName')).toHaveText('Stack');
    await expect.poll(() => new URL(page.url()).hash).toBe('#python-create#pytest#stack');

    // And opening one cold works the same way.
    const { errors } = await openApp(page, { hash: '#e2e#login' });
    expect(await page.evaluate(() => window.livetest.modes.get())).toBe('explore');
    await expect(page.locator('#siteName')).toHaveText('Login');
    expect(new URL(page.url()).hash).toBe('#e2e#login');

    // A hash in any other shape is home, and says so
    for (const hash of ['#login', '#explore', '#create#login', '#stack', '#unit', '#unit#python#pytest#stack']){
      await openApp(page, { hash });
      expect(await page.evaluate(() => window.livetest.modes.get())).toBe('python');
      await expect(page.locator('#siteName')).toHaveText('Counter');
      expect(new URL(page.url()).hash).toBe('#python#pytest#counter');
    }
    expect(errors).toEqual([]);
  });

  test('the bar asks Code or Site, the Create tab Explore or Create, and the Tests panel the language', async ({ page }) => {
    const { errors } = await openApp(page, { site: SITE });
    const area = a => page.locator(`.area-seg [data-area="${a}"]`);
    const create = page.locator('.code-seg [data-codetab="create"]');
    await expect(area('html')).toHaveAttribute('aria-pressed', 'true');
    await setMode(page, 'create');

    // Code, Site and a language keep the side you are on, and a side the language
    const now = () => page.evaluate(() => window.livetest.modes.get());
    await area('code').click();
    expect(await now()).toBe('python-create');
    await expect(create).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#setupBtn')).toHaveAttribute('data-lang', 'python');
    await chooseSetup(page, { lang: 'js' });
    expect(await now()).toBe('javascript-create');
    expect(new URL(page.url()).hash).toBe('#javascript-create#jasmine#counter');
    await page.click('.code-seg [data-codetab="results"]');
    expect(await now()).toBe('javascript');
    await area('html').click();
    expect(await now()).toBe('explore');
    await page.click('.res-seg [data-resview="create"]');
    expect(await now()).toBe('create');
    expect(errors).toEqual([]);
  });

  test('the mode is reachable and tappable on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await openApp(page, { site: SITE });
    await expect(page.locator('.area-seg')).toBeVisible();
    // A row of their own, the two names sharing it, each worth tapping, without
    // pushing the bar sideways — which the sideways check below is what guards.
    const buttons = await page.locator('.area-seg button').all();
    const boxes = await Promise.all(buttons.map(b => b.boundingBox()));
    expect(boxes).toHaveLength(2);
    expect(new Set(boxes.map(b => Math.round(b.y))).size).toBe(1);
    for (const b of boxes) expect(b.height).toBeGreaterThanOrEqual(28);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

    // Stacked, the panels keep their order, and the tabs are worth tapping too.
    await setTab(page, 'mutation');
    await expect(page.locator('#bugs .bug-row').first()).toBeVisible();
    for (const b of await page.locator('.res-seg button:visible').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(28);
    // A phone has no Create
    await expect(page.locator('.res-seg [data-resview="create"]')).toBeHidden();
  });
});

test.describe('Links', () => {
  // What the page shows: the mode, the example, its files, and the framework
  // and language pressed. A link is right when a fresh page opened on it shows the same.
  const screen = page => page.evaluate(() => {
    const text = sel => document.querySelector(sel)?.textContent.trim() ?? null;
    const code = !!window.livetest.code.state().mode;
    return {
      mode: document.documentElement.dataset.mode, example: text('#siteName'),
      ...(code && { code: text('#codeFile'), tests: text('#codeTestsFile'),
        framework: document.querySelector('#setupList [aria-pressed="true"]')?.dataset.fw,
        lang: document.querySelector('#setupList [aria-pressed="true"]')?.dataset.lang })
    };
  });
  // The chip says TypeScript before the files are renamed for it, so wait for the files
  const typescript = page => expect(page.locator('#codeFile')).toHaveText(/\.ts$/, { timeout: CODE_LOAD });
  const places = [
    ['Python, unittest', '#python#pytest#stack', page => chooseSetup(page, { fw: 'unittest' })],
    ['TypeScript, Mocha, first example', '#javascript#jasmine#counter', async page => {
      await chooseSetup(page, { lang: 'ts' });
      await chooseSetup(page, { fw: 'mocha' });
      await typescript(page);
    }],
    ['TypeScript Create', '#javascript-create#jasmine#calculator', async page => {
      await chooseSetup(page, { lang: 'ts' });
      await typescript(page);
    }],
    ['the first lesson', '#python#pytest#calculator', page => page.click('.code-seg [data-codetab="practice"]')],
    ['a site', '#e2e#coupon-code', async () => {}]
  ];
  for (const [name, hash, go] of places){
    test(`the link says what is on screen: ${name}`, async ({ page, context }) => {
      const { errors } = await openApp(page, { hash });
      await go(page);
      // the files name the framework and language, so once they do, the page has settled
      await expect.poll(async () => JSON.stringify(await screen(page))).not.toContain('null');
      const shown = await screen(page);
      const other = await context.newPage();
      const opened = await openApp(other, { hash: new URL(page.url()).hash });
      await expect.poll(() => screen(other)).toEqual(shown);
      expect(new URL(other.url()).hash).toBe(new URL(page.url()).hash);
      expect([...errors, ...opened.errors]).toEqual([]);
    });
  }
});
