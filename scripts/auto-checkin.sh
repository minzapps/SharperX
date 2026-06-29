#!/bin/bash
# Auto check-in script — scans projects for commits, auto-generates check-ins.
#
# Modes:
#   Local mode  — scans 3 project folders (Labanvang, shadora, Health tracker)
#   CI mode     — uses weekday to pick app, reads current repo git log
#
# Usage:
#   ./scripts/auto-checkin.sh              # local mode
#   ./scripts/auto-checkin.sh --ci         # CI mode (GitHub Actions)
#   ./scripts/auto-checkin.sh --dry-run    # preview only

set -euo pipefail

CI_MODE=false; DRY_RUN=false
for arg in "$@"; do
  [ "$arg" = "--ci" ] && CI_MODE=true
  [ "$arg" = "--dry-run" ] && DRY_RUN=true
done

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [ -f "$ROOT/.env" ]; then
  set -a; source "$ROOT/.env"; set +a
fi

# ─── CONFIG ──────────────────────────────────────────
TODAY=$(date +%Y-%m-%d)
DAY_NAME=$(date +"%a %b %d")
WDAY=$(date +%u)  # 1=Mon..7=Sun
all_missing=""

check_missing_files() {
  local dir="$1"; local missing=""
  for f in CHANGELOG.md ROADMAP.md BUGS.md FIXES.md; do
    [ ! -f "$dir/$f" ] && missing="$missing •$f"
  done
  echo "$missing"
}

get_git_stats() {
  local dir="$1"
  [ ! -d "$dir/.git" ] && { echo "NOGIT|0|0|"; return; }
  local total=0 fix=0 feat=0 shipped=""
  while IFS='|' read -r sha msg; do
    [ -z "$sha" ] && continue
    total=$((total + 1))
    local lmsg; lmsg=$(echo "$msg" | tr '[:upper:]' '[:lower:]')
    case "$lmsg" in fix:*|bug:*|hotfix:*|patch:*) fix=$((fix + 1)) ;; esac
    case "$lmsg" in feat:*|feature:*|add:*|implement:*) feat=$((feat + 1)) ;; esac
    case "$lmsg" in
      update:*|update\ *|merge:*|merge\ *|wip:*|chore:*|refactor:*|cleanup:*|format:*|bump:*|sync:*) continue ;;
    esac
    local clean="${msg#*: }"; [ "$clean" = "$msg" ] && clean="$msg"
    clean=$(echo "$clean" | sed "s/'//g" | head -c 80)
    [ -z "$clean" ] && continue
    [ -n "$shipped" ] && shipped="$shipped; $clean" || shipped="$clean"
  done < <(cd "$dir" && git log --all --since="${TODAY}T00:00:00" --until="${TODAY}T23:59:59" \
    --format="%H|%s" 2>/dev/null || true)
  echo "$total|$fix|$feat|$shipped"
}

insert_checkin() {
  local app="$1" stats="$2" dir="$3"
  total=$(echo "$stats" | cut -d'|' -f1)
  fixes=$(echo "$stats" | cut -d'|' -f2)
  feats=$(echo "$stats" | cut -d'|' -f3)
  shipped=$(echo "$stats" | cut -d'|' -f4-)

  [ "$total" = "NOGIT" ] && total=0
  [ "$total" -eq 0 ] 2>/dev/null && { echo "  📭 No commits — skipping"; return; }

  echo "  📝 $total commits ($fixes fixes, $feats features)"
  [ -n "$shipped" ] && echo "  → $shipped"

  hours=$(echo "scale=1; r=$total * 0.5; if (r < 1) { 1 } else { r }" | bc -l 2>/dev/null || echo "1.0")

  if [ "$DRY_RUN" = true ]; then
    echo "  (dry-run) Would insert: ${hours}hrs, $fixes fixes"
    return
  fi

  if [ -z "${TURSO_URL:-}" ] || [ -z "${TURSO_AUTH_TOKEN:-}" ]; then
    echo "  ⚠ TURSO_URL/AUTH_TOKEN not set"
    return
  fi

  python3 -c "
import json, urllib.request
turso_url = '${TURSO_URL}'; token = '${TURSO_AUTH_TOKEN}'
bot_token = '${TELEGRAM_BOT_TOKEN:-}'; chat_id = '${TELEGRAM_CHAT_ID:-}'

req = urllib.request.Request(turso_url, data=json.dumps({'statements': [{'q': 'SELECT id FROM apps WHERE name = ?', 'params': ['$app']}]}).encode(), headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'})
resp = json.loads(urllib.request.urlopen(req).read())
rows = resp[0]['results']['rows']
if not rows: print('  ⚠ App $app not found in Turso'); exit(1)
app_id = rows[0][0]

shipped_text = '''${shipped}'''
if not shipped_text.strip(): shipped_text = f'{total} commits'
params = [app_id, '$TODAY', shipped_text[:200], float($hours), int($fixes), int($fixes) + 1, 0, 0]
req = urllib.request.Request(turso_url, data=json.dumps({'statements': [{'q': 'INSERT INTO checkins (app_id, date, shipped, focus_hours, bugs_fixed, bugs_found, user_talks, blocked) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', 'params': params}]}).encode(), headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'})
resp = urllib.request.urlopen(req)
print(f'  ✅ Stored check-in (HTTP {resp.status})')

if bot_token and chat_id:
    confirm = f'✅ *\U0001f916 $app auto check-in* \u2014 $DAY_NAME\\n\u2192 ${hours}hrs | $fixes bugs fixed | shipped: {shipped_text[:100]}'
    tg_req = urllib.request.Request(f'https://api.telegram.org/bot{bot_token}/sendMessage', data=json.dumps({'chat_id': int(chat_id), 'text': confirm, 'parse_mode': 'Markdown'}).encode(), headers={'Content-Type': 'application/json'})
    urllib.request.urlopen(tg_req)
    print('  📨 Telegram confirmation sent')
" 2>&1
}

# ─── MAIN ────────────────────────────────────────────
echo "===== SharperX Auto Check-in — $TODAY ($(date +%A)) ====="
echo ""

if [ "$CI_MODE" = true ]; then
  # ── CI mode: scan actual repo commits, report via Telegram ──
  echo "━━━ SharperX repo (CI mode) ━━━"
  missing=$(check_missing_files "$ROOT")
  [ -n "$missing" ] && echo "  ⚠ Repo missing:$missing" && all_missing="$all_missing\n• SharperX:$missing"

  stats=$(get_git_stats "$ROOT")
  total=$(echo "$stats" | cut -d'|' -f1)
  fixes=$(echo "$stats" | cut -d'|' -f2)
  feats=$(echo "$stats" | cut -d'|' -f3)
  shipped_text=$(echo "$stats" | cut -d'|' -f4-)

  if [ "$total" = "NOGIT" ] || [ "$total" -eq 0 ] 2>/dev/null; then
    echo "  📭 No commits today"
    echo ""
    echo "===== Done ====="
    exit 0
  fi

  echo "  📝 $total commits ($fixes fixes, $feats features)"
  [ -n "$shipped_text" ] && echo "  → $shipped_text"

  if [ "$DRY_RUN" = false ] && [ -n "${TELEGRAM_BOT_TOKEN:-}" ] && [ -n "${TELEGRAM_CHAT_ID:-}" ]; then
    msg="📊 *Daily GitHub Activity*\n\nRepo: minzapps/SharperX\nCommits: $total (fixes: $fixes, features: $feats)\n\n$shipped_text\n\nUse the bot to check-in with which app this was for."
    python3 -c "
import json, urllib.request
msg = '''$msg'''
req = urllib.request.Request('https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage', data=json.dumps({'chat_id': int('${TELEGRAM_CHAT_ID}'), 'text': msg, 'parse_mode': 'Markdown'}).encode(), headers={'Content-Type': 'application/json'})
urllib.request.urlopen(req)
print('  📨 GitHub activity summary sent')
" 2>&1
  fi
else
  # ── Local mode: scan 3 project folders ────────────
  PROJECT_APPS=("labanvang" "shadora" "health-tracker")
  PROJECT_DIRS=(
    "/Users/minz/AI_Apps/Labanvang"
    "/Users/minz/AI_Apps/shadora"
    "/Users/minz/AI_Apps/Health tracker"
  )

  for i in "${!PROJECT_APPS[@]}"; do
    app="${PROJECT_APPS[$i]}"
    dir="${PROJECT_DIRS[$i]}"
    echo "━━━ $app ━━━"
    [ ! -d "$dir" ] && { echo "  ⚠ Not found — skipping"; echo ""; continue; }

    missing=$(check_missing_files "$dir")
    [ -n "$missing" ] && echo "  ⚠ Missing:$missing" && all_missing="$all_missing\n• $app:$missing" || echo "  ✅ All tracking files present"

    stats=$(get_git_stats "$dir")
    insert_checkin "$app" "$stats" "$dir"
    echo ""
  done
fi

# ─── MISSING FILES SUGGESTION ────────────────────────
if [ -n "$all_missing" ] && [ "$DRY_RUN" = false ] && \
   [ -n "${TELEGRAM_BOT_TOKEN:-}" ] && [ -n "${TELEGRAM_CHAT_ID:-}" ]; then

  msg="⚠️ *Tracking files missing*\n\nSome projects lack changelog/bug tracking:$all_missing\n\nConsider creating:\n• CHANGELOG.md — notable changes\n• ROADMAP.md — upcoming priorities\n• BUGS.md — known bugs\n• FIXES.md — bugs fixed"

  python3 -c "
import json, urllib.request
msg = '''$msg'''
req = urllib.request.Request('https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage', data=json.dumps({'chat_id': int('${TELEGRAM_CHAT_ID}'), 'text': msg, 'parse_mode': 'Markdown'}).encode(), headers={'Content-Type': 'application/json'})
urllib.request.urlopen(req)
print('📨 Sent missing-files suggestion to Telegram')
" 2>&1
fi

echo ""
echo "===== Done ====="
