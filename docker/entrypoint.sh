#!/bin/sh
set -e
mkdir -p /app/data
echo "[brainlah] Applying database migrations..."
npx --no-install prisma migrate deploy
echo "[brainlah] Starting server (question bank is seeded automatically)..."
exec node dist/server/backend/src/index.js
