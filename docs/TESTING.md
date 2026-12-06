# Testing

Three layers run against real code, not mocks of the framework:

| Layer       | Runner     | Scope                                                                                        |
| ----------- | ---------- | -------------------------------------------------------------------------------------------- |
| Unit        | Vitest     | Pure helpers: hosts, phones, slugs, money, social URLs, QR, i18n, validation, cart           |
| Integration | Vitest     | Services against PostgreSQL: shops, products, orders, outbox, Telegram linking, social links |
| Security    | Vitest     | Permission predicates, password/session handling, URL/upload hardening, tenant boundaries    |
| E2E         | Playwright | Real browser against a production build and dedicated DB                                     |

## Commands

```bash
npm run format:check
npm run lint
npm run typecheck

npm test                 # unit + integration + security
npm run test:unit
npm run test:integration

npm run test:e2e         # builds, seeds the E2E DB, starts next on :3010, runs Playwright
```

`npm run test:e2e` executes `pretest:e2e` (`npm run build`), then Playwright's
`webServer` starts `next start -p 3010`. The global setup runs
`scripts/e2e-setup.ts`, which applies migrations, truncates and reseeds the
dedicated E2E database.

## Test environment

Vitest uses `TEST_DATABASE_URL`; Playwright uses `E2E_DATABASE_URL`. Both must
point at a disposable PostgreSQL database (never production). The setup scripts
refuse to run E2E against the same URL as `DATABASE_URL` unless `--force` is
passed explicitly.

Playwright configuration:

- `baseURL`: `http://localhost:3010`
- locale `uz-Latn`, timezone `Asia/Tashkent`
- one worker (`fullyParallel: false`) because fixtures share a database
- traces and screenshots on failure in `test-results/`, HTML report in
  `playwright-report/`
- storage: `var/e2e-uploads`, Telegram transport: `fake`

## E2E fixtures

Created by `scripts/e2e-fixtures.ts` on every run:

| Actor      | Phone           | Password           | Host                        |
| ---------- | --------------- | ------------------ | --------------------------- |
| Superadmin | `+998900000001` | `E2eSuperPass123!` | `localhost:3010`            |
| Owner 1    | `+998900000002` | `E2eOwnerPass123!` | `gul-buketi.localhost:3010` |
| Owner 2    | `+998900000003` | `E2eOwnerPass123!` | `atirgul.localhost:3010`    |

Shop 1 also has the legacy alias `eski-gul`. Fixtures include products with
images and two shops for cross-tenant isolation checks. The `shops.spec.ts`
suite creates its own shop so the seeded shops stay stable.

## Coverage map

| Area                          | Unit | Integration | Security | E2E |
| ----------------------------- | :--: | :---------: | :------: | :-: |
| Host/tenant parsing           |  ✓   |             |    ✓     |  ✓  |
| Phone normalization           |  ✓   |             |          |  ✓  |
| Slug rules                    |  ✓   |      ✓      |          |  ✓  |
| Money/price formatting        |  ✓   |             |          |  ✓  |
| Social URL allowlist          |  ✓   |      ✓      |    ✓     |     |
| Validation schemas            |  ✓   |             |          |     |
| Cart sanitization/storage     |  ✓   |             |          |  ✓  |
| QR symbol + payload           |  ✓   |             |          |  ✓  |
| i18n dictionaries             |  ✓   |             |          |  ✓  |
| Password/session/CSRF helpers |      |             |    ✓     |  ✓  |
| Permission predicates         |      |             |    ✓     |  ✓  |
| Shop creation/archive         |      |      ✓      |          |  ✓  |
| Product CRUD/images           |      |      ✓      |    ✓     |  ✓  |
| Order creation/idempotency    |      |      ✓      |    ✓     |  ✓  |
| Immutable order snapshots     |      |      ✓      |          |     |
| Outbox retry/dead letter      |      |      ✓      |          |     |
| Telegram linking/webhook      |      |      ✓      |    ✓     |     |
| Tenant isolation              |      |             |    ✓     |  ✓  |
| Address non-disclosure        |      |      ✓      |          |  ✓  |
| Alias redirect                |      |             |          |  ✓  |
| Product flows + QR            |      |             |          |  ✓  |
| Admin shop lifecycle          |      |             |          |  ✓  |
| Locale switching              |      |             |          |  ✓  |

## Writing tests

- Unit helpers must stay free of database/Next imports; add cases in
  `tests/unit/*.test.ts`.
- Integration tests import services directly, create their own fixtures and rely
  on `tests/global-setup.ts` for schema resets. Always scope data to a fresh shop
  and clean up in `afterEach`/`afterAll`.
- Security tests assert both directions: allowed and denied (including
  superadmin ↔ owner boundaries and foreign ids).
- E2E tests use role/label selectors, scope sidebar assertions to `aside nav`
  (the sidebar also contains a logo link), and wait for hydration before
  interacting with the localStorage cart.
- Prefer `expectToast` and the helpers in `tests/e2e/helpers.ts` over sleeps.

## Continuous integration

Example job:

```yaml
services:
  postgres:
    image: postgres:17-alpine
    env:
      POSTGRES_USER: test
      POSTGRES_PASSWORD: test
      POSTGRES_DB: gulmarket_test
    ports: ["5432:5432"]
    options: >-
      --health-cmd "pg_isready -U test"
      --health-interval 5s --health-timeout 5s --health-retries 20

env:
  DATABASE_URL: postgresql://test:test@127.0.0.1:5432/gulmarket_test?schema=public
  TEST_DATABASE_URL: postgresql://test:test@127.0.0.1:5432/gulmarket_test?schema=public
  E2E_DATABASE_URL: postgresql://test:test@127.0.0.1:5432/gulmarket_test?schema=public

steps:
  - run: npm ci
  - run: npm run format:check
  - run: npm run lint
  - run: npm run typecheck
  - run: npm test
  - run: npx playwright install --with-deps chromium
  - run: npm run test:e2e
```

Using one database for unit/integration and E2E is acceptable in CI only if the
steps run sequentially and E2E reseeds it; locally keep them separate.

## Debugging

```bash
npx playwright test tests/e2e/products.spec.ts --debug
npx playwright show-trace test-results/<test>/trace.zip
npx vitest run tests/integration/orders.test.ts --reporter=verbose
```

If a port is already in use, Playwright refuses to reuse it
(`reuseExistingServer: false`). Stop the stray `next start -p 3010` process
first. Test artifacts (`test-results/`, `playwright-report/`) are gitignored.

## Current results

See [`TEST_REPORT.md`](TEST_REPORT.md) for the latest run: all unit,
integration and security tests pass, all 20 Playwright scenarios pass, and
lint/typecheck/format/build are green.
