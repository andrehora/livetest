// The theme switch: light and dark side by side, pressed on the one showing,
// the system's until you choose, then yours, set on <html> and kept. That the
// stored theme is on before the first paint, and survives a reload and Reset,
// is theme.spec in a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './env.mjs';

const { THEME, setTheme, theme } = await load('src/theme.js');
const root = document.documentElement;
const side = t => document.querySelector(`#theme [data-theme-choice="${t}"]`);
const pressed = t => side(t).getAttribute('aria-pressed');

test('until you choose, the theme is the system\'s, and nothing is kept', () => {
  assert.equal(root.dataset.theme, undefined);
  assert.equal(theme(), 'light');               // the test system prefers light
  assert.equal(pressed('light'), 'true');
  assert.equal(pressed('dark'), 'false');
  assert.equal(localStorage.getItem(THEME), null);
});

test('each side sets its theme on <html>, keeps it, and is the one pressed', () => {
  side('dark').click();
  assert.equal(root.dataset.theme, 'dark');
  assert.equal(localStorage.getItem(THEME), 'dark');
  assert.deepEqual([pressed('light'), pressed('dark')], ['false', 'true']);
  side('dark').click();                         // the side you are on stays on
  assert.equal(theme(), 'dark');
  side('light').click();
  assert.equal(root.dataset.theme, 'light');
  assert.equal(localStorage.getItem(THEME), 'light');
  assert.deepEqual([pressed('light'), pressed('dark')], ['true', 'false']);
});

test('only light and dark are themes', () => {
  setTheme('dark');
  setTheme('sepia');
  assert.equal(theme(), 'dark');
  setTheme('light');
});
