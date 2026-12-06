# Deployment

Target topology:

```
Internet
  │ 80/443
  ▼
Nginx (wildcard subdomains, TLS)
  ├─ app:3000      Next.js standalone server
  ├─ worker        outbox + media cleanup
  └─ db:5432       PostgreSQL 17 (private network only)
       ▲
       └─ migrate   one-shot `prisma migrate deploy`
```

## 1. Prerequisites

- Linux host with Docker Engine 24+ and Docker Compose v2.
- Wildcard DNS:

  ```
  A     example.com       203.0.113.10
  A     *.example.com     203.0.113.10
  ```

  Every shop lives on `<slug>.example.com`; a wildcard record is mandatory.

- Ports 80 and 443 reachable. Do not publish PostgreSQL.
- A domain-wide TLS certificate (wildcard) or an upstream TLS terminator.

## 2. Environment

```bash
cp .env.example .env
```

Production values:

| Variable                    | Notes                                               |
| --------------------------- | --------------------------------------------------- |
| `NODE_ENV`                  | `production` (Compose sets it)                      |
| `APP_NAME`                  | Brand shown in the UI; no domain is hard-coded      |
| `BASE_DOMAIN`               | Bare host, e.g. `example.com` (no scheme, no slash) |
| `PUBLIC_SCHEME`             | `https`                                             |
| `DATABASE_URL`              | Compose overrides it to the internal `db` service   |
| `POSTGRES_USER/PASSWORD/DB` | Used by Compose and the database container          |
| `SESSION_COOKIE_DOMAIN`     | Leave empty (host-only cookies)                     |
| `TELEGRAM_BOT_TOKEN`        | One shared bot                                      |
| `TELEGRAM_BOT_USERNAME`     | Without `@`                                         |
| `TELEGRAM_WEBHOOK_SECRET`   | Long random string, registered with Telegram        |
| `TELEGRAM_TRANSPORT`        | `telegram` in production                            |
| `STORAGE_DRIVER`            | `local` (volume) or `s3`                            |
| `LOCAL_STORAGE_DIR`         | `/app/var/uploads` (Compose sets it)                |
| `R2_*`                      | Required when `STORAGE_DRIVER=s3`                   |

Generate secrets:

```bash
openssl rand -base64 48   # TELEGRAM_WEBHOOK_SECRET
openssl rand -base64 32   # POSTGRES_PASSWORD
```

Never commit `.env`. Restrict it: `chmod 600 .env`.

## 3. Build and start

```bash
docker compose build
docker compose up -d
docker compose ps
docker compose logs -f migrate     # must exit 0
docker compose logs -f app worker
```

Startup order is enforced by health/dependency conditions:

1. `db` becomes healthy.
2. `migrate` applies committed migrations and exits successfully.
3. `app`, `worker` and `nginx` start.

The app listens on the internal network only (`expose: 3000`). Nginx is the
public entrypoint.

### Create the superadmin

```bash
docker compose run --rm \
  -e SUPERADMIN_BOOTSTRAP_PHONE='+998901234567' \
  -e SUPERADMIN_BOOTSTRAP_PASSWORD='a-long-unique-password' \
  worker npx tsx scripts/bootstrap-superadmin.ts
```

The script is idempotent (it promotes/updates the account and revokes existing
sessions). Remove the bootstrap variables afterwards. Sign in at
`https://example.com/login`, create the first shop and its owner, then hand the
owner their credentials.

### Telegram webhook

```bash
curl -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook" \
  -H "content-type: application/json" \
  -d '{
    "url": "https://example.com/api/telegram/webhook",
    "secret_token": "'"${TELEGRAM_WEBHOOK_SECRET}"'",
    "allowed_updates": ["message"]
  }'
```

Check with `getWebhookInfo`. The endpoint rejects requests without the secret
header. Each owner connects their Telegram account from **Profil**, or opens the
bot, sends `/start` and logs in with their phone and password; order
notifications go to all active, linked owners of that shop.

Local development can use `npm run bot` instead of a webhook: it long-polls
Telegram and deletes any registered webhook on startup. Never run the poller
and a webhook at the same time.

Three consecutive wrong passwords lock the account for one hour on both the
website and the bot. The lock is stored on the user row (`failed_login_attempts`,
`locked_until`); a superadmin can clear it from the database if an owner is
locked out.

## 4. TLS

### Option A — external terminator / load balancer

Use the default HTTP template and let the edge handle certificates. Ensure it
forwards `Host`, `X-Forwarded-Proto` and `X-Forwarded-For`.

### Option B — Nginx with a wildcard certificate

1. Obtain a wildcard certificate (DNS-01 required). With the bundled Certbot
   container and a DNS plugin:

   ```bash
   docker compose --profile tls run --rm certbot certonly \
     --dns-route53 \
     -d "example.com" -d "*.example.com" \
     --email ops@example.com --agree-tos --no-eff-email
   ```

   (Replace `--dns-route53` with your provider’s plugin, or upload certificates
   issued elsewhere to the `certbot-conf` volume.)

2. Start with the TLS override:

   ```bash
   docker compose -f docker-compose.yml -f docker-compose.tls.yml up -d
   ```

3. Renewal: the `certbot` service renews every 12 hours inside the
   `certbot-conf` volume. Reload Nginx after a successful renewal, e.g. a host
   cron:

   ```cron
   15 3 * * * cd /srv/flaura && docker compose --profile tls run --rm certbot renew --quiet && docker compose exec -T nginx nginx -s reload
   ```

Both templates substitute `${BASE_DOMAIN}` through the nginx image’s envsubst
entrypoint. The server name covers `example.com` and `*.example.com`; the app
itself rejects foreign/nested hosts.

## 5. Storage

- `STORAGE_DRIVER=local` (default): files live in the `uploads` volume mounted
  at `/app/var/uploads` for both `app` and `worker`. The worker needs it to
  delete files, so keep the mount on both services.
- `STORAGE_DRIVER=s3`: set the `R2_*` variables; the same volume can be removed.
  Media is still served through `/api/media/<key>` (the app streams the object),
  so no public bucket is required.

## 6. Backups

`scripts/backup.sh` supports host mode (`pg_dump` available) and Docker mode
(uses the `db` and `app` services):

```bash
# Nightly at 02:30, keep 14 days, write to /srv/backups
30 2 * * * cd /srv/flaura && BACKUP_MODE=docker BACKUP_DIR=/srv/backups \
  RETENTION_DAYS=14 ./scripts/backup.sh >> /var/log/gul-backup.log 2>&1
```

Outputs:

```
gulmarket-20261115T023000Z.dump              custom-format database dump
gulmarket-20261115T023000Z-uploads.tar.gz   media archive
gulmarket-20261115T023000Z.sha256           checksums
```

Copy backups off the host. Test restores monthly on a staging database:

```bash
DATABASE_URL='postgresql://user:pass@staging-db:5432/gulmarket' \
  ./scripts/restore.sh --file /srv/backups/gulmarket-....dump \
  --uploads /srv/backups/gulmarket-...-uploads.tar.gz --yes
```

The restore script verifies checksums, refuses to continue without `--yes` (or
an interactive `restore` confirmation), and uses `--clean --if-exists`.

## 7. Upgrades and rollback

```bash
git fetch && git checkout <release>
docker compose build
docker compose up -d migrate      # apply new migrations
docker compose up -d app worker nginx
```

- Migrations are forward-only. Keep them backward compatible for one release so
  an image rollback remains possible.
- `docker compose down` keeps volumes; `down -v` deletes the database and
  uploads. Never use `-v` in production without a verified backup.
- Rollback the application image, not the schema, unless you have a tested
  down-migration.

## 8. Monitoring and operations

- Readiness/liveness: `GET /api/health` returns `200 {"status":"ok"}` when the
  database responds, `503` otherwise. Docker healthchecks use it.
- Logs: JSON-style application logs on stdout, Docker `json-file` rotation
  capped at 5 × 10 MiB per service. Ship them to your log stack if needed.
- Key metrics/alerts: health endpoint, outbox `DEAD` rows, media cleanup backlog,
  disk usage of the uploads volume, database size and connection count.
- Useful commands:

  ```bash
  docker compose exec db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"
  docker compose exec app node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>r.text()).then(console.log)"
  docker compose logs --since=30m app | grep -i error
  docker compose exec -T app npx tsx scripts/cleanup-orphans.ts --scan
  ```

  (`npx tsx` is only available in the worker image; use
  `docker compose run --rm worker npx tsx scripts/cleanup-orphans.ts --scan`.)

## 9. Scaling notes

- Sessions, cart, orders and outbox are database-backed, so the app can run
  behind a load balancer with multiple replicas.
- **Rate limiting is in-memory per process.** With more than one app replica,
  move the login/order limiter to Redis or enforce it at the edge.
- The outbox worker can run more than once (rows are claimed with
  `FOR UPDATE SKIP LOCKED`), but keep an eye on Telegram rate limits. One worker
  is enough for typical shop volumes.
- Nginx currently targets a single `app` upstream. Add more servers or use
  Docker DNS round-robin when scaling.

## 10. Production checklist

- [ ] `.env` permissions are `600`; no secrets in git or images.
- [ ] `BASE_DOMAIN` and wildcard DNS are correct; TLS certificate covers
      `*.BASE_DOMAIN`.
- [ ] `PUBLIC_SCHEME=https`; HTTP redirects to HTTPS.
- [ ] `migrate` exited 0; `app` and `worker` are healthy.
- [ ] Superadmin created; bootstrap variables removed; sessions revoked.
- [ ] Telegram webhook registered with the secret and verified with
      `getWebhookInfo`.
- [ ] Database port not published; firewall allows only 80/443.
- [ ] Backups scheduled, checksums verified, one restore tested.
- [ ] Log rotation and health monitoring configured.
- [ ] Owner sessions are host-only; no `SESSION_COOKIE_DOMAIN` unless
      intentional.
- [ ] `npm audit --omit=dev` shows no runtime vulnerabilities.
