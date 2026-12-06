# Security

This document describes the threat model and the controls implemented in the
codebase. It also lists the limits that operators must account for.

## 1. Threat model

| Asset / risk                    | Primary controls                                                   |
| ------------------------------- | ------------------------------------------------------------------ |
| Cross-tenant data access        | Host-derived tenant, membership check, shop-scoped queries         |
| Account takeover                | Argon2id, generic login errors, rate limiting, session rotation    |
| Session theft / fixation        | Opaque tokens, hashed at rest, HttpOnly cookie, expiry, revocation |
| CSRF on mutations               | Per-session CSRF token, same-origin checks                         |
| Malicious file upload           | Size/type validation, magic-byte sniffing, `sharp` re-encode       |
| Stored XSS through user content | React escaping, no `dangerouslySetInnerHTML` on user data, CSP     |
| Open redirects                  | Alias and post-login paths validated as local, area-scoped paths   |
| Telegram spoofing               | Webhook secret header, bot token never exposed                     |
| Notification loss               | Transactional outbox + retries + dead-letter state                 |
| Private data disclosure         | Address excluded from DTOs, generic error messages                 |
| Audit tampering                 | Append-only trigger on `audit_logs`                                |

Out of scope: payment fraud (no payments), email deliverability (no email),
customer accounts (none), and DDoS protection beyond the reverse proxy.

## 2. Tenant isolation

- The tenant is resolved exclusively from the validated `Host` header
  (`src/lib/tenant/host.ts`). `X-Forwarded-Host` is never used for resolution.
- Any `shop_id` in a request body is ignored for authorization. Services take
  the shop id from the authenticated context.
- `requireShopOwner()` validates all of: session validity, active user, active
  shop, and an active `SHOP_OWNER` membership matching both the user and the
  resolved shop. Archived shops fail closed.
- Product, order, social and media queries are filtered by `shop_id`; foreign
  ids produce `404`, not `403`, to avoid existence leaks.
- The superadmin surface is served only on the platform host; owner surfaces are
  served only on shop hosts. The storefront layout redirects the platform host
  to `/shops`.
- `shops.address` is selected only for the superadmin shop detail/history. It is
  absent from owner DTOs, public payloads and API responses (covered by tests).

## 3. Authentication

- Phone numbers are normalized to E.164; passwords must be 10–128 characters.
- Argon2id parameters: memory 19456 KiB, iterations 2, parallelism 1.
- Login returns one generic error for unknown phone and wrong password, and the
  same response time shape for both paths.
- Three consecutive wrong credentials lock the account for one hour. The
  counter and `locked_until` live on the user row, so the lock is shared by the
  website and the Telegram bot and survives restarts; a successful login on
  either surface clears it. Unknown phone numbers are limited in memory per
  phone and per IP, and the same three-attempt rule applies.
- The Telegram bot supports `/start` → phone → password. The password is
  verified with the same Argon2id hasher, deleted from the chat on a best-effort
  basis and never persisted. It uses the same account lockout, so a bot attack
  cannot bypass the website limit. Link-token attempts are limited per Telegram
  user with the same three-strikes/one-hour rule.
- The remaining in-memory limiters are **per process** (see §11).
- A successful login creates a new session and sets a host-only cookie. Password
  resets and bootstrap runs revoke existing sessions.
- The optional post-login target (`?next=`) is accepted only when it is a
  same-origin absolute path inside the user's own area (`/dashboard/*` for shop
  owners, `/shops/*` for superadmins). Protocol-relative and foreign URLs are
  discarded. This lets a Telegram order link survive the login wall without
  becoming an open redirect.
- There is no public signup and no password-reset email flow. A superadmin resets
  an owner password from the shop detail page; the new password is shown once.

## 4. Sessions and CSRF

- 32 random bytes, base64url encoded; the database stores only the SHA-256 hash.
- Cookie flags: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in production.
  Domain is host-only unless the operator explicitly sets
  `SESSION_COOKIE_DOMAIN`.
- Absolute expiry (`SESSION_TTL_HOURS`, default 168 h) and idle expiry
  (`SESSION_IDLE_MINUTES`, default 720 min). Expired/revoked rows fail closed and
  are removed lazily.
- Each session row has a CSRF token. Every authenticated Server Action calls
  `assertCsrf`; comparison uses `timingSafeEqual`.
- State-changing JSON APIs require `application/json` and verify the `Origin`
  header against the request host. Requests without `Origin` are accepted for
  CLI use and rely on the other controls; browsers send `Origin` on cross-site
  POSTs.

## 5. Uploads

- Accepted types: JPEG, PNG, WebP, decided by both declared MIME and magic
  bytes; extension is irrelevant.
- Maximum upload size 10 MiB per image (`MAX_IMAGE_BYTES`), 1–3 images per product.
- Files are decoded and re-encoded with `sharp`, which strips EXIF/GPS metadata
  and neutralizes polyglot payloads.
- Storage keys are random (`<shopId>/<random>.<ext>`), never user-controlled.
- Files are served from `/api/media/<key>` with `Content-Type` derived from the
  stored mime and `X-Content-Type-Options: nosniff`.
- Files replaced or deleted are queued for asynchronous deletion; a scan mode
  removes orphans older than a retention window.

## 6. Web hardening

Set by `next.config.ts`:

- `Content-Security-Policy` with `default-src 'self'`, `object-src 'none'`,
  `frame-ancestors 'none'`, `form-action 'self'`, `base-uri 'self'`.
  `script-src` requires `'unsafe-inline'` for Next.js hydration; there is no
  `'unsafe-eval'` in production.
- `Strict-Transport-Security` in production (two years, `includeSubDomains`,
  `preload`) — only meaningful when TLS terminates before the app.
- `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: strict-origin-when-cross-origin`,
  `Permissions-Policy` disabling camera, microphone, geolocation and payment.
- `poweredByHeader: false`.
- Nginx additionally sends HSTS in the TLS template and limits request bodies.

## 7. Input handling and output encoding

- Zod validates every form, JSON body and query parameter used in a query.
- UUIDs are checked before hitting the database; invalid ids are `404`.
- Social links accept only `instagram.com` / `www.instagram.com` and
  `t.me` / `telegram.me`, normalize to HTTPS, reject credentials, ports, control
  characters, query strings and multi-segment paths.
- Search terms are escaped by Prisma parameter binding; `%`/`_` are handled by
  the service (contains mode).
- React escapes output. Telegram messages are HTML-escaped before being sent
  with `parse_mode: HTML`.
- Flash messages from `?ok=`/`?error=` are checked against the dictionary with
  `hasMessage()` before rendering.

## 8. Telegram

- One shared bot for the whole platform, configured by environment variables.
- Webhook requests must carry the exact `X-Telegram-Bot-Api-Secret-Token`;
  comparison is constant-time, and the endpoint is rate limited.
- Linking uses a 32-byte random token, stored only as a SHA-256 hash, valid for
  10 minutes and consumed atomically (`UPDATE ... WHERE used_at IS NULL`).
- A Telegram user/chat can be connected to only one app account (unique
  constraints).
- Raw tokens and bot credentials are never logged.
- Only active owners of the shop receive order notifications; the outbox stores
  the chat id at creation time.

## 9. Secrets and configuration

- `.env` files are gitignored; `.env.example` contains placeholders only.
- `src/lib/config.ts` validates the environment at boot and fails fast.
- Docker build uses placeholder build-time values, never real secrets.
- Bootstrap variables must be removed after creating the superadmin; the script
  reminds the operator.
- Rotate `TELEGRAM_WEBHOOK_SECRET` and the bot token together with the webhook
  registration.

## 10. Audit trail

Administrative and security-relevant events are written to `audit_logs`
(login failures, shop create/update/archive/reactivate, owner add/remove,
password reset, product changes, order creation, Telegram linking). Each row
records actor, shop, entity, action, optional metadata and request id.

A database trigger rejects `UPDATE` and `DELETE` on `audit_logs`, so history
cannot be rewritten through an accidental query. Retention/archival must be done
by moving rows to cold storage with an explicit migration, not by editing them.

## 11. Known limitations

1. **Most rate limiting is in-memory.** The account lockout itself is stored in
   PostgreSQL and shared by every replica, but the per-IP and per-Telegram-chat
   buckets are process-local. Running more than one app/bot replica requires a
   shared limiter (Redis) or edge rate limiting for those buckets.
2. **CSP uses `'unsafe-inline'` for scripts** because Next.js injects inline
   hydration data. A nonce-based policy is possible but needs a custom document
   pipeline.
3. **No MFA** for the superadmin. Protect the account with a long password and
   restrict admin access at the network edge if possible.
4. **No automatic secret rotation**; rotate credentials via environment updates
   and restart.
5. **Telegram depends on an external service.** Dead-letter rows are retained for
   manual inspection; there is no secondary notification channel.
6. **Request body limits** are sized for three 10 MiB uploads: the Next.js
   Server Action limit is 45 MiB, the proxy body buffer is 50 MiB and the Nginx
   body limit is 50 MiB. Keep all three above `3 × MAX_IMAGE_BYTES` if the
   per-image limit changes.
7. **The dashboard PWA** caches only the offline shell; any offline order entry
   is out of scope.

## 12. Reporting

Send security reports privately to the maintainers with reproduction steps and
affected versions. Do not open a public issue for an unpatched vulnerability.
