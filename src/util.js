// Text safe to put in markup
export const escH = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const sleep = ms => new Promise(r => setTimeout(r, ms));
// Text as a person reads it: one space between words, and for norm, case-insensitive
export const norm = s => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
export const clean = s => String(s ?? '').replace(/\s+/g, ' ').trim();
// "1 test", "3 tests": a count and its noun, the noun made plural by an s
// unless another plural is given
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
// Text that matches itself, put into a regular expression
// A name longer than `max` with its middle cut to "…". A path loses whole
// folders, keeping as many of the last ones as fit, as they are what tell two
// files apart ("examples/…/unittest/test_stack.py"), then as many of the first;
// anything else, or a path whose last part alone is too long, loses characters,
// more of its end kept.
export function middleEllipsis(text, max = 36){
  if (text.length <= max) return text;
  const parts = text.split('/');
  for (let tail = parts.length - 1; tail >= 1; tail--){
    for (let head = parts.length - 1 - tail; head >= 0; head--){
      const cut = [...parts.slice(0, head), '…', ...parts.slice(-tail)].join('/');
      if (cut.length <= max) return cut;
    }
  }
  const tail = Math.ceil((max - 1) * 0.6);
  return `${text.slice(0, max - 1 - tail)}…${text.slice(-tail)}`;
}
export const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// How a score reads, in three bands: all of it, most of it (60% on), or less
export const band = p => (p === 100 ? 'ok' : p >= 60 ? 'warn' : 'bad');
// What a Results head says when a run ends, in every mode alike: how many
// tests ran, how many passed, and how long it took. `ok` is whether it is good news.
export function runSummary({ ran, passed, secs, stopped = false }){
  const noun = n => (n === 1 ? 'test' : 'tests');
  if (stopped) return { text: `Stopped. ${passed} of ${ran} ${noun(ran)} passed.`, ok: false };
  if (passed === ran) return { text: `${ran === 1 ? 'The test' : `All ${ran} tests`} passed in ${secs}s`, ok: true };
  return { text: `${ran - passed} of ${ran} ${noun(ran)} failed (${secs}s)`, ok: false };
}
// A button that changes its label while it works (Run tests to Stop) keeps the
// width it had, so nothing beside it moves; it lets go once it is back.
export function holdWidth(btn, hold){
  if (!hold) btn.style.minWidth = '';
  else if (!btn.style.minWidth && btn.offsetWidth) btn.style.minWidth = `${btn.offsetWidth}px`;
}
