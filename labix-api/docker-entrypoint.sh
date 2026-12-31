#!/bin/sh
# Apply any pending DB migrations, then hand off to the CMD (node dist/main).
# Idempotent: `migrate deploy` is a no-op when the schema is already current.
# Seeding is a deliberate one-off, run manually after first boot — see
# docs/DEPLOYMENT.md (not run here, to avoid re-seeding on every restart).
set -e

echo "[entrypoint] prisma migrate deploy"
npx prisma migrate deploy

exec "$@"
