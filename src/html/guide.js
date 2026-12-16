import { hlLine } from './editor.js';

/* ---------- YAML test basics: how to write an E2E test, step by step ----------
   Data only; src/guide.js shows it. The YAML is LiveTest's own, so each
   section links what the step becomes when exported: Playwright's and
   Cypress's docs for the same idea.                                        */

const PW = 'https://playwright.dev/docs/';
const CY = 'https://docs.cypress.io/app/';

export const YAML_GUIDE = {
  label: 'YAML', hl: text => text.split('\n').map(hlLine), docs: `${PW}writing-tests`,
  sections: [
    { title: 'Write a test',
      text: 'A test is a `test:` line with its title, then `steps:` with one step per line, each starting with `- `. Every test starts fresh on the site\'s first page.',
      code: 'test: Valid login opens the dashboard\nsteps:\n  - fill: { label: Email, value: ana@example.test }\n  - fill: { label: Password, value: secret123 }\n  - click: { role: button, name: Log in }\n  - expectText: Welcome back',
      links: [{ label: 'YAML syntax', url: 'https://yaml.org/spec/1.2.2/#chapter-2-language-overview' }, { label: 'Playwright tests', url: `${PW}writing-tests` }, { label: 'Cypress tests', url: `${CY}core-concepts/writing-and-organizing-tests` }] },
    { title: 'Find an element',
      text: 'Say what a person sees: a `role` and its `name`, a `label`, a `placeholder` or `text`. A plain string finds by text. Prefer `role` and `label`: they are how a screen reader finds it too.',
      code: '- click: { role: button, name: Log in }\n- click: { role: link, name: Help }\n- fill: { label: Email, value: ana@example.test }\n- fill: { placeholder: Search, value: shoes }\n- click: { text: Forgot password? }\n- click: Send',
      links: [{ label: 'Playwright locators', url: `${PW}locators` }, { label: 'Which query to use', url: 'https://testing-library.com/docs/queries/about/#priority' }, { label: 'ARIA roles', url: 'https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles' }] },
    { title: 'Act on the page',
      text: '`click`, `fill`, `select`, `check` and `uncheck`. A `value` goes inside the braces, beside the target.',
      code: '- click: { role: button, name: Add to cart }\n- fill: { label: Quantity, value: 2 }\n- select: { label: Country, value: Portugal }\n- check: { label: Gift wrap }\n- uncheck: { label: Send me offers }',
      links: [{ label: 'Playwright actions', url: `${PW}input` }, { label: 'Cypress actions', url: `${CY}core-concepts/interacting-with-elements` }] },
    { title: 'Check the result',
      text: 'A test without a check checks nothing. `expectText` and `expectNoText` read the whole page; `expectVisible` finds one element; `expectNumber` accepts a number between `min` and `max`, for values that change.',
      code: '- expectText: Order placed\n- expectNoText: Something went wrong\n- expectVisible: { role: button, name: Log out }\n- expectNumber: { text: Total, min: 10, max: 20 }',
      links: [{ label: 'Playwright assertions', url: `${PW}test-assertions` }, { label: 'Cypress assertions', url: `${CY}references/assertions` }] },
    { title: 'Repeat the first steps',
      text: 'Steps under `beforeEach:`, at the top of the file, run at the start of every test.',
      code: 'beforeEach:\n  - fill: { label: Email, value: ana@example.test }\n  - click: { role: button, name: Log in }\n\ntest: Log out returns to the login form\nsteps:\n  - click: { role: button, name: Log out }\n  - expectVisible: { role: button, name: Log in }',
      links: [{ label: 'Playwright beforeEach', url: `${PW}api/class-test#test-before-each` }, { label: 'Cypress hooks', url: `${CY}core-concepts/writing-and-organizing-tests#Hooks` }] },
    { title: 'Wait and vary',
      text: 'Each step waits up to 4 seconds for its element or text; `timeout` gives a slow one longer. `${unique}` changes every run, so a test can make a new account each time (quote it inside braces). `wait` pauses, but a `timeout` is better.',
      code: '- expectText: Report ready\n  timeout: 8000\n- fill: { label: Username, value: "ana${unique}" }\n- wait: 500',
      links: [{ label: 'Playwright auto-waiting', url: `${PW}actionability` }, { label: 'Cypress retry-ability', url: `${CY}core-concepts/retry-ability` }, { label: 'Cypress wait', url: 'https://docs.cypress.io/api/commands/wait' }] }
  ]
};
