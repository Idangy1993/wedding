#!/usr/bin/env bash
set -euo pipefail

if command -v docker >/dev/null 2>&1; then
  docker compose up -d
  exit 0
fi

echo "Docker is not installed. Using Homebrew PostgreSQL 16."
if ! command -v brew >/dev/null 2>&1; then
  echo "Install Docker Desktop or: brew install postgresql@16"
  exit 1
fi

brew services start postgresql@16
export PATH="/opt/homebrew/opt/postgresql@16/bin:$PATH"

if ! psql postgres -tAc "SELECT 1 FROM pg_roles WHERE rolname='vows'" | grep -q 1; then
  psql postgres -c "CREATE USER vows WITH PASSWORD 'vows' SUPERUSER;"
fi
psql postgres -tAc "SELECT 1 FROM pg_database WHERE datname='vows'" | grep -q 1 || createdb -O vows vows
psql postgres -tAc "SELECT 1 FROM pg_database WHERE datname='vows_test'" | grep -q 1 || createdb -O vows vows_test

echo "Postgres ready at postgresql://vows:vows@localhost:5432/vows"
