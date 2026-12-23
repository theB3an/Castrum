#!/bin/sh
set -e

# Non-root user has no writable home by default; keep caches off the root FS.
export HOME="${HOME:-/tmp}"
export npm_config_cache="${npm_config_cache:-/tmp/.npm}"
cd /app

# Compose passes the raw password to each container. Encode credentials before
# building the URL so punctuation cannot change its host, path or query.
if [ -n "${POSTGRES_PASSWORD+x}" ]; then
  DATABASE_URL="$(node <<'NODE'
const { POSTGRES_USER = "castrum", POSTGRES_PASSWORD, POSTGRES_DB = "castrum" } = process.env;
const encode = value => encodeURIComponent(value).replace(/[!'()*]/g,
  char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
process.stdout.write(`postgresql://${encode(POSTGRES_USER)}:${encode(POSTGRES_PASSWORD)}@db:5432/${encode(POSTGRES_DB)}?schema=public`);
NODE
)"
  export DATABASE_URL
fi

if [ "${1:-}" = "worker" ]; then
  exec node worker.cjs
fi
if [ "${1:-}" = "cli" ]; then
  shift
  exec node auth-cli.cjs "$@"
fi

prisma_cli=/opt/schema-cli/node_modules/.bin/prisma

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
  .catch(() => {
    console.error('Database connection failed');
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

echo "→ Initializing database schema..."
"$prisma_cli" db push --schema=prisma/schema.prisma

castrum init

echo "→ Starting Castrum on :${PORT:-3000}..."
exec node server.js
