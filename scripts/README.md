# SharperX Scripts

## aw-bridge — Local ActivityWatch → SharperX

Pulls yesterday's window activity from local ActivityWatch and POSTs to the SharperX AW ingest worker.

### Prerequisites

- ActivityWatch running locally (default port 5600)
- SharperX aw-ingest worker deployed
- Node.js >= 18 (for native fetch)

### Setup

```bash
# 1. Set env vars in .env (project root)
echo "SHARPERX_URL=https://sharperx-ingest.minza.workers.dev/api/aw-ingest" >> .env
echo "AW_INGEST_SECRET=<same-as-worker-secret>" >> .env
```

### Manual Test

```bash
node scripts/aw-bridge.js
```

### Crontab (daily at 1AM)

```bash
crontab -e
```

Add:

```
0 1 * * * cd /Users/minz/AI_Apps/SharperX && /usr/bin/env node scripts/aw-bridge.js >> /tmp/aw-bridge.log 2>&1
```

Check logs:

```bash
tail -f /tmp/aw-bridge.log
```
