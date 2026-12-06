# Database

PostgreSQL 17, accessed through Prisma 7 (`prisma/schema.prisma`) with the
`@prisma/adapter-pg` driver adapter. All identifiers are UUIDs (`gen_random_uuid()`
via Prisma `@default(uuid())`); timestamps are `timestamptz(3)` and money is
`BIGINT` in integer UZS.

## Entity overview

```
users ──< shop_members >── shops ──< products ──< product_images
  │                         │  └───< social_links
  │                         │  └───< orders ──< order_items
  │                         │             └───< notification_outbox
  │                         └───< shop_slug_aliases
  ├──< sessions
  ├──< telegram_connections
  ├──< telegram_link_tokens
  └──< audit_logs  (append-only)

media_cleanup_queue   (storage keys awaiting deletion)
```

## Tables

| Table                  | Purpose                                                       |
| ---------------------- | ------------------------------------------------------------- |
| `users`                | All accounts (superadmin and shop owners), E.164 phone unique |
| `shops`                | Tenant root: name, slug, private address, order phone, status |
| `shop_slug_aliases`    | Old slugs that permanently redirect to the canonical slug     |
| `shop_members`         | Many-to-many owner memberships (`SHOP_OWNER`), soft-removable |
| `sessions`             | Opaque session token hash, CSRF token, absolute + idle expiry |
| `products`             | `BUKET`/`DONA`, flower count, integer UZS price, shop-scoped  |
| `product_images`       | 1–3 images per product, unique `(product, sort_order)`        |
| `social_links`         | At most one Instagram and one Telegram URL per shop           |
| `telegram_connections` | One Telegram user/chat per app user                           |
| `telegram_link_tokens` | Single-use, hashed linking tokens (10-minute TTL)             |
| `orders`               | Customer contact, total, unique `(shop, idempotency_key)`     |
| `order_items`          | Immutable product snapshots (name, unit, count, prices)       |
| `notification_outbox`  | One row per order × notified owner; retry/dead-letter state   |
| `audit_logs`           | Append-only administrative and security events                |
| `media_cleanup_queue`  | Files deleted inside a transaction, removed asynchronously    |

Enums: `system_role`, `preferred_locale`, `shop_status`, `member_role`,
`sell_unit`, `social_platform`, `outbox_status`, `cleanup_status`.

## Integrity rules

Prisma cannot express check constraints, so migration
`20261114123924_constraints` adds:

- Positive prices, flower counts, quantities and line totals
  (`line_total_uzs = unit_price_uzs * quantity`).
- `DONA` products always have `flower_count = 1`.
- E.164 phone format for users, shops and orders.
- Slug format `^[a-z0-9]+(-[a-z0-9]+)*$`, length 2–63.
- `shops.archived_at` is set exactly when `status = 'ARCHIVED'`.
- Social URLs must start with `https://`.
- Product images sort order 0–2.
- `audit_logs` is append-only: a trigger rejects `UPDATE` and `DELETE`.

Migration `20261114125005_order_item_sort` adds the stable `sort_order` used to
render order lines in insertion order.

## Key uniqueness / indexes

- `users.phone_e164`, `shops.slug`, `shop_slug_aliases.slug` — global identity.
- `shop_members (shop_id, user_id)` — one membership row per owner per shop.
- `products (shop_id, created_at)`, `(shop_id, name)`, `(shop_id, price_uzs)` —
  catalogue filtering and sorting.
- `product_images (product_id, sort_order)` and unique `storage_key`.
- `social_links (shop_id, platform)` — one link per platform.
- `sessions.token_hash`, `sessions.expires_at` — lookup and cleanup.
- `orders (shop_id, idempotency_key)` and `orders (shop_id, created_at, id)` —
  retry safety and keyset pagination.
- `notification_outbox (status, next_attempt_at)` — worker polling.
- `audit_logs (shop_id, created_at)`, `(actor_user_id, created_at)`,
  `(action, created_at)`.

## Data invariants enforced by the application

- Every shop-scoped query includes the resolved `shop_id`; product ids from
  another shop are treated as not found.
- `orders` + `order_items` + `notification_outbox` are written in one
  transaction.
- Order lines copy product data; `product_id` is `SET NULL` on product deletion,
  so history survives catalogue changes.
- Shops are archived, never deleted; orders reference shops with `RESTRICT`.
- A user can be a member of several shops but cannot be a `SUPERADMIN` and an
  owner at the same time (checked in the admin service).
- The shop `address` column is internal. Repositories select it only for the
  superadmin detail page and never expose it in owner/public DTOs.

## Migrations

```bash
npm run db:migrate          # apply committed migrations (deploy)
npm run db:migrate:dev      # create a migration while developing
npx prisma migrate status   # verify state
```

Migration files are timestamped under `prisma/migrations/` and are the only
supported way to change the schema; never use `db push` in production.

## Local and test databases

| Variable            | Purpose                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`      | Application database                                                                             |
| `TEST_DATABASE_URL` | Vitest integration/security suites                                                               |
| `E2E_DATABASE_URL`  | Playwright database; the setup script refuses to run it against `DATABASE_URL` without `--force` |

The E2E setup truncates and reseeds its database on every run. Use a dedicated
database and never point `E2E_DATABASE_URL` at production.

## Backup and restore

`scripts/backup.sh` creates a custom-format dump with compression 9 plus an
optional uploads archive and SHA-256 checksums; `scripts/restore.sh` verifies the
checksum, warns loudly and restores with `--clean --if-exists`. See
[`DEPLOYMENT.md`](DEPLOYMENT.md#backups) for schedules and retention.

## Operational queries

```sql
-- Orders per shop for the last 30 days
SELECT shop_id, count(*) FROM orders
WHERE created_at > now() - interval '30 days'
GROUP BY shop_id ORDER BY count(*) DESC;

-- Outbox health
SELECT status, count(*) FROM notification_outbox GROUP BY status;

-- Sessions nearing expiry
SELECT count(*) FROM sessions WHERE expires_at < now() + interval '1 day';

-- Media cleanup backlog
SELECT status, count(*) FROM media_cleanup_queue GROUP BY status;
```

Cleanup jobs (expired sessions, old link tokens) can be scheduled as SQL or a
small cron job; the worker already drains `media_cleanup_queue`.
