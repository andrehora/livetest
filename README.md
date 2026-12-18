[![Unit tests](https://github.com/andrehora/livetest/actions/workflows/unit.yml/badge.svg)](https://github.com/andrehora/livetest/actions/workflows/unit.yml)

# LiveTest

https://andrehora.github.io/livetest/

LiveTest runs unit and e2e tests in the browser:

- **Unit:** Python (pytest, unittest) or JavaScript/TypeScript (Jasmine, Mocha) tests against a small module.
- **E2E:** YAML tests run live against example sites, and export to Playwright and Cypress.

## Running it

```sh
npm run serve
```

Then open http://localhost:4173

## Tests

Setup:

```sh
npm install
npx playwright install chromium
```

Then:

```sh
npm test                 # all tests (unit and e2e)
npm run test:unit        # unit tests only
npm run test:e2e         # Playwright e2e tests only
npm run lint && npm run lint:css
```