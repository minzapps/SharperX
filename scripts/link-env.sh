#!/bin/bash
# Copies root .env to each worker's .dev.vars for local development.
# Usage: ./scripts/link-env.sh

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if [ ! -f "$ROOT/.env" ]; then
  echo "Error: $ROOT/.env not found. Copy .env.example to .env and fill in your values first."
  exit 1
fi

echo "Linking .env to workers..."

for dir in "$ROOT"/workers/*/; do
  worker="$(basename "$dir")"
  cp "$ROOT/.env" "$dir.dev.vars"
  echo "  ✓ $worker/.dev.vars"
done

echo ""
echo "Done. Run workers locally with: wrangler dev"
