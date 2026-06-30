#!/bin/bash
# Deploys all secrets from root .env to every Cloudflare Worker.
# Worker name prefix: sharperx-<folder-name>
# Usage: ./scripts/set-secrets.sh

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if [ ! -f "$ROOT/.env" ]; then
  echo "Error: $ROOT/.env not found."
  exit 1
fi

echo "Deploying secrets to all workers..."

for dir in "$ROOT"/workers/*/; do
  worker="$(basename "$dir")"
  name="sharperx-$worker"
  echo ""
  echo "--- $name ---"

  # Skip lines that are empty or start with #
  while IFS='=' read -r key val; do
    [[ -z "$key" || "$key" == \#* ]] && continue
    # Trim whitespace
    key="${key// /}"
    val="${val// /}"
    echo "$val" | wrangler secret put "$key" --name "$name"
  done < "$ROOT/.env"
done

echo ""
echo "All secrets deployed. Deploy workers with: wrangler deploy"
