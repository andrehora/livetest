// The theme switch: Dark theme in the app bar's menu, checked while dark shows,
// the system's until you choose, then yours, set on <html> and kept. That the
// stored theme is on before the first paint, and survives a reload and Reset,
// is theme.spec in a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './env.mjs';

const { THEME, setTheme, theme } = await load('src/theme.js');
const root = document.documentElement;
const toggle = () => document.getElementById('theme');
const checked = () => toggle().getAttribute('aria-checked');

test('until you choose, the theme is the system\'s, and nothing is kept', () => {
  assert.equal(root.dataset.theme, undefined);
  assert.equal(theme(), 'light');               // the test system prefers light
  assert.equal(checked(), 'false');
  assert.equal(localStorage.getItem(THEME), null);
});

test('the switch flips the theme on <html>, keeps it, and is checked while dark', () => {
  toggle().click();
  assert.equal(root.dataset.theme, 'dark');
  assert.equal(localStorage.getItem(THEME), 'dark');
  assert.equal(checked(), 'true');
  toggle().click();
  assert.equal(root.dataset.theme, 'light');
  assert.equal(localStorage.getItem(THEME), 'light');
  assert.equal(checked(), 'false');
});

test('only light and dark are themes', () => {
  setTheme('dark');
  setTheme('sepia');
  assert.equal(theme(), 'dark');
  setTheme('light');
});
