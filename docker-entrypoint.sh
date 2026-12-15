#!/bin/sh
set -e

# Non-root user has no writable home by default; keep caches off the root FS.
export HOME="${HOME:-/tmp}"
export npm_config_cache="${npm_config_cache:-/tmp/.npm}"
cd /app
prisma_cli=/opt/migrate/node_modules/.bin/prisma

echo "→ Waiting for database..."
max_attempts=30
attempt=0
until node -e "
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const p = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
p.\$connect()
  .then(() => p.\$disconnect())
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err && err.message ? err.message : err);
    process.exit(1);
  });
"; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge "$max_attempts" ]; then
    echo "✗ Database not ready after ${max_attempts} attempts"
    echo "  DATABASE_URL host should be the compose service name (db), not localhost"
    exit 1
  fi
  echo "  Database not ready (attempt $attempt/$max_attempts), retrying..."
  sleep 2
done

echo "→ Syncing database schema..."
if [ -d "prisma/migrations" ] && [ "$(ls -A prisma/migrations 2>/dev/null)" ]; then
  "$prisma_cli" migrate deploy --schema=prisma/schema.prisma
else
  "$prisma_cli" db push --schema=prisma/schema.prisma
fi

castrum init

echo "→ Ensuring evidence directory..."
mkdir -p "${EVIDENCE_PATH:-/data/evidence}"

echo "→ Starting Castrum on :${PORT:-3000}..."
exec node server.js
