#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Create a consistent PostgreSQL backup plus optional media archive.
#
# Host mode (pg_dump installed locally, DATABASE_URL points at the database):
#   DATABASE_URL=postgresql://... ./scripts/backup.sh
#
# Docker Compose mode (uses the `db` and `app` services from docker-compose.yml):
#   BACKUP_MODE=docker ./scripts/backup.sh
#
# Environment:
#   BACKUP_DIR      destination directory (default: ./backups)
#   RETENTION_DAYS  delete backups older than N days (default: 14, 0 disables)
#   UPLOADS_DIR     host path to uploads for the archive (host mode only)
#   COMPOSE_CMD     compose command (default: "docker compose")
# ---------------------------------------------------------------------------
set -Eeuo pipefail
umask 077

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
BACKUP_MODE="${BACKUP_MODE:-host}"
COMPOSE_CMD="${COMPOSE_CMD:-docker compose}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BASENAME="gulmarket-${STAMP}"

mkdir -p "$BACKUP_DIR"
BACKUP_DIR="$(cd "$BACKUP_DIR" && pwd)"

# Prisma appends `?schema=...`; libpq rejects unknown URI parameters.
PG_URL="${DATABASE_URL:-}"
PG_URL="${PG_URL%%\?*}"

cleanup_partial() {
  rm -f "${BACKUP_DIR}/${BASENAME}.dump" "${BACKUP_DIR}/${BASENAME}-uploads.tar.gz" \
    "${BACKUP_DIR}/${BASENAME}.sha256"
}
trap cleanup_partial ERR

if [[ "$BACKUP_MODE" == "docker" ]]; then
  # Read the same values the database container was started with.
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
  DB_USER="${POSTGRES_USER:-gulmarket}"
  DB_NAME="${POSTGRES_DB:-gulmarket}"

  echo "Dumping database '${DB_NAME}' from the db service..."
  $COMPOSE_CMD exec -T db pg_dump \
    --username "$DB_USER" \
    --dbname "$DB_NAME" \
    --format custom \
    --compress 9 \
    --no-owner --no-privileges >"${BACKUP_DIR}/${BASENAME}.dump"

  echo "Archiving uploads from the app volume..."
  $COMPOSE_CMD exec -T app tar -czf - -C /app/var uploads \
    >"${BACKUP_DIR}/${BASENAME}-uploads.tar.gz" 2>/dev/null || {
    echo "Uploads archive skipped (app container not running)." >&2
    rm -f "${BACKUP_DIR}/${BASENAME}-uploads.tar.gz"
  }
else
  : "${DATABASE_URL:?DATABASE_URL is required in host mode}"
  command -v pg_dump >/dev/null || {
    echo "pg_dump is not installed. Use BACKUP_MODE=docker or install postgresql-client." >&2
    exit 1
  }

  echo "Dumping the database..."
  pg_dump \
    --dbname "$PG_URL" \
    --format custom \
    --compress 9 \
    --no-owner --no-privileges >"${BACKUP_DIR}/${BASENAME}.dump"

  if [[ -n "${UPLOADS_DIR:-}" && -d "${UPLOADS_DIR}" ]]; then
    echo "Archiving ${UPLOADS_DIR}..."
    tar -czf "${BACKUP_DIR}/${BASENAME}-uploads.tar.gz" -C "$(dirname "$UPLOADS_DIR")" \
      "$(basename "$UPLOADS_DIR")"
  fi
fi

(
  cd "$BACKUP_DIR"
  sha256sum "${BASENAME}"* >"${BASENAME}.sha256"
)

if [[ "$RETENTION_DAYS" =~ ^[0-9]+$ ]] && ((RETENTION_DAYS > 0)); then
  find "$BACKUP_DIR" -maxdepth 1 -type f \
    \( -name 'gulmarket-*.dump' -o -name 'gulmarket-*-uploads.tar.gz' -o -name 'gulmarket-*.sha256' \) \
    -mtime "+${RETENTION_DAYS}" -print -delete
fi

echo "Backup complete:"
ls -lh "${BACKUP_DIR}/${BASENAME}"*
trap - ERR
