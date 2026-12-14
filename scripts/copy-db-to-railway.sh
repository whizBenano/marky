#!/usr/bin/env bash
# Copy all data from your local Marky database into the Railway database.
#
# Usage:
#   scripts/copy-db-to-railway.sh "<local DATABASE_URL>" "<Railway DATABASE_PUBLIC_URL>"
#
# - Creates the tables on Railway first if they don't exist yet.
# - Refuses to run if the Railway database already contains users or products,
#   so it can never mix with or overwrite live data.
# - Runs as a single transaction: on any error nothing is written.
set -euo pipefail

SOURCE="${1:-}"
TARGET="${2:-}"
if [[ -z "$SOURCE" || -z "$TARGET" ]]; then
  echo "Usage: $0 <local DATABASE_URL> <Railway DATABASE_PUBLIC_URL>" >&2
  exit 1
fi
for tool in pg_dump psql node; do
  command -v "$tool" >/dev/null || { echo "Missing $tool" >&2; exit 1; }
done

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "→ Checking connections…"
psql "$SOURCE" -Atc "SELECT 'local:   ' || version()" >/dev/null
echo "  local:   $(psql "$SOURCE" -Atc 'SHOW server_version')"
echo "  railway: $(psql "$TARGET" -Atc 'SHOW server_version')"

echo "→ Creating tables on Railway (safe if they already exist)…"
DATABASE_URL="$TARGET" DATABASE_SSL="${TARGET_SSL:-true}" node "$ROOT/server/db/migrate.js"

EXISTING=$(psql "$TARGET" -Atc "SELECT (SELECT count(*) FROM users) + (SELECT count(*) FROM products)")
if [[ "$EXISTING" != "0" ]]; then
  echo "✗ The Railway database already has $EXISTING users/products. Not copying." >&2
  echo "  This script only fills an empty database." >&2
  exit 1
fi

echo "→ Local data to copy:"
psql "$SOURCE" -Atc "SELECT '  users ' || (SELECT count(*) FROM users) || ', products ' || (SELECT count(*) FROM products) || ', orders ' || (SELECT count(*) FROM orders)"

echo "→ Copying…"
# --data-only: the tables already exist on Railway (created above).
# The sed drops "SET transaction_timeout", which newer pg_dump versions emit but older servers reject.
pg_dump "$SOURCE" --data-only --no-owner --no-privileges \
  | sed '/^SET transaction_timeout/d' \
  | psql "$TARGET" --quiet --single-transaction -v ON_ERROR_STOP=1 >/dev/null

echo "→ Railway now has:"
psql "$TARGET" -Atc "SELECT '  users ' || (SELECT count(*) FROM users) || ', products ' || (SELECT count(*) FROM products) || ', orders ' || (SELECT count(*) FROM orders)"
echo "✓ Done."
