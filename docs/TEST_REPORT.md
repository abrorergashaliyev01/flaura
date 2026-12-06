# Test report

**Date:** 2026-11-27
**Build:** local working tree (the project was not initialized as a git
repository, so no commit hash is available)
**Environment:** Ubuntu 24.04, Node.js 22.21.1, PostgreSQL 17.11 (Docker,
`127.0.0.1:5544`), Chromium 1255 (Playwright), Next.js 16.4.6, React 19.3.1,
Prisma 7.10.1.

## Summary

| Check                     | Command                | Result                                  |
| ------------------------- | ---------------------- | --------------------------------------- |
| Formatting                | `npm run format:check` | Pass — all files formatted              |
| Lint                      | `npm run lint`         | Pass — 0 errors, 0 warnings             |
| Types                     | `npm run typecheck`    | Pass — no `tsc` errors                  |
| Unit/integration/security | `npm test`             | Pass — 19 files, **134/134 tests**      |
| Production build          | `npm run build`        | Pass — standalone output generated      |
| Browser E2E               | `npm run test:e2e`     | Pass — **24/24 tests** (43.0 s)         |
| Runtime dependency audit  | `npm audit --omit=dev` | **0 vulnerabilities**                   |
| Full dependency audit     | `npm audit`            | 7 moderate, dev-only (ESLint toolchain) |

## Vitest

```
Test Files  19 passed (19)
Tests       134 passed (134)
Duration    12.20s
```

Suites:

- **Unit** — host parsing/classification, phone normalization, slug rules,
  money/price formatting, social URL allowlist, validation schemas, cart
  storage/sanitization, QR payload/symbol, i18n dictionaries, Telegram message
  escaping, security helpers.
- **Integration** — shop creation/update/archive/reactivate, owner management,
  product CRUD and image ordering, order creation/idempotency/snapshots, outbox
  retries and dead-letter transitions, Telegram link token consumption and bot
  login/lockout, account login lockout, social link persistence.
- **Security** — permission predicates, session/CSRF verification, password
  hashing parameters, tenant boundaries, URL and upload hardening, private
  address exclusion.

Integration tests run sequentially against a dedicated database
(`TEST_DATABASE_URL`) because they share schema state.

## Playwright

```
Running 24 tests using 1 worker
24 passed (43.0s)
```

| #   | Scenario                                                               | Spec               |
| --- | ---------------------------------------------------------------------- | ------------------ |
| 1   | Superadmin signs in and sees only shop administration                  | `auth.spec.ts`     |
| 2   | Shop owner signs in on the tenant host and sees exactly four nav items | `auth.spec.ts`     |
| 3   | Wrong password does not disclose which field is wrong                  | `auth.spec.ts`     |
| 4   | Owners cannot sign in on the platform host                             | `auth.spec.ts`     |
| 5   | Superadmins cannot sign in on a shop host                              | `auth.spec.ts`     |
| 6   | Unauthenticated visitors are redirected to the matching login          | `auth.spec.ts`     |
| 7   | Login returns to the requested page (Telegram link)                    | `auth.spec.ts`     |
| 8   | One shop owner cannot reach another shop's dashboard                   | `auth.spec.ts`     |
| 9   | Tenant dashboard is not served from the platform domain                | `auth.spec.ts`     |
| 10  | Platform login switches to Cyrillic and back                           | `locale.spec.ts`   |
| 11  | Owner dashboard navigation is localized                                | `locale.spec.ts`   |
| 12  | Storefront and prices are localized                                    | `locale.spec.ts`   |
| 13  | Admin interface rejects a third language                               | `locale.spec.ts`   |
| 14  | Per-shop carts + order delivery to the owner dashboard                 | `orders.spec.ts`   |
| 15  | Product create/edit/QR preview+download/delete                         | `products.spec.ts` |
| 16  | Client-side rejection of a product without an image                    | `products.spec.ts` |
| 17  | Two mobile columns, no sort, card opens the owner product page         | `products.spec.ts` |
| 18  | Legacy alias redirect preserves path and query                         | `security.spec.ts` |
| 19  | Foreign product ids never resolve                                      | `security.spec.ts` |
| 20  | Platform/shop routes are host-isolated                                 | `security.spec.ts` |
| 21  | Shop address never appears in public responses                         | `security.spec.ts` |
| 22  | Admin creates, searches, archives and reactivates a shop               | `shops.spec.ts`    |
| 23  | Social forms show fixed prefixes and store only the username           | `social.spec.ts`   |

E2E runs against a production build (`next start -p 3010`) with
`BASE_DOMAIN=localhost:3010`, a dedicated E2E database, a separate uploads
directory and the fake Telegram transport.

## Defects found and fixed during verification

| Symptom                                                                   | Root cause                                                                                               | Fix                                                                                                                                                                                                              |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| After login or a product mutation the URL changed but a 404 page rendered | Server Action `redirect()` resolved against a stale/prefetched router tree in Next 16                    | Actions now return `successState(message, redirectTo)`; clients navigate with `window.location.assign` (`useActionRedirect`), including login, products, social links, order phone and destructive confirmations |
| Orders page returned 500 when orders existed                              | A server component passed an `onClick` handler to a Client Component boundary                            | Removed the handler; the phone number is rendered as plain text                                                                                                                                                  |
| Login navigation race                                                     | Session cookie not present on a client-side destination render                                           | Full document navigation after login                                                                                                                                                                             |
| QR preview returned 401 in E2E                                            | `page.request` used the platform base URL, while the session cookie is host-scoped                       | Request now targets the shop origin                                                                                                                                                                              |
| Ambiguous dialog close label                                              | Modal close icon reused the "Cancel" label                                                               | Added a dedicated `closeLabel` (`common.close`)                                                                                                                                                                  |
| Storefront filter button label differed from dashboard                    | Two translation keys for the same action                                                                 | Unified on `common.apply`                                                                                                                                                                                        |
| Mobile navigation drawer was clipped to the 64 px header                  | `position: fixed` resolved against the sticky header, whose `backdrop-filter` creates a containing block | The overlay is rendered with `createPortal(..., document.body)` (`src/components/ui/mobile-menu.tsx`)                                                                                                            |
| Admin sidebar repeated the single "Do'konlar" nav item as a second card   | The owner shop card had no meaningful admin counterpart                                                  | Replaced with a platform-domain card (`admin.sidebar.domain`, `admin.sidebar.domainHint`)                                                                                                                        |
| Admin shop search placeholder was truncated by the inline button          | Placeholder longer than the available width at `max-w-sm`                                                | Shortened the placeholder and widened the field to `max-w-md`                                                                                                                                                    |
| Counts read "1 Miqdori" / "1 Mahsulotlar"                                 | Quantity label reused as a noun with a number                                                            | Added `store.itemCount` ("ta") for the cart badge and `orders.itemCount` ("mahsulot") for order line counts                                                                                                      |

## Visual review

Desktop (1440×900) and mobile (390×844) screens were opened against the
production build in Chromium: platform and shop login, owner products, product
form, orders, social links, profile, the QR dialog, storefront, product detail,
cart, admin shop list/detail/new, and both mobile navigation drawers. Spacing,
typography and the cream/wine/rose/gold/sage palette were checked at both
widths. The drawer clipping, duplicated admin sidebar card, truncated search
placeholder and count wording noted above were found during this pass.

### Flaura brand refresh

The supplied logo (`flaura-high-resolution-logo.svg`) is now the source of the
brand assets in `public/brand`:

- the transparent, trimmed lockup on the sign-in aside (light-on-dark variant)
  and on the error/404 screens;
- the wordmark “F” on a magenta tile as the compact mark in both sidebars and
  the mobile header;
- the same “F” on a magenta rounded tile for the favicon, PWA icons and the
  Open Graph fallback (`npm run icons` regenerates them).

The sign-in aside gradient moved from wine to the deep plum that matches the
logo, while the rest of the editorial palette (cream, wine actions, gold, sage)
is unchanged. The refresh was re-checked at both widths; a width conflict
between the logo's default `w-full` and the caller's width made the desktop
aside overflow, so the component now requires an explicit width instead.

### Storefront revision

The customer-facing shop was simplified after review:

- the promotional hero and the footer were removed, so the catalogue starts
  directly under the header;
- the header now carries only the shop name, order phone, the Instagram and
  Telegram links the owner has connected, the language switch and, from `sm`
  up, the cart; on phones the cart is a fixed bottom bar (hidden on the cart
  page itself);
- the catalogue heading was replaced by a count line (`N ta gul`, or
  `N ta gul topildi · jami M ta` while filtering) and each page holds 16
  products;
- cards no longer show a bouquet/single-stem badge or the flower icon; the
  bouquet composition is plain text and a full-width “Savatga qo'shish” button
  sits under the price;
- cards with 2–3 photos get arrows, dots and swipe support inside the image
  area, and the whole card links to the product page through an overlay that
  stays out of the way of the carousel controls and the add button.

Checked at 1440×900, 390×844 and 360×800 with the seeded catalogue. A temporary
20-product fixture verified the 16-per-page split, both counts and the filtered
count (`20 ta gul topildi · jami 23 ta`), then was removed. Sticky positioning
was confirmed after scrolling, the connected-only social icons were checked on
both demo shops (Instagram + Telegram vs Telegram only), and both locales were
re-checked.

The test run also exposed that `tests/global-setup.ts` deleted the directory in
`LOCAL_STORAGE_DIR` (the development uploads) before running Vitest; it now
removes the dedicated `var/test-uploads` directory instead.

### Product page revision

The product detail page was cut down to the essentials:

- the gallery became a carousel (arrows, dots, swipe) and the thumbnail row was
  removed;
- the per-unit note next to the price, the bouquet/single-stem quantity picker
  and its hint were removed, together with the stock/online-payment notes and
  the “Bizni kuzatib boring” row;
- the secondary “Savat” link became a primary “Buyurtma berish” button that adds
  the product to the cart and opens it, so a customer can order without first
  visiting the catalogue again;
- the related-products block (“Tanlangan buketlar / Gullar / Barcha gullar”) was
  removed;
- the shop phone is now a plain line with an icon instead of a white card;
- sold-by-piece products show `1 ta dona` on their catalogue card, matching the
  `15 ta guldan iborat` line bouquets already had.

Checked at 1440×900 and 390×844 in both locales: carousel arrows and swipe,
the order button landing on `/cart` with the product in it, and the page’s only
remaining blocks. A mobile layout bug found during the check — `flex-1` inside a
column flex container collapsed both buttons to 22 px — was fixed with
`w-full sm:flex-1`.

### Product description

Products gained an optional `description` column (`VARCHAR(600)`,
`prisma/migrations/20261116021244_product_description`):

- the owner form has an “Izoh” textarea with a hint and a 600-character limit;
  the value is trimmed and an empty string is stored as `NULL`;
- the storefront shows it on the product page directly under the add-to-cart
  button;
- the seed fills short demo descriptions once and never overwrites an owner’s
  edit;
- `updateProduct`/`createProduct` cover it, and an integration test checks that
  a description is stored, replaced and cleared.

The two purchase buttons are now stacked at every width, with “Buyurtma berish”
under “Savatga qo'shish”, and the arrow icon is gone.

### Product page cleanup

After another review the product page keeps only the catalogue essentials:

- the “Buyurtma berish” shortcut is gone — the one add-to-cart button is a
  compact wine pill (fixed minimum width, not full width) matching the other
  primary buttons;
- the divider between the price and the actions and the whole “Do'konga
  qo'ng'iroq qilish / phone” block were removed; the description now sits
  directly under the button.

### Catalogue filter cleanup

The catalogue filter card no longer carries a sort control — it was removed
together with the `sort` query parameter, its message keys and the dead
`store.sort`/`store.filter` translations. What remains is search plus a price
range:

- on phones the card is a two-column grid with smaller labels, 40 px inputs and
  12 px padding, so search spans the width, min/max sit side by side and the
  apply/clear buttons share one row — roughly half the previous height;
- from `lg` up it is a single row: search, min, max, then the buttons;
- the E2E product test now filters by price range instead of selecting a sort
  order.

### Cart note cleanup

The “Buyurtma yuborilgach savat tozalanadi.” line was removed from both places it
appeared: under the cart page title and under the “Buyurtma berish” button. The
`store.cartClearNote` message key was deleted from both locales.

### Login lockout

Three consecutive wrong credentials now lock the account for one hour, on the
website and in the Telegram bot:

- `users.failed_login_attempts` and `users.locked_until` were added
  (`prisma/migrations/20261125152311_login_lockout`); the counter is shared, so a
  bot attack cannot bypass the website limit and vice versa;
- the third wrong attempt returns the localized “Hisob 1 soatga bloklandi”
  message and a correct password is rejected until the lock expires;
- a successful login clears the counter; unknown phone numbers use the
  in-memory per-phone/IP limiter with the same three-strike window;
- defaults changed from 5 attempts / 15 minutes to 3 attempts / 60 minutes
  (`LOGIN_RATE_LIMIT_MAX`, `LOGIN_RATE_LIMIT_WINDOW_MINUTES`);
- integration coverage: lock on the third failure, clear on success, expired
  lock starting a fresh window, plus bot login and bot lockout.

### Telegram bot login and delivery

The shared bot (`@flaura_bot`) is now wired to the site:

- `npm run bot` long-polls Telegram for local development and removes any
  webhook first; production keeps using the secret-protected
  `/api/telegram/webhook`;
- the owner sends `/start`, then phone and password. The password is verified
  with Argon2id, deleted from the chat on a best-effort basis and never stored;
- successful login upserts `telegram_connections`, so only that owner’s shops
  receive their orders; the dashboard deep link still works as a one-step
  alternative;
- the bot replies in Uzbek Latin with remaining attempts and a one-hour lock
  message after three failures;
- the worker (`npm run worker`) sends pending outbox rows through the same bot.

Checked locally: `getMe` returns `flaura_bot`, the poller stays connected with
no webhook, the worker starts, and the webhook/poller share one handler covered
by integration tests.

### Owner catalogue and product page

- The price-sort select was removed from the owner products page; only search
  and the price range remain.
- On phones the catalogue is a two-column grid (`grid-cols-2`), not one card
  per row.
- Cards with two or three photos are carousels in place: dots and swipe on
  phones, arrows on larger screens. The whole card is a link to the new
  `/dashboard/products/[id]` page.
- The owner product page mirrors the storefront detail page (carousel, unit
  badge, flower count, name, price, optional description) and replaces
  add-to-cart with **Tahrirlash** and **O'chirish** actions.
- The mobile hamburger was removed from the dashboard header; the fixed bottom
  navigation is the only mobile menu.

### Per-shop order numbers

- `orders.order_number` changed from a random `VARCHAR` (`ORD-...`) to an
  integer, unique per shop (`prisma/migrations/20261125155100_order_number_per_shop`).
  Existing rows were renumbered per shop in creation order.
- Each shop starts at `1`; numbering runs inside a transaction guarded by a
  PostgreSQL advisory lock (`pg_advisory_xact_lock`), with the unique
  `(shop_id, order_number)` index as a final guard.
- Numbers render as `#1` in the dashboard, order detail, cart success screen,
  superadmin history and Telegram messages.
- New integration tests cover per-shop restart at `1` and five concurrent
  orders receiving unique consecutive numbers.

### Social link prefixes

- The Instagram and Telegram forms show a fixed, non-editable
  `https://instagram.com/` / `https://t.me/` prefix; only the username is
  editable. Saved values are still normalized server-side to the canonical
  HTTPS URL. Letters, digits, `.`, `_` and `-` are accepted (`gul-buketi`);
  Telegram also accepts `+` phone links.

### Ordered flower links

- The order detail page links every line ("Gulni ko'rish") to
  `/dashboard/orders/[orderId]/items/[itemId]`.
- The new page is read-only: gallery (swipe/arrows), unit and flower-count
  badges, the ordered snapshot name and price, quantity, line total and the
  order context. It intentionally has **no edit or delete actions**, because it
  is opened only to inspect what the customer ordered.
- The same absolute link (`https://<shop>.<base>/dashboard/orders/.../items/...`)
  is appended to each item in the Telegram order message. Shop owners must be
  signed in on that shop host to open it.
- If the product was deleted after ordering, the page still renders the
  snapshots and explains that the live product is gone.
- The E2E order lifecycle now follows the link and asserts that edit/delete are
  absent; unit tests cover the Telegram link markup and URL escaping, and an
  integration test proves the item lookup is scoped to its shop.
- Because the page is owner-only, an unauthenticated visit now redirects to
  `/login?next=<path>` and returns there after a successful sign-in. Only
  same-origin paths inside the user's own area (`/dashboard/*` for owners,
  `/shops/*` for superadmins) are accepted; anything else falls back to the
  default landing page.

### Heart QR and price labels

- The owner catalogue filters now read **Narxdan** / **Narxgacha**
  (`Нархдан` / `Нархгача` in Cyrillic), replacing the old “Minimal/Maksimal”
  wording.
- The shop QR resembles the reference artwork: the symbol is rotated 45°, its
  three finder patterns land at the left, right and bottom points of a heart,
  and hard-edged decorative squares fill the lobes outside a light quiet zone.
  Decorations share the symbol's rotated grid; an upright grid decodes in jsQR
  but breaks ZXing. The actual symbol is never clipped.
- `tests/unit/qr.test.ts` verifies the heart clip, jsQR and ZXing decoding at
  multiple raster sizes, and a long shop origin that produces a larger symbol.

## Build notes

- `next build` completes and emits `.next/standalone/server.js`.
- Turbopack reports non-fatal warnings about dynamic filesystem access in
  `src/lib/storage.ts` (the local storage driver walks a configured directory).
  This is intentional for an operator-controlled path; the warning is documented
  for transparency.
- `next start` prints a warning because `output: standalone` is configured; the
  container runs `node .next/standalone/server.js` as intended. E2E still uses
  `next start` for convenience.

## Known gaps / residual risk

- The account lockout is database-backed, but per-IP and per-Telegram-chat
  buckets are in-memory and therefore single-replica (documented in
  `SECURITY.md` and `DEPLOYMENT.md`).
- The full dependency audit reports 7 moderate advisories in the development-only
  ESLint/TypeScript-ESTree toolchain. No runtime dependency is affected; the
  packages are not shipped in the standalone image.
- No automated accessibility audit (axe/Lighthouse) is part of the pipeline;
  semantics, focus management and labels were verified manually and via E2E
  role queries.
- Visual regression testing is not automated. The responsive layout was checked
  manually at mobile and desktop widths.
- Telegram delivery is exercised with a fake transport in tests. The real bot
  token was verified with `getMe` and the poller connected, but a live order
  message needs an owner to link their Telegram chat first.
