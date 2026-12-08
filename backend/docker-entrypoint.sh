#!/bin/sh
# Entrypoint do backend no Docker (framework).
# Roda o bootstrap (espera Postgres + migrations) e inicia o servidor.
set -e
cd /app
node scripts/bootstrap-framework.mjs
exec node src/server.js
