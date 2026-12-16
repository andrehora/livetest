// The site catalog against the real pages. How an element is listed and keyed
// is read in tests/unit/catalog.test.mjs; what needs a browser is this — that
// every one of the hundred example pages, with its own scripts run, offers
// only targets that exist and parse, and that a run adds the screens it opens.
import { test, expect } from '@playwright/test';
import { openApp, runAll, selectSite, setSpeed, siteIds, fromMenu } from './app.mjs';

const ids = await siteIds();

// Wait for that site's page, not the one before it, to have rendered in the iframe.
async function frameReady(page, id){
  await page.waitForFunction(id => {
    const f = document.getElementById('app');
    if (!f.src.includes(`examples/html/${id}/`)) return false;
    const d = f.contentDocument;
    return !!d && !!d.body && d.body.children.length > 0;
  }, id);
}

// Harvest and check in one go, so the page can't change between the two.
function audit(page){
  return page.evaluate(() => {
    const cat = window.livetest.catalog.harvest();
    const problems = [];
    const withValue = (t, v) => t.replace(/\s*\}$/, `, value: ${JSON.stringify(v)} }`);
    const STEP = { click: 'click', toggle: 'check', other: 'expectVisible' };
    const check = (yaml, what) => {
      const { error } = window.livetest.validate(`test: t\nsteps:\n  - ${yaml}\n`);
      if (error) problems.push(`${what} does not parse: ${yaml} -> ${error}`);
    };
    for (const kind of ['click', 'field', 'select', 'toggle', 'other']){
      for (const e of cat[kind]){
        if (!window.livetest.query(e.parts, true).length) problems.push(`${kind} ${e.target} is not on the page`);
        if (kind === 'field') check(`fill: ${withValue(e.target, 'x')}`, kind);
        else if (kind === 'select') check(`select: ${withValue(e.target, e.options[0] ?? 'x')}`, kind);
        else check(`${STEP[kind]}: ${e.target}`, kind);
      }
    }
    for (const e of cat.texts.slice(0, 25)){
      if (!window.livetest.query({ text: e.text }, true).length) problems.push(`text “${e.text}” is not on the page`);
    }
    const counts = Object.fromEntries(['click', 'field', 'select', 'toggle', 'other', 'texts'].map(k => [k, cat[k].length]));
    return { problems, counts, roles: cat.roles };
  });
}

test.describe('Site catalog', () => {
  test('every site offers targets that exist and parse', async ({ page }) => {
    test.setTimeout(240_000);
    const { errors } = await openApp(page);
    for (const id of ids){
      await selectSite(page, id);
      await frameReady(page, id);
      const { problems, counts } = await audit(page);
      expect(problems, `${id}: catalog entries that are wrong`).toEqual([]);
      const actionable = counts.click + counts.field + counts.select + counts.toggle;
      expect(actionable, `${id}: nothing to act on was found`).toBeGreaterThan(0);
      expect(counts.texts, `${id}: no text to assert on was found`).toBeGreaterThan(0);
    }
    expect(errors).toEqual([]);
  });

  test('a run reveals screens the first page does not show', async ({ page }) => {
    await openApp(page, { site: 'login' });
    await frameReady(page, 'login');
    const before = await page.evaluate(() => window.livetest.catalog.harvest().texts.map(e => e.text));
    await setSpeed(page, 'fast');
    await runAll(page);
    const after = await page.evaluate(() => window.livetest.catalog.snapshot().texts.map(e => e.text));
    // Nothing is ever forgotten, and the run has been through the logged-in screen
    expect(after).toEqual(expect.arrayContaining(before));
    expect(after.length).toBeGreaterThan(before.length);
    // The labels a run puts beside each step's element are LiveTest's, not the site's
    expect(after.filter(t => /^(click|fill|select|check|uncheck|expect\w+)$/.test(t))).toEqual([]);
  });

  test('what a page adds later is offered without a run', async ({ page }) => {
    await openApp(page, { site: 'login' });
    await frameReady(page, 'login');
    // Long after load, as a slow fetch would
    await page.evaluate(() => {
      const d = document.getElementById('app').contentDocument;
      d.defaultView.setTimeout(() => {
        const b = d.createElement('button'); b.textContent = 'Arrived late'; d.body.append(b);
      }, 600);
    });
    await expect.poll(() => page.evaluate(() => window.livetest.catalog.snapshot('login').click.map(e => e.target)))
      .toContain('{ role: button, name: Arrived late }');
  });

  test('Reset forgets the site, since its data shapes the page', async ({ page }) => {
    await openApp(page, { site: 'login' });
    await frameReady(page, 'login');
    const targets = () => page.evaluate(() => window.livetest.catalog.snapshot('login').click.map(e => e.target));
    const fresh = await page.evaluate(() => window.livetest.catalog.harvest().click.map(e => e.target));

    await setSpeed(page, 'fast');
    await runAll(page);
    // The run went through states the plain page never shows, and they are kept
    expect((await targets()).length).toBeGreaterThan(fresh.length);

    await fromMenu(page, '#reset');
    await expect(page.locator('#summary')).toHaveText('');
    await frameReady(page, 'login');
    // Back to what the reloaded page offers, with the run's leftovers gone
    await expect.poll(targets).toEqual(fresh);
  });
});
