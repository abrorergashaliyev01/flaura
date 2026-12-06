# Architecture

## 1. Context

One deployment serves two kinds of hosts:

```
                 ┌──────────────────────────────┐
  <base domain>  │  platform (superadmin)       │  /login, /shops, /shops/*
                 └──────────────────────────────┘
                 ┌──────────────────────────────┐
  <slug>.<base>  │  shop tenant                 │  /, /product/:id, /cart
                 │                              │  /dashboard/*, /login
                 └──────────────────────────────┘
```

A single Next.js process, one PostgreSQL database and one outbox worker. Rows
carry `shop_id` and every owner query is scoped by the resolved tenant. There is
no shared cookie domain by default: the superadmin session lives on the platform
host, an owner session on the shop host.

## 2. Request pipeline

```
Browser
  │  Host: gul-buketi.example.com
  ▼
Nginx (TLS, wildcard subdomains)
  │  Host preserved, X-Forwarded-For/Proto added
  ▼
src/proxy.ts                       ← sets x-gul-path for alias redirects only
  ▼
Root layout (src/app/layout.tsx)   ← html lang/dir, fonts, global CSS
  ▼
Route group layout
  ├─ (store)/layout.tsx            ← public storefront, social links, archived screen
  ├─ dashboard/layout.tsx          ← requireShopOwner(), dashboard shell + PWA
  ├─ shops/layout.tsx              ← requireSuperadmin(), admin shell
  └─ login/page.tsx                ← platform or shop login surface
  ▼
Page / Server Action / Route Handler
  ▼
Service (src/lib/services/*)  →  Prisma  →  PostgreSQL
```

Pure helpers (host parsing, permissions, money, social URLs) are kept separate
from I/O so they can be unit-tested without a database.

### Tenant resolution

`src/lib/tenant/host.ts` classifies the `Host` header against `BASE_DOMAIN`:

| Host                             | Result                       |
| -------------------------------- | ---------------------------- |
| `example.com`                    | `platform`                   |
| `rose.example.com`               | `shop` with subdomain `rose` |
| `a.b.example.com`                | `invalid` (nested subdomain) |
| `evil.example` / malformed input | `invalid`                    |

`src/lib/tenant/context.ts` then loads the shop by slug or an alias, and returns
one of `platform`, `shop`, `archived` or `unknown`. Redirects for legacy slugs
are performed in the store layout using the `x-gul-path` header written by the
proxy, so the redirect can never leave the site.

**Client input never selects the tenant.** `shop_id` in a form or JSON body is
ignored for authorization; ids are always checked against the resolved shop.

### Authorization

- `requireSuperadmin()` — platform pages/actions.
- `requireShopOwner()` — dashboard pages/actions. It checks, in order: valid
  session, active user, active shop, active `SHOP_OWNER` membership for that
  exact shop.
- `getShopOwnerOrNull()` — read-only endpoints (QR preview/download) that return
  401 instead of redirecting.
- Pure predicates live in `src/lib/auth/permissions.ts` and are unit-tested.

`SUPERADMIN` cannot be a shop owner (see `docs/ASSUMPTIONS.md`); owners cannot
reach the platform admin.

## 3. Rendering and mutation model

- Pages are server components (dynamic where session/tenant data is used).
- Client components are limited to interactive islands: forms, cart, gallery,
  dialogs, language switcher, PWA registration.
- Mutations are Server Actions. Each authenticated action calls
  `assertCsrf(formData, session)` before touching data.
- Validation uses Zod schemas in `src/lib/validation.ts`; actions map failures
  to translated field errors (`ActionState`).
- **Redirects after mutations**: an action returns
  `successState(message, redirectTo)` and the client performs
  `window.location.assign(redirectTo)` (`useActionRedirect`). A plain
  `redirect()` from a Server Action can resolve against a stale router tree in
  Next 16 and render the not-found page; a fresh document load is deterministic
  and also guarantees the new session cookie is present after login. This
  pattern is used by login, product create/update/delete, social links and the
  order phone. Admin shop mutations still use server redirects.

### Public JSON APIs

| Route                        | Purpose                                            |
| ---------------------------- | -------------------------------------------------- |
| `POST /api/public/cart`      | Resolve cart ids to current prices/availability    |
| `POST /api/public/orders`    | Create an order (server-side pricing, idempotency) |
| `POST /api/locale`           | Persist the locale cookie                          |
| `GET /api/media/[...]`       | Serve stored images with caching                   |
| `POST /api/telegram/webhook` | Telegram updates (secret header check)             |
| `GET /api/health`            | Liveness/readiness probe (DB `SELECT 1`)           |

Public APIs enforce JSON content type, same-origin checks, per-IP rate limits,
and never return another shop's data. Cart resolution only accepts product ids
belonging to the resolved shop.

## 4. Domain services

```
src/lib/services/
  auth?            (session/guards in src/lib/auth)
  shops.ts         create/update/archive/reactivate, owners, order phone
  products.ts      catalogue queries, create/update/delete, images
  orders.ts        transactional creation, immutable snapshots, listing
  social.ts        allowlisted link normalization and persistence
  history.ts       admin audit/history projections
```

All multi-row writes use `prisma.$transaction`; order creation also inserts the
outbox rows in the same transaction, so a notification cannot be lost if the
process crashes after the commit.

## 5. Media pipeline

```
upload → size/type sniff (magic bytes + MIME) → sharp re-encode
       → WebP (max dimension, quality) → storage.put(random key)
       → product_images row (sort order, mime, bytes)
```

- 1–3 images per product, max 5 MiB each by default.
- Storage keys are random and include the shop id; the public URL is
  `/api/media/<key>` (never a filesystem path).
- Replaced/deleted files are queued in `media_cleanup_queue` inside the same
  transaction and removed by the worker (or `cleanup:orphans`).
- Drivers: `local` (POSIX filesystem) and `s3` (S3-compatible, e.g. Cloudflare
  R2). The storage interface is in `src/lib/storage.ts`.

## 6. QR codes

`src/lib/qr.ts` builds a complete QR symbol (error correction H) and rotates
it 45° so the three finder patterns sit at the left, right and bottom points of
a heart. The symbol itself is never clipped. A light quiet zone separates it
from deterministic decorative modules that fill the rest of the heart
silhouette. Decorations must share the symbol's rotation and cell alignment:
an upright decoration grid breaks finder detection in ZXing even when jsQR
still decodes the image. The artwork uses hard-edged red squares and diamond
finder rings, matching the reference. The payload is always the canonical
`https://<slug>.<base>` URL.

- Preview: `/dashboard/products/qr/preview.svg` (authenticated).
- Download: `/dashboard/products/qr/download.png` (authenticated, 2000 px).
- No QR table, no per-shop secret, no persisted artifact.

## 7. Orders and notifications

1. The storefront reads the cart from `localStorage` under
   `gul.cart.<shopId>` (immutable shop id).
2. `POST /api/public/orders` validates the payload, recomputes every line price
   from the database, and creates `orders` + `order_items` snapshots.
3. The unique `(shop_id, idempotency_key)` constraint makes retries safe.
   Order numbers are per-shop counters starting at 1; a transaction-scoped
   advisory lock serializes `MAX(order_number) + 1`, and the unique
   `(shop_id, order_number)` index catches any residual race.
4. In the same transaction, one `notification_outbox` row is created per linked,
   active owner of the shop.
5. The worker claims rows with `FOR UPDATE SKIP LOCKED`, sends via the shared
   Telegram bot, and records attempts. Failures back off exponentially (30 s
   doubling, capped at 1 h); after `OUTBOX_MAX_ATTEMPTS` the row becomes
   `DEAD` (dead letter) for inspection.

Owners link a Telegram chat either with a one-time deep link from **Profil** or
by sending `/start`, their phone and their password to the bot. Both paths use
the same `telegram_connections` row, so each shop's orders reach only the owners
of that shop. Production receives updates through the secret-protected webhook;
local development uses `npm run bot` long polling. Both paths call the same
update handler.

Order items keep `product_name_snapshot`, `sell_unit_snapshot`,
`flower_count_snapshot`, `unit_price_uzs` and `line_total_uzs`, so later product
edits or deletion never rewrite history. Orders are immutable; there is no
status workflow (out of scope).

Every order line links to a read-only owner page at
`/dashboard/orders/[orderId]/items/[itemId]`. It is shop-scoped, requires the
owner session, shows the current gallery plus the purchased snapshot, and has no
edit/delete actions. The worker appends the same absolute URL to each item in the
Telegram message (`shopOrigin(slug)` + route), so a notification is enough to
inspect exactly which flower was ordered. When the product was deleted the page
falls back to the stored snapshots.

## 8. Sessions and CSRF

- Login issues a 32-byte random opaque token; only its SHA-256 hash is stored in
  `sessions.tokenHash`.
- Cookie: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in production,
  host-only unless `SESSION_COOKIE_DOMAIN` is set.
- Absolute TTL (`SESSION_TTL_HOURS`) and idle timeout (`SESSION_IDLE_MINUTES`).
- Each session row carries a CSRF token; forms submit it and actions compare it
  in constant time.
- Passwords: Argon2id, m = 19456 KiB, t = 2, p = 1. Phone numbers are
  normalized to E.164 before lookup; unknown phone and wrong password return the
  same generic error.
- Three consecutive wrong credentials set `failed_login_attempts` and
  `locked_until` (one hour) on the user row. The same lock is checked by the
  website and the Telegram bot and is cleared by a successful login.

## 9. Internationalization

- Locales: `uz-Latn` (default) and `uz-Cyrl`; dictionaries are typed, so a
  missing key is a compile error.
- Selected locale is stored in the `locale` cookie and resolved on the server
  per request; client components receive the locale and use
  `translatorFor(locale)`.
- Dates use `Asia/Tashkent`; money is integer UZS with locale-aware suffix
  (`so'm` / `сўм`) and thin grouping spaces.
- Untrusted `?ok=`/`?error=` values are checked with `hasMessage()` before
  translation.

## 10. PWA

Only `/dashboard/*` registers a service worker (`/dashboard/sw.js`, scope
`/dashboard/`). It precaches the offline shell and icons, never authenticated
pages, and bypasses APIs and QR downloads. The manifest is served from
`/dashboard/manifest.webmanifest`. The public storefront is not installable.

## 11. Design system

Tokens live in `src/app/globals.css`:

| Token family | Role                                           |
| ------------ | ---------------------------------------------- |
| `cream-*`    | page and paper surfaces                        |
| `wine-*`     | primary actions, darkest text accents          |
| `orchid-*`   | Flaura brand magenta: logo tile, sign-in aside |
| `rose-*`     | soft highlights, illustrations                 |
| `sand-*`     | warm borders and secondary surfaces            |
| `gold-*`     | premium accents, QR card, dividers             |
| `sage-*`     | success and calm status tones                  |
| `ink-*`      | text hierarchy                                 |

- Brand assets live in `public/brand`: the trimmed lockup, a light-on-dark
  variant for the sign-in aside, and the wordmark "F" used as the compact
  monogram. `npm run icons` regenerates the favicon/PWA set and the OG image
  from those files.
- Typography: editorial serif display for headings, clean sans for UI, tabular
  numbers for prices.
- Layout: deep-plum login aside, light admin sidebar, cream owner sidebar with a
  wine shop card; mobile bottom navigation plus a drawer; cards use soft shadows
  and generous spacing.
- Storefront chrome: a sticky, blurred header holds the shop name, phone, the
  connected social profiles, the language switch and (from `sm`) the cart; on
  phones the cart becomes a fixed bottom bar. The catalogue drops the hero and
  footer, paginates 16 products, and its cards are a single link with an image
  carousel and a full-width add-to-cart button under the price. A sold-by-piece
  product shows “N ta dona” where bouquets show “N ta guldan iborat”. The
  product page is just the carousel, the name, the price, one compact wine
  add-to-cart button and the product's optional description.
- Accessibility: skip link, focus-visible rings, labelled form fields, dialog
  focus handling, `aria-current` navigation, reduced-motion support.
- Overlays that use `position: fixed` are rendered in a portal
  (`src/components/ui/mobile-menu.tsx`). The sticky header uses
  `backdrop-filter`, which creates a containing block; a fixed child would
  otherwise be clipped to the header box.

## 12. Error handling and logging

- `AppError` carries a translation key; actions and APIs map it to safe messages
  and never leak stack traces.
- Authenticated API/action failures are logged with a request id and error
  summary via `src/lib/logger.ts`; raw session/Telegram tokens are never logged.
- `app/error.tsx` provides a localized recovery screen; `app/not-found.tsx` a
  branded 404.
- Telegram transport failures are recorded as error codes on the outbox row.
