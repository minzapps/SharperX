#!/usr/bin/env node
// Pulls yesterday's data from AW, sends to SharperX
// Run via cron: 0 9 * * * /usr/local/bin/node /path/to/aw-bridge.js

function log(msg) {
  console.log(`${new Date().toISOString()} ${msg}`);
}

import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
try {
  const envContent = readFileSync(join(__dirname, '.env'), 'utf-8');
  for (const line of envContent.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    process.env[trimmed.slice(0, eq)] = trimmed.slice(eq + 1);
  }
} catch (err) {
  log(`env load error: ${err.message}`);
}

const SHARPERX_URL = process.env.SHARPERX_URL;
const AW_INGEST_SECRET = process.env.AW_INGEST_SECRET;
const AW_URL = 'http://localhost:5600';

async function main() {
  const target = process.argv[2] ? new Date(process.argv[2]) : new Date(Date.now() - 86400000);
  const dateStr = target.toISOString().split('T')[0];
  log(`starting bridge for ${dateStr}`);

  const bucketsRes = await fetch(`${AW_URL}/api/0/buckets/`);
  const buckets = await bucketsRes.json();
  const windowBucket = Object.keys(buckets).find(b => b.startsWith('aw-watcher-window'));

  if (!windowBucket) {
    console.error('No aw-watcher-window bucket found');
    process.exit(1);
  }

  const start = `${dateStr}T00:00:00`;
  const end = `${dateStr}T23:59:59`;
  const eventsUrl = `${AW_URL}/api/0/buckets/${windowBucket}/events?start=${start}&end=${end}`;
  const eventsRes = await fetch(eventsUrl);
  const rawEvents = await eventsRes.json();

  const events = rawEvents.map(e => ({
    app: e.data.app,
    title: e.data.title,
    duration_secs: e.duration,
    timestamp: e.timestamp
  }));

  log(`sending ${events.length} events for ${dateStr}`);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000);

  const res = await fetch(SHARPERX_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': AW_INGEST_SECRET
    },
    body: JSON.stringify({ date: dateStr, events }),
    signal: controller.signal
  });
  clearTimeout(timeout);

  if (!res.ok) {
    console.error('Upload failed:', await res.text());
    process.exit(1);
  }

  log(`done: ${JSON.stringify(await res.json())}`);
}

main().catch(err => {
  console.error(`${new Date().toISOString()} bridge error: ${err.message}`);
  process.exit(1);
});
