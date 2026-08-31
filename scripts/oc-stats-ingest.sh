#!/bin/bash
# AI Stats Ingest — runs tokscale + ccusage, posts to SharperX Worker.
# Sources: OpenCode, Claude Code, Claude Desktop
# Schedule: daily via launchd (com.sharperx.ocstats.plist)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [ -f "$ROOT/.env" ]; then
  set -a; source "$ROOT/.env"; set +a
fi

TODAY=$(date +%Y-%m-%d)
WORKER_URL="${OC_STATS_WORKER_URL:-https://sharperx-oc-stats.minza.workers.dev}"

echo "[ai-stats] $(date) — collecting stats for $TODAY"

# ── Helper: ingest a single source ──
ingest_source() {
  local url="$1" api_key="$2" date="$3" source="$4" models_json="$5"
  local payload
  payload=$(DATE="$date" SOURCE="$source" MODELS="$models_json" python3 -c '
import json, os
daily = json.loads(os.environ["MODELS"])
print(json.dumps({"date": os.environ["DATE"], "source": os.environ["SOURCE"], "daily_models": daily}))
')
  curl -s -X POST "$url/ingest" \
    -H "Content-Type: application/json" \
    -H "X-API-Key: $api_key" \
    -d "$payload"
}

# ═══════════════════════════════════════
# 1. OpenCode (via tokscale)
# ═══════════════════════════════════════
OC_JSON=$(tokscale models --json --client opencode --today --hide-zero 2>/dev/null || echo '{}')
OC_RESP=$(ingest_source "$WORKER_URL" "$OC_STATS_API_KEY" "$TODAY" "opencode" "$OC_JSON")
OC_COST=$(echo "$OC_RESP" | python3 -c "import json,sys; print(json.load(sys.stdin).get('cost',0))" 2>/dev/null || echo "0")
OC_TOKENS=$(echo "$OC_RESP" | python3 -c "import json,sys; print(json.load(sys.stdin).get('tokens',0))" 2>/dev/null || echo "0")
OC_MODELS=$(echo "$OC_RESP" | python3 -c "import json,sys; print(json.load(sys.stdin).get('model_count',0))" 2>/dev/null || echo "0")
OC_TOP=$(echo "$OC_RESP" | python3 -c "import json,sys; print(json.dumps(json.load(sys.stdin).get('top_models',[])))" 2>/dev/null || echo "[]")
echo "[ai-stats] ✅ OpenCode: $OC_MODELS models, $OC_TOKENS tokens, \$$OC_COST"

# ═══════════════════════════════════════
# 2. Claude Code (via ccusage)
# ═══════════════════════════════════════
CLAUDE_JSON=$(ccusage claude daily --json 2>/dev/null | TODAY="$TODAY" python3 -c "
import json,sys,os
d = json.load(sys.stdin)
today_str = os.environ['TODAY']
daily = d.get('daily', [])
today = [day for day in daily if day.get('date') == today_str]
if not today:
    print(json.dumps({'entries': []}))
    sys.exit()
day = today[0]
entries = []
for mb in day.get('modelBreakdowns', []):
    entries.append({
        'model': mb.get('modelName', '?'),
        'input': mb.get('inputTokens', 0),
        'output': mb.get('outputTokens', 0),
        'cacheRead': mb.get('cacheReadTokens', 0),
        'cacheWrite': mb.get('cacheCreationTokens', 0),
        'cost': mb.get('cost', 0),
        'messageCount': 0
    })
print(json.dumps({'entries': entries}))
" 2>/dev/null || echo '{"entries":[]}')

CLAUDE_RESP=$(ingest_source "$WORKER_URL" "$OC_STATS_API_KEY" "$TODAY" "claude-code" "$CLAUDE_JSON")
CLAUDE_COST=$(echo "$CLAUDE_RESP" | python3 -c "import json,sys; print(json.load(sys.stdin).get('cost',0))" 2>/dev/null || echo "0")
CLAUDE_TOKENS=$(echo "$CLAUDE_RESP" | python3 -c "import json,sys; print(json.load(sys.stdin).get('tokens',0))" 2>/dev/null || echo "0")
CLAUDE_MODELS=$(echo "$CLAUDE_RESP" | python3 -c "import json,sys; print(json.load(sys.stdin).get('model_count',0))" 2>/dev/null || echo "0")
CLAUDE_TOP=$(echo "$CLAUDE_RESP" | python3 -c "import json,sys; print(json.dumps(json.load(sys.stdin).get('top_models',[])))" 2>/dev/null || echo "[]")
echo "[ai-stats] ✅ Claude Code: $CLAUDE_MODELS models, $CLAUDE_TOKENS tokens, \$$CLAUDE_COST"

# ═══════════════════════════════════════
# 3. Claude Desktop (buddy-tokens.json)
# ═══════════════════════════════════════
DESKTOP_JSON=$(TODAY="$TODAY" python3 -c "
import json, os
bt = os.path.expanduser('~/Library/Application Support/Claude/buddy-tokens.json')
today_str = os.environ['TODAY']
try:
    with open(bt) as f:
        data = json.load(f)
    td = data.get('tokens-today', {})
    if td.get('date') == today_str:
        tokens = td.get('tokens', 0)
        print(json.dumps({'entries': [{'model': 'claude-desktop', 'input': tokens, 'output': 0, 'cacheRead': 0, 'cacheWrite': 0, 'cost': 0, 'messageCount': 0}]}))
    else:
        print(json.dumps({'entries': []}))
except:
    print(json.dumps({'entries': []}))
" 2>/dev/null || echo '{"entries":[]}')

DESKTOP_RESP=$(ingest_source "$WORKER_URL" "$OC_STATS_API_KEY" "$TODAY" "claude-desktop" "$DESKTOP_JSON")
DESKTOP_COST=$(echo "$DESKTOP_RESP" | python3 -c "import json,sys; print(json.load(sys.stdin).get('cost',0))" 2>/dev/null || echo "0")
DESKTOP_TOKENS=$(echo "$DESKTOP_RESP" | python3 -c "import json,sys; print(json.load(sys.stdin).get('tokens',0))" 2>/dev/null || echo "0")
DESKTOP_MODELS=$(echo "$DESKTOP_RESP" | python3 -c "import json,sys; print(json.load(sys.stdin).get('model_count',0))" 2>/dev/null || echo "0")
echo "[ai-stats] ✅ Claude Desktop: $DESKTOP_MODELS models, $DESKTOP_TOKENS tokens, \$$DESKTOP_COST"

# ═══════════════════════════════════════
# 4. Codex CLI (via tokscale)
# ═══════════════════════════════════════
CODEX_JSON=$(tokscale models --json --client codex --today --hide-zero 2>/dev/null || echo '{}')
CODEX_RESP=$(ingest_source "$WORKER_URL" "$OC_STATS_API_KEY" "$TODAY" "codex" "$CODEX_JSON")
CODEX_COST=$(echo "$CODEX_RESP" | python3 -c "import json,sys; print(json.load(sys.stdin).get('cost',0))" 2>/dev/null || echo "0")
CODEX_TOKENS=$(echo "$CODEX_RESP" | python3 -c "import json,sys; print(json.load(sys.stdin).get('tokens',0))" 2>/dev/null || echo "0")
CODEX_MODELS=$(echo "$CODEX_RESP" | python3 -c "import json,sys; print(json.load(sys.stdin).get('model_count',0))" 2>/dev/null || echo "0")
CODEX_TOP=$(echo "$CODEX_RESP" | python3 -c "import json,sys; print(json.dumps(json.load(sys.stdin).get('top_models',[])))" 2>/dev/null || echo "[]")
echo "[ai-stats] ✅ Codex CLI: $CODEX_MODELS models, $CODEX_TOKENS tokens, \$$CODEX_COST"

# ═══════════════════════════════════════
# 5. Telegram notification
# ═══════════════════════════════════════
if [ -n "${TELEGRAM_BOT_TOKEN:-}" ] && [ -n "${TELEGRAM_CHAT_ID:-}" ]; then
  TELEGRAM_MSG=$(OC_COST="$OC_COST" OC_TOKENS="$OC_TOKENS" OC_MODELS="$OC_MODELS" OC_TOP="$OC_TOP" \
    CLAUDE_COST="$CLAUDE_COST" CLAUDE_TOKENS="$CLAUDE_TOKENS" CLAUDE_MODELS="$CLAUDE_MODELS" CLAUDE_TOP="$CLAUDE_TOP" \
    DESKTOP_COST="$DESKTOP_COST" DESKTOP_TOKENS="$DESKTOP_TOKENS" DESKTOP_MODELS="$DESKTOP_MODELS" \
    CODEX_COST="$CODEX_COST" CODEX_TOKENS="$CODEX_TOKENS" CODEX_MODELS="$CODEX_MODELS" CODEX_TOP="$CODEX_TOP" \
    TODAY="$TODAY" python3 -c "
import json, os

def fmt(n):
    n = float(n)
    if n >= 1000000: return str(round(n/1000000, 1)) + 'M'
    if n >= 1000: return str(round(n/1000, 1)) + 'K'
    return str(int(n))

def fmt_cost(n):
    return '\$' + str(round(float(n), 2))

def model_lines(top_json, max_n=5):
    top = json.loads(top_json)
    lines = []
    for m in top[:max_n]:
        name = m.get('model', '?').split('/')[-1][:22]
        t = m.get('total', 0)
        c = m.get('cost', 0)
        lines.append('  * ' + name + ' — ' + fmt(t) + ' (' + fmt_cost(c) + ')')
    return '\n'.join(lines)

oc_cost = float(os.environ['OC_COST'])
oc_tokens = float(os.environ['OC_TOKENS'])
oc_models = int(os.environ['OC_MODELS'])
cl_cost = float(os.environ['CLAUDE_COST'])
cl_tokens = float(os.environ['CLAUDE_TOKENS'])
cl_models = int(os.environ['CLAUDE_MODELS'])
dt_tokens = float(os.environ['DESKTOP_TOKENS'])
dt_models = int(os.environ['DESKTOP_MODELS'])
cx_cost = float(os.environ['CODEX_COST'])
cx_tokens = float(os.environ['CODEX_TOKENS'])
cx_models = int(os.environ['CODEX_MODELS'])

total_cost = oc_cost + cl_cost + cx_cost
total_tokens = oc_tokens + cl_tokens + dt_tokens + cx_tokens

sections = []
if oc_models > 0:
    sections.append('\U0001f5a5 *OpenCode* — ' + fmt(oc_tokens) + ' tokens (' + fmt_cost(oc_cost) + ')')
    ml = model_lines(os.environ['OC_TOP'])
    if ml: sections.append(ml)

if cl_models > 0:
    sections.append('\U0001f916 *Claude Code* — ' + fmt(cl_tokens) + ' tokens (' + fmt_cost(cl_cost) + ')')
    ml = model_lines(os.environ['CLAUDE_TOP'])
    if ml: sections.append(ml)

if dt_models > 0:
    sections.append('\U0001f5a5 *Claude Desktop* — ' + fmt(dt_tokens) + ' tokens')

if cx_models > 0:
    sections.append('\U0001f4a1 *Codex CLI* — ' + fmt(cx_tokens) + ' tokens (' + fmt_cost(cx_cost) + ')')
    ml = model_lines(os.environ['CODEX_TOP'])
    if ml: sections.append(ml)

today = os.environ['TODAY']
header = '\U0001f916 *AI Stats — ' + today + '*\n' + fmt(total_tokens) + ' tokens | ' + fmt_cost(total_cost)
body = '\n\n'.join(sections) if sections else 'No usage today'
print(header + '\n\n' + body + '\n\n\U0001f4ca https://sharperx.com/models')
")

  curl -s -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
    -d "chat_id=${TELEGRAM_CHAT_ID}&text=${TELEGRAM_MSG}&parse_mode=Markdown" > /dev/null 2>&1
  echo "[ai-stats] 📨 Telegram sent"
fi

echo "[ai-stats] done"
