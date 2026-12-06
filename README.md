# Flaura

Multi-tenant SaaS for flower shops: one platform domain for the superadmin, one
subdomain per shop, a public storefront with a per-shop cart, and a private
owner dashboard with Telegram order notifications.

The interface is available in **Uzbek Latin** and **Uzbek Cyrillic**, styled as a
warm editorial boutique (cream paper, deep wine, dusty rose, antique gold and
sage). The Flaura magenta is reserved for the brand mark and the sign-in
surface, which is built from the supplied logo in `public/brand/`.

## What is included

**Platform administration (SUPERADMIN)**

- Create a shop together with its first owner; the shop gets a validated,
  immutable subdomain slug.
- Shop directory with search, status tabs and counters; every response is free
  of the private shop address.
- Shop detail: owners, order phone, Telegram state, archive/reactivate, remove
  owner, reset owner password.
- Archived shops keep their history; the storefront and owner access are closed
  until reactivation.
- Full audit trail for administrative actions.

**Shop owner dashboard (SHOP_OWNER)**

- Products: bouquet or single-stem type, flower count, integer UZS price, an
  optional 600-character description shown on the storefront, 1–3 re-encoded
  images, search, price range and sorting.
- Orders: incoming orders with customer contact details, immutable line
  snapshots and a printable/detail view.
- Social links: a single Instagram and a single Telegram link, normalized to
  `https://` on an allowlisted host.
- Profile: order phone and Telegram connection (one shared bot, one-time
  linking tokens).
- Heart-shaped red QR code pointing at the canonical shop URL: the symbol is
  rotated 45° with its three finders at the left, right and bottom points, and
  decorative modules fill the lobes outside the quiet zone. Preview and PNG
  download are authenticated; nothing is stored in the database.

**Storefront**

- Sticky header with the shop name and order phone, the Instagram/Telegram
  profiles the owner has actually connected, a language switch and the cart on
  desktop; on phones the cart moves to a fixed bar at the bottom. There is no
  promotional hero or footer.
- Public catalogue with search and price filters in a compact card that stays
  small on phones, 16 products per page, a whole-card link to the product page,
  an image carousel when a product has several photos and a full-width
  add-to-cart button under every price.
- Product detail with a swipeable image carousel (no thumbnails), the price, one
  compact add-to-cart button and the product's optional description; per-shop
  cart in `localStorage` keyed by the immutable shop id.
- Server-side price recomputation, idempotent order submission, no customer
  accounts.
- Canonical shop URL, legacy-slug redirects, archived-shop screen.

**Operations**

- PostgreSQL with Prisma migrations, transactional order creation.
- Outbox worker for Telegram delivery (retry with exponential backoff and
  dead-letter state) and media cleanup.
- Local disk or S3/R2 media storage behind one abstraction.
- Installable dashboard PWA (the storefront is intentionally not a PWA).
- Docker image with `app`, `worker` and `migrator` targets, Compose topology
  with Nginx wildcard-subdomain reverse proxy, backup/restore scripts.

## Stack

| Layer      | Choice                                                       |
| ---------- | ------------------------------------------------------------ |
| Runtime    | Node.js 22 LTS                                               |
| Framework  | Next.js 16 (App Router, React 19, Server Actions, Turbopack) |
| Language   | TypeScript (strict)                                          |
| Styling    | Tailwind CSS 4 + a small design-token layer                  |
| Database   | PostgreSQL 17 + Prisma 7 (`@prisma/adapter-pg`)              |
| Auth       | Phone + password, Argon2id, opaque session tokens (SHA-256)  |
| Validation | Zod                                                          |
| Media      | `sharp` re-encoding, local disk or S3/R2                     |
| QR         | `qrcode` (ECC H) + heart-shaped SVG, PNG via `sharp`         |
| Tests      | Vitest (unit/integration/security) + Playwright (E2E)        |
| Tooling    | ESLint 10, Prettier 3                                        |

## Quick start (local)

Requirements: Node.js 22, PostgreSQL 17 running locally.

```bash
git clone <repository> flaura
cd flaura
npm ci

cp .env.example .env.local
# Edit .env.local:
#   DATABASE_URL=postgresql://USER:PASSWORD@127.0.0.1:5432/gulmarket?schema=public
#   BASE_DOMAIN=localhost:3000
#   PUBLIC_SCHEME=http

npm run db:migrate
SUPERADMIN_BOOTSTRAP_PHONE=+998901234567 \
SUPERADMIN_BOOTSTRAP_PASSWORD='choose-a-strong-password' \
npm run bootstrap

# Optional: two demo shops, products and an order (never run in production)
npm run db:seed

npm run dev
```

Open:

- Platform (admin): <http://localhost:3000/login>
- A shop: `http://<slug>.localhost:3000` — create the shop from the admin panel
  first. `*.localhost` resolves to `127.0.0.1` in Chrome and Firefox; add entries
  to `/etc/hosts` if your browser does not.

Run the outbox/media worker in a second terminal:

```bash
npm run worker
```

Without Telegram credentials the worker only processes media cleanup
(`TELEGRAM_TRANSPORT=disabled`).

### Telegram setup

1. Create one bot with BotFather and set `TELEGRAM_BOT_TOKEN` and
   `TELEGRAM_BOT_USERNAME`.
2. Generate a random webhook secret and set `TELEGRAM_WEBHOOK_SECRET`.
3. Register the webhook:

   ```bash
   curl -X POST "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
     -H "content-type: application/json" \
     -d '{"url":"https://<BASE_DOMAIN>/api/telegram/webhook","secret_token":"'"$TELEGRAM_WEBHOOK_SECRET"'"}'
   ```

4. Each owner connects their own Telegram account from **Profil**; orders are
   delivered to every linked, active owner of the shop.
5. Each line in the Telegram message also links to the read-only order-item page
   (`/dashboard/orders/<orderId>/items/<itemId>`). The worker builds that
   absolute URL from `BASE_DOMAIN`, so run the worker with the same value as the
   web app — including the port in local development
   (`BASE_DOMAIN=localhost:3100 npm run worker`).

## Scripts

| Command                   | Purpose                                                           |
| ------------------------- | ----------------------------------------------------------------- |
| `npm run dev`             | Development server                                                |
| `npm run build`           | Prisma generate + production build                                |
| `npm start`               | Start the production build                                        |
| `npm run worker`          | Outbox and media-cleanup worker                                   |
| `npm run bot`             | Local Telegram long-polling (instead of a webhook)                |
| `npm run lint`            | ESLint                                                            |
| `npm run typecheck`       | `tsc --noEmit`                                                    |
| `npm run format:check`    | Prettier check                                                    |
| `npm test`                | Vitest (unit, integration, security)                              |
| `npm run test:e2e`        | Build, seed the E2E database and run Playwright                   |
| `npm run db:migrate`      | Apply committed migrations (`prisma migrate deploy`)              |
| `npm run db:migrate:dev`  | Create a migration during development                             |
| `npm run db:seed`         | Idempotent demo data (development only)                           |
| `npm run icons`           | Regenerate favicon/PWA icons and the OG image from `public/brand` |
| `npm run bootstrap`       | Create/promote the superadmin from bootstrap env variables        |
| `npm run cleanup:orphans` | Process media cleanup; `-- --scan` removes orphaned objects       |
| `npm run e2e:setup`       | Rebuild the deterministic E2E fixtures                            |
| `./scripts/backup.sh`     | Database + uploads backup (host or Docker mode)                   |
| `./scripts/restore.sh`    | Restore a backup (destructive, requires confirmation)             |

## Docker

```bash
cp .env.example .env
# Set POSTGRES_PASSWORD, BASE_DOMAIN, PUBLIC_SCHEME=https, Telegram keys, ...
docker compose build
docker compose up -d
```

`migrate` runs once before `app` and `worker` start; `nginx` serves the platform
domain and every shop subdomain to the same Next.js process. See
[`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for DNS, TLS and the production
checklist.

## Project structure

```
src/
  app/                 routes, server actions, route handlers
    (store)/           public storefront (platform redirects to /shops)
    dashboard/         owner dashboard (tenant hosts only)
    shops/             superadmin shop administration
    api/               locale, media, public cart/orders, Telegram webhook
  components/          UI primitives, storefront, dashboard, admin
  i18n/                typed dictionaries, locale resolution, formatting
  lib/                 config, auth, tenant, services, storage, QR, worker
  generated/prisma/    generated client (gitignored)
prisma/                schema, migrations, seed
tests/                 unit, integration, security, Playwright E2E
scripts/               bootstrap, fixtures, cleanup, backup/restore
public/brand/          Flaura lockup, monogram and light-on-dark variant
public/icons/          generated favicon/PWA icons
deploy/nginx/          wildcard-subdomain reverse-proxy templates
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Database](docs/DATABASE.md)
- [Security](docs/SECURITY.md)
- [Testing](docs/TESTING.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Assumptions and scope decisions](docs/ASSUMPTIONS.md)
- [Test report](docs/TEST_REPORT.md)

## Security highlights

- Tenant is resolved from the validated `Host` header only; a client-supplied
  `shop_id` is never trusted and cross-shop ids are rejected.
- Owner access requires an active membership row and an active shop.
- Server Actions verify a per-session CSRF token; login and public JSON APIs
  verify the request origin.
- Session tokens are stored as SHA-256 hashes; passwords use Argon2id
  (m = 19456 KiB, t = 2, p = 1).
- Uploads are size/type checked and re-encoded; EXIF metadata is discarded.
- The private shop address never appears in owner or public payloads.
- CSP, HSTS in production, `nosniff`, `DENY` framing and a strict permissions
  policy are sent by the app.

Report a vulnerability privately to the maintainers instead of opening a public
issue. See [`docs/SECURITY.md`](docs/SECURITY.md) for the full model.
