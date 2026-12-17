// The basics: every unit framework covers the same ideas, in the same
// order, each linked to that framework's own documentation; and E2E's YAML,
// each sample a step the editor accepts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import { load } from './env.mjs';

const { GUIDE, ORDER, SECTIONS } = await load('src/code/guide.js');
const { YAML_GUIDE } = await load('src/html/guide.js');
const { renderGuide, renderIdea } = await load('src/guide.js');
const { validate } = await load('src/html/parse.js');
const HOSTS = { pytest: ['docs.pytest.org', 'docs.python.org'], unittest: ['docs.python.org'], jasmine: ['jasmine.github.io'], mocha: ['mochajs.org', 'www.chaijs.com', 'sinonjs.org'] };

test('the four frameworks, each with one sample per idea', () => {
  assert.deepEqual([...ORDER].sort(), Object.keys(GUIDE).sort());
  for (const fw of ORDER){
    assert.deepEqual(GUIDE[fw].sections.map(s => s.title), SECTIONS, fw);
    for (const s of GUIDE[fw].sections){
      assert.ok(s.text && s.code && s.links.length, `${fw}: ${s.text}`);
      for (const { text, code } of [s, ...(s.more ?? [])]){
        assert.ok(text && code, `${fw}: ${s.title}`);
        assert.ok(!/(^|\n)\s*(#|\/\/)/.test(code), `${fw} has no comments`);
      }
    }
  }
});

test('every link is its framework\'s own docs, over https', () => {
  for (const fw of ORDER){
    for (const { url } of [{ url: GUIDE[fw].docs }, ...GUIDE[fw].sections.flatMap(s => s.links)]){
      const u = new URL(url);
      assert.equal(u.protocol, 'https:', url);
      assert.ok(HOSTS[fw].includes(u.host), `${fw}: ${url}`);
    }
  }
});

test('the JavaScript samples parse', () => {
  for (const fw of ['jasmine', 'mocha']){
    for (const { code } of GUIDE[fw].sections.flatMap(s => [s, ...(s.more ?? [])])) assert.doesNotThrow(() => new Script(code), code);
  }
});

test('a page shows each idea, its code coloured, and links that open apart', () => {
  const html = renderGuide(GUIDE.pytest);
  SECTIONS.forEach((t, i) => assert.ok(html.includes(`<h3>${i + 1}. ${t}</h3>`), t));
  assert.match(html, /<i class="k">def<\/i>/);
  assert.match(html, /a file named <code>test_\*\.py<\/code>/);
  assert.ok(![...ORDER.map(fw => GUIDE[fw]), YAML_GUIDE].some(g => g.sections.some(s => (s.text.match(/`/g) || []).length % 2)), 'every ` is closed');
  assert.match(html, /href="https:\/\/docs\.pytest\.org\/en\/stable\/how-to\/fixtures\.html" target="_blank" rel="noopener"/);
});

test('every YAML sample is a test the editor accepts, linked to Playwright\'s and Cypress\'s docs', () => {
  for (const { title, code, links } of YAML_GUIDE.sections){
    const file = code.startsWith('- ') ? `test: t\nsteps:\n${code.replace(/^/gm, '  ')}` : code;
    const { spec, error } = validate(file);
    assert.ok(spec && !error, `${title}: ${error}`);
    assert.ok(links.every(l => new URL(l.url).protocol === 'https:'), title);
  }
  const html = renderGuide(YAML_GUIDE);
  assert.match(html, /<i class="act">click<\/i>/);
  assert.match(html, /href="https:\/\/playwright\.dev\/docs\/locators"/);
});

test('the Mock idea shows two examples apart: a replacement that answers, and a mock whose calls are checked', () => {
  for (const fw of ORDER){
    const s = GUIDE[fw].sections.find(x => x.title === 'Mocking');
    assert.equal(s.more.length, 1, fw);
    assert.match(s.code, /greeting\(\)/, `${fw}: the first checks the result`);
    assert.doesNotMatch(s.code, /[Cc]alled/, `${fw}: and no calls`);
    assert.match(s.more[0].code, /[Cc]alled/, `${fw}: the second checks a call`);
  }
  const html = renderGuide(GUIDE.pytest);
  assert.equal((html.match(/<section class="guide-sec">[\s\S]*?<\/section>/g).at(-1).match(/<pre /g) || []).length, 2);
});

test('an idea shows in every framework, each under its name, and no other idea', () => {
  const html = renderIdea(SECTIONS.indexOf('Expect an error'));
  assert.deepEqual([...html.matchAll(/<h3>(.*?)<\/h3>/g)].map(m => m[1]), ORDER.map(fw => GUIDE[fw].label));
  for (const fw of ORDER) assert.ok(html.includes(GUIDE[fw].hl(GUIDE[fw].sections[2].code).join('\n')), fw);
  assert.doesNotMatch(html, /test_adds_two_numbers/);
});
