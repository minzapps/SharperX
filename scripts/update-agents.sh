#!/bin/bash
# update-agents.sh — Deploys AGENTS.md auto-update rules to all 3 project repos
#
# Usage:
#   ./scripts/update-agents.sh              # append rules to all 3 repos
#   ./scripts/update-agents.sh --dry-run    # preview only
#   ./scripts/update-agents.sh --revert     # remove the injected block
#
# This script appends auto-update rules to AGENTS.md in each project directory.
# It looks for a marker comment to avoid duplicate injections.

set -euo pipefail

DRY_RUN=false; REVERT=false
for arg in "$@"; do
  [ "$arg" = "--dry-run" ] && DRY_RUN=true
  [ "$arg" = "--revert" ] && REVERT=true
done

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MARKER="<!-- SHARPERX-AUTO-UPDATE-RULES -->"

RULES=$(cat << 'RULES'

<!-- SHARPERX-AUTO-UPDATE-RULES -->
## Auto-Update Rules (Critical — run after EVERY session)

### CHANGELOG.md
After every code change update:
Added:   new features built
Fixed:   bugs resolved
Changed: refactors/updates
Next:    priorities for tomorrow/next week
Format: one line per item, concise

### BUGS.md
Format strictly:
## Open
- [ ] BUG: [description] | found: [YYYY-MM-DD]

## Fixed Today
- [x] BUG: [description] | fixed: [YYYY-MM-DD]

## Tech Debt
- [ ] DEBT: [description] | priority: high/med/low

Rules:
→ Add bug immediately when found
→ Mark fixed immediately when resolved
→ Never delete entries — only mark fixed
→ SharperX auto-syncs to GitHub Issues daily

### Token Security
Never paste secrets in chat. Use .env only.
Agent reads .env, never asks you to paste.
If asked: refuse + say "token in .env".
<!-- /SHARPERX-AUTO-UPDATE-RULES -->
RULES
)

PROJECTS=(
  "/Users/minz/AI_Apps/Labanvang"
  "/Users/minz/AI_Apps/shadora"
  "/Users/minz/AI_Apps/Health tracker"
)

echo "===== SharperX — Update AGENTS.md ====="
echo ""

for dir in "${PROJECTS[@]}"; do
  name=$(basename "$dir")
  file="$dir/AGENTS.md"

  echo "━━━ $name ━━━"

  if [ ! -f "$file" ]; then
    echo "  ⚠ No AGENTS.md found — skipping"
    echo ""
    continue
  fi

  if grep -q "$MARKER" "$file" 2>/dev/null; then
    echo "  ℹ Rules already injected"
    if [ "$REVERT" = true ]; then
      if [ "$DRY_RUN" = true ]; then
        echo "  (dry-run) Would remove rules block"
      else
        sed -i '' '/^<!-- SHARPERX-AUTO-UPDATE-RULES -->/,/^<!-- \/SHARPERX-AUTO-UPDATE-RULES -->/d' "$file"
        echo "  ✅ Rules removed"
      fi
    fi
    echo ""
    continue
  fi

  if [ "$DRY_RUN" = true ]; then
    echo "  (dry-run) Would append rules"
  else
    echo "$RULES" >> "$file"
    echo "  ✅ Rules appended"
  fi

  echo ""
done

echo "===== Done ====="
