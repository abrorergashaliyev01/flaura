#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Restore a PostgreSQL custom-format dump created by scripts/backup.sh.
#
#   DATABASE_URL=postgresql://... ./scripts/restore.sh --file backups/gulmarket-...dump --yes
#
# Options:
#   --file <path>          dump file (required)
#   --uploads <path>       optional uploads tarball to extract
#   --uploads-dir <path>   extraction target (default: ./var)
#   --yes                  skip the destructive-action confirmation
#   --no-clean             keep existing objects instead of dropping them first
#
# WARNING: this replaces the contents of the target database. Point it at a
# staging database first and verify the result before touching production.
# ---------------------------------------------------------------------------
set -Eeuo pipefail

DATABASE_URL="${DATABASE_URL:-}"
FILE=""
UPLOADS=""
UPLOADS_DIR="./var"
ASSUME_YES=0
CLEAN=1

while (($# > 0)); do
  case "$1" in
    --file) FILE="${2:-}"; shift 2 ;;
    --uploads) UPLOADS="${2:-}"; shift 2 ;;
    --uploads-dir) UPLOADS_DIR="${2:-}"; shift 2 ;;
    --yes) ASSUME_YES=1; shift ;;
    --no-clean) CLEAN=0; shift ;;
    -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 1 ;;
  esac
done

: "${DATABASE_URL:?DATABASE_URL is required}"
# Prisma appends `?schema=...`; libpq rejects unknown URI parameters.
PG_URL="${DATABASE_URL%%\?*}"
[[ -n "$FILE" && -f "$FILE" ]] || { echo "--file must point to an existing dump." >&2; exit 1; }
command -v pg_restore >/dev/null || { echo "pg_restore is not installed." >&2; exit 1; }

if [[ -f "${FILE}.sha256" ]]; then
  echo "Verifying checksum..."
  (cd "$(dirname "$FILE")" && sha256sum --check "$(basename "$FILE").sha256")
fi

if ((ASSUME_YES == 0)); then
  read -r -p "This will overwrite the target database. Type 'restore' to continue: " answer
  [[ "$answer" == "restore" ]] || { echo "Aborted."; exit 1; }
fi

PSQL_ARGS=(--dbname "$PG_URL" --no-psqlrc --set ON_ERROR_STOP=1)
echo "Checking the database connection..."
psql "${PSQL_ARGS[@]}" --command 'SELECT 1' >/dev/null

RESTORE_ARGS=(--dbname "$PG_URL" --no-owner --no-privileges --exit-on-error)
if ((CLEAN == 1)); then
  RESTORE_ARGS+=(--clean --if-exists)
fi

echo "Restoring ${FILE}..."
pg_restore "${RESTORE_ARGS[@]}" "$FILE"

if [[ -n "$UPLOADS" ]]; then
  [[ -f "$UPLOADS" ]] || { echo "Uploads archive not found: $UPLOADS" >&2; exit 1; }
  echo "Extracting uploads into ${UPLOADS_DIR}..."
  mkdir -p "$UPLOADS_DIR"
  tar -xzf "$UPLOADS" -C "$UPLOADS_DIR"
  echo "Restart the app and worker so storage listings are refreshed."
fi

echo "Restore complete. Run 'npm run db:migrate' (or restart the migrate service) to apply newer migrations."
