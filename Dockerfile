FROM node:24-alpine AS base
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
# Defer both client generation hooks until the schema is available.
RUN npm pkg delete scripts.postinstall \
 && PRISMA_SKIP_POSTINSTALL_GENERATE=1 npm ci --maxsockets=8 --no-audit --no-fund \
 && npm cache clean --force

# Keep only the locked Prisma CLI dependency tree for schema initialization.
FROM deps AS schema-cli
RUN node -e 'const {version} = require("./node_modules/prisma/package.json"); require("fs").writeFileSync("package.json", JSON.stringify({dependencies:{prisma:version},overrides:require("./package.json").overrides}))' \
 && npm prune --offline --ignore-scripts --no-audit --no-fund

FROM deps AS builder
ENV DATABASE_URL=postgresql://castrum:castrum@localhost:5432/castrum?schema=public
COPY prisma.config.ts ./
COPY prisma/schema.prisma ./prisma/
RUN npm run db:generate
COPY package.json next.config.ts tsconfig.json postcss.config.mjs tailwind.config.ts eslint.config.mjs ./
COPY public ./public
COPY src ./src
RUN npm run build:auth
RUN npm run lint && npm run build:worker && ./node_modules/.bin/next build

FROM base AS runner
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 HOME=/tmp
# The standalone app, worker and Prisma CLI run directly with Node.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
 && addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 -G nodejs nextjs \
 && mkdir -p /data/imports /app/.next/cache \
 && chown nextjs:nodejs /data/imports /app/.next/cache

COPY --from=schema-cli /app/node_modules /opt/schema-cli/node_modules
COPY --from=builder /app/.next/standalone ./
# Turbopack traces ESM entry points; the bundled CLI tools require these CJS entries.
COPY --from=builder /app/node_modules/@prisma/adapter-pg ./node_modules/@prisma/adapter-pg
COPY --from=builder /app/node_modules/@prisma/driver-adapter-utils ./node_modules/@prisma/driver-adapter-utils
COPY --from=builder /app/node_modules/@prisma/debug ./node_modules/@prisma/debug
COPY --from=builder /app/build/worker.cjs ./worker.cjs
COPY --from=builder /app/build/auth-cli.cjs ./auth-cli.cjs
RUN printf '#!/bin/sh\nexec node /app/auth-cli.cjs "$@"\n' > /usr/local/bin/castrum && chmod +x /usr/local/bin/castrum
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY prisma ./prisma
COPY prisma.config.ts docker-entrypoint.sh ./

USER nextjs
EXPOSE 3000
ENTRYPOINT ["sh", "./docker-entrypoint.sh"]
