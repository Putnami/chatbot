#!/usr/bin/env bash
# Starts the production build of the Putnami app on port 3000 for the oracle:
#   ORACLE_SERVER_COMMAND=migration/oracle/serve-putnami.sh pnpm test:e2e
# Build it first: putnami build --projects chatbot --types --compile
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
set -a
# shellcheck disable=SC1091
. "$root/.env.local"
set +a
cd "$root/apps/chatbot"
bun src/lib/db/migrate.ts
exec env NODE_ENV=production PORT="${PORT:-3000}" \
  "$root/.putnami/out/apps/chatbot/~build/compile/serve.bundled-linux-x64"
