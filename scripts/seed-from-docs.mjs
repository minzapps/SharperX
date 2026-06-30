#!/usr/bin/env node
/**
 * Parse docs/*.md files → seed changelog_entries for all 4 apps.
 * Usage: node scripts/seed-from-docs.js
 * Expects .env in project root with TURSO_URL + tursoauthtoken
 */
import { readFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

function loadEnv() {
  const content = readFileSync(join(ROOT, '.env'), 'utf-8');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    process.env[trimmed.slice(0, eq)] = trimmed.slice(eq + 1);
  }
}

async function queryTurso(sql, params = []) {
  const url = process.env.TURSO_URL;
  const token = process.env.tursoauthtoken;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ statements: [{ q: sql, params }] })
  });
  const data = await resp.json();
  const result = Array.isArray(data) ? data[0] : data;
  if (result.error) throw new Error(result.error.message || JSON.stringify(result.error));
  const cols = result.results?.columns || [];
  const rows = result.results?.rows || [];
  return rows.map(r => { const obj = {}; cols.forEach((col, i) => { obj[col] = r[i] ?? null; }); return obj; });
}

const APP_KEYWORDS = {
  'sharperx': ['sharperx', 'tracker', 'dashboard', 'bot', 'telegram', 'cron', 'worker', 'wrangler', 'turso', 'libsql', 'vercel', 'vite', 'react', 'recharts', 'resend', 'github api', 'changelog', 'check-in', 'checkin', 'daily ping', 'weekly report', 'webhook', 'migration', 'schema', 'env', 'deploy'],
  'labanvang': ['labanvang', 'labanvang'],
  'shadora': ['shadora'],
  'health-tracker': ['health-tracker', 'health tracker', 'health'],
};

function detectApp(line, apps) {
  const lower = line.toLowerCase();
  for (const [appName, keywords] of Object.entries(APP_KEYWORDS)) {
    for (const kw of keywords) {
      if (lower.includes(kw)) return appName;
    }
  }
  return 'sharperx';
}

function isEntryLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('#')) return false;
  if (trimmed.startsWith('---')) return false;
  if (trimmed.startsWith('```')) return false;
  if (/^\d+\.\s/.test(trimmed)) return true;
  if (/^[-*]\s/.test(trimmed)) return true;
  if (/^[\[\(]/.test(trimmed) && /[\]\)]/.test(trimmed)) return true;
  if (trimmed.startsWith('□')) return true;
  return false;
}

function cleanLine(line) {
  return line.trim()
    .replace(/^[-*\d]+\.?\s*/, '')
    .replace(/^\[[ x]\]\s*/, '')
    .replace(/^□\s*/, '')
    .replace(/`/g, '')
    .trim();
}

function parseDocs() {
  const docsDir = join(ROOT, 'docs');
  const files = readdirSync(docsDir).filter(f => f.endsWith('.md'));
  const entries = [];
  const seen = new Set();

  for (const file of files) {
    const content = readFileSync(join(docsDir, file), 'utf-8');
    const lines = content.split('\n');

    for (const line of lines) {
      if (!isEntryLine(line)) continue;
      const cleaned = cleanLine(line);
      if (!cleaned || cleaned.length < 5) continue;
      if (seen.has(cleaned)) continue;
      seen.add(cleaned);

      const appName = detectApp(cleaned);
      const type = /fix|bug|hotfix|resolve/i.test(cleaned) ? 'fixed' : 'added';
      entries.push({ appName, type, description: cleaned });
    }
  }

  return entries;
}

async function main() {
  loadEnv();
  if (!process.env.TURSO_URL || !process.env.tursoauthtoken) {
    console.error('Missing TURSO_URL or tursoauthtoken in .env');
    process.exit(1);
  }

  // Get all apps from DB
  const apps = await queryTurso('SELECT id, name FROM apps', []);
  const appMap = {};
  for (const a of apps) appMap[a.name] = a.id;

  console.log(`Found ${apps.length} apps: ${apps.map(a => a.name).join(', ')}`);
  if (!appMap['sharperx']) {
    console.log('sharperx app not found. Run db/seed-sharperx.sql first.');
    process.exit(1);
  }

  const entries = parseDocs();
  console.log(`Extracted ${entries.length} entries from docs/`);

  // Check existing entries to avoid duplicates
  const existing = await queryTurso('SELECT DISTINCT description FROM changelog_entries', []);
  const existingDescs = new Set(existing.map(e => e.description));

  let inserted = 0;
  let skipped = 0;
  const batchSize = 25;

  for (let i = 0; i < entries.length; i += batchSize) {
    const batch = entries.slice(i, i + batchSize).filter(e => !existingDescs.has(e.description));
    if (batch.length === 0) { skipped += entries.slice(i, i + batchSize).length; continue; }

    const placeholders = batch.map(() => '(?, ?, ?, ?)').join(', ');
    const params = [];
    for (const e of batch) {
      const appId = appMap[e.appName];
      if (!appId) { skipped++; continue; }
      params.push(appId, '2025-06-28', e.type, e.description);
    }
    if (params.length === 0) continue;

    try {
      await queryTurso(
        `INSERT INTO changelog_entries (app_id, date, type, description) VALUES ${placeholders}`,
        params
      );
      inserted += batch.length;
    } catch (err) {
      console.error(`Batch insert error: ${err.message}`);
      skipped += batch.length;
    }
  }

  console.log(`Done. Inserted ${inserted}, skipped ${skipped} (${entries.length} total from docs)`);
}

main().catch(err => { console.error(err); process.exit(1); });
