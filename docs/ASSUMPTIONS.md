# Assumptions and scope decisions

The specification left a few points open. This file records the decisions that
were implemented so reviewers can verify intent rather than guess.

## Roles and accounts

1. **Only two roles exist**: `SUPERADMIN` and `SHOP_OWNER`. There is no seller,
   manager or support role.
2. **Ownership is many-to-many.** A user may own several shops and a shop may
   have several owners (`shop_members`). Removing an owner deactivates the
   membership instead of deleting the user, preserving history.
3. **A superadmin is never a shop owner.** Admin access is a platform role; it
   does not grant owner dashboard access or a membership row. If the business
   later needs a person with both roles, that requires a schema/permission
   change, not a data tweak.
4. **No public signup.** The superadmin creates a shop and its first owner with
   a temporary password, then shares the credentials. Owner passwords are
   reset by the superadmin; a forgotten password has no self-service email flow.
5. **Phone + password** is the only authentication factor. Phone numbers are
   Uzbekistan numbers normalized to E.164 (`+998...`); there is no email login
   and no SMS verification.

## Shops and tenancy

6. **The tenant is the subdomain.** `example.com` is the platform;
   `<slug>.example.com` is a shop. Nested subdomains and foreign domains are
   rejected. `X-Forwarded-Host` is not trusted for tenant resolution.
7. **Slugs are validated and immutable in normal use.** A superadmin may change
   a slug; the old slug is stored in `shop_slug_aliases` and permanently
   redirects to the canonical URL, preserving path and query.
8. **The shop address is private.** It is collected for the superadmin and
   backups but deliberately excluded from every owner DTO, public page and API
   response. Owners see the order phone instead.
9. **Archiving closes the shop, it does not delete it.** The storefront shows an
   "inactive shop" screen, owner login/dashboard access is denied, and the
   superadmin retains the full history and can reactivate at any time.
10. **Sessions are host-scoped by default.** Logging into one shop does not log
    into another; the platform admin has its own session. `SESSION_COOKIE_DOMAIN`
    exists for operators who deliberately want shared cookies.

## Products

11. **Two sell units**: `BUKET` (bouquet with a flower count) and `DONA` (single
    stem, flower count fixed at 1).
12. **One price per product, in integer UZS.** There are no discounts,
    currencies, bulk prices or price history.
13. **1–3 images per product.** Images are re-encoded to WebP (EXIF removed) and
    served through the app. The first image is the catalogue cover.
14. **Deleting a product is a hard delete of the catalogue row.** Historical
    orders keep their snapshots and `order_items.product_id` becomes `NULL`.
15. **No inventory or stock counts.** Availability is confirmed by the shop by
    phone. There is no low-stock state, reservation or sold-out flag.
16. **Search is a case-insensitive contains query** on the product name, with
    min/max price filters and four sort orders (newest, price ascending,
    price descending, name).

## Orders and notifications

17. **There is no order status workflow.** Orders are immutable records of what
    the customer submitted; the shop contacts the customer by phone to confirm
    and arrange delivery. No cancel/accept/ship states, no status history.
18. **No payments, delivery calculation, inventory reservation or shipping
    integration.** Payment happens offline; delivery is agreed on the phone.
19. **No customer accounts.** Names and phones are stored per order only. The
    cart lives in `localStorage` under `gul.cart.<shopId>` and is not synced
    between devices.
20. **Prices are always recomputed on the server** from the current product
    rows. Client prices are display-only. The order total is the sum of line
    snapshots.
21. **Idempotency** uses a client-generated key plus the shop id
    (`UNIQUE(shop_id, idempotency_key)`), so retrying the same submission cannot
    create duplicate orders.
22. **One shared Telegram bot** for the whole platform. Linking uses a
    single-use, hashed token valid for 10 minutes. Only owners who connected
    Telegram receive notifications; unlinked owners can still see the order in
    the dashboard.
23. **Notifications are at-least-once.** The outbox is written in the order
    transaction; retries back off exponentially and stop at
    `OUTBOX_MAX_ATTEMPTS` with a `DEAD` row for manual inspection.
24. **Order numbers** are short sequential counters scoped to each shop: a
    new shop starts at `1`, `2`, `3`, ... and the number is stored as an
    integer (`orders.order_number`). A PostgreSQL advisory lock serializes
    numbering per shop; the unique `(shop_id, order_number)` index is the final
    guard. Numbers are displayed as `#1`.

## QR codes

25. **The QR code is generated on demand.** It encodes the canonical
    `https://<slug>.<base domain>` URL and is never stored in the database.
26. **The heart is part of the card, not a mask over the symbol.** The full QR
    square (ECC level H, 4-module quiet zone) stays intact inside a red heart
    card, so scanners work reliably and the design stays readable.
27. **Download is a 2000 px PNG**, linked to the canonical URL of the current
    shop host; preview is SVG. Both endpoints require an owner session.

## Social links

28. **Only Instagram and Telegram, one each.** Input may be a handle, a path or
    an `http(s)` URL; storage is canonical `https://instagram.com/<user>` or
    `https://t.me/<user>`. Credentials, ports, query strings, fragments, control
    characters and multi-segment paths are rejected.
29. **Links are public** on the storefront; there is no per-link visibility
    setting or ordering.

## Localization and design

30. **Uzbek Latin (default) and Uzbek Cyrillic only.** A third language is
    rejected by the locale API. Locale is a cookie, not a per-user database
    setting (the `preferred_locale` column exists for future use).
31. **Dates use `Asia/Tashkent`; money uses the locale suffix** (`so'm` /
    `сўм`) with space grouping. No other currencies or time zones are exposed.
32. **The dashboard is the PWA.** The storefront is not installable and has no
    service worker, to avoid caching customer-facing prices or carts.
33. **Branding is configuration, not code.** `APP_NAME`, `BASE_DOMAIN` and the
    favicon/OG assets are the only brand inputs; the default name is "Flaura"
    and no production domain is hard-coded.

## Operations

34. **Local disk is the default media driver**; S3/R2 is optional. Media is
    streamed through `/api/media/<key>` in both modes.
35. **Rate limiting is in-memory** and therefore per app process. The default
    deployment is a single app replica. Multi-replica deployments need a shared
    store or edge limiting.
36. **The worker is a separate process.** It can be scaled, but one instance is
    sufficient for normal shop volumes; outbox rows are claimed with
    `FOR UPDATE SKIP LOCKED`.
37. **Backups include the database and the uploads archive.** There is no
    built-in off-site replication; operators must copy backups off the host.
38. **No email, SMS, analytics, reviews, wishlists, coupons, delivery zones or
    seller sub-accounts** are implemented, even where they might be natural next
    features, because they are outside the specification.
