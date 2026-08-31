/**
 * Ingest Worker — SharperX V2 (Merged: Telegram webhook + AW ingest)
 * Routes: POST /api/aw-ingest → AW data ingest
 *         POST /* → Telegram webhook
 */

import { parseCheckin, formatConfirmation, formatHelp } from './parse.js';
import { getDayMetrics, calcDelta } from '../lib/compare.js';
import { triangulate } from '../lib/triangulation.js';
import { categorize } from '../lib/aw-mapping.js';

const APP_NAMES = ['shadora', 'goldradar'];
const APP_MAP = { 1: 'shadora', 2: 'goldradar' };
const APP_EMOJIS = { shadora: '\u{1F311}', goldradar: '\u{1F7E1}' };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/aw-ingest') {
      return handleAwIngest(request, env);
    }
    return handleTelegram(request, env);
  }
};

// ─── TELEGRAM WEBHOOK ──────────────────────

async function handleTelegram(request, env) {
  try {
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
    const body = await request.json();
    const message = body?.message;
    if (!message || !message.text) return new Response('OK', { status: 200 });
    const chatId = message.chat.id;
    const text = message.text.trim();
    if (String(chatId) !== String(env.TELEGRAM_CHAT_ID)) return new Response('OK', { status: 200 });

    const today = new Date().toISOString().split('T')[0];
    if (await tryMorningFlow(chatId, text, today, env)) return new Response('OK', { status: 200 });
    if (await tryEveningConfirm(chatId, text, today, env)) return new Response('OK', { status: 200 });
    await handleManualCheckin(chatId, text, env);
    return new Response('OK', { status: 200 });
  } catch (err) {
    console.error(`${new Date().toISOString()} telegram error: ${err.message}`);
    return new Response('OK', { status: 200 });
  }
}

async function tryMorningFlow(chatId, text, today, env) {
  const { rows: goalsToday } = await queryTurso(env,
    'SELECT app_id FROM daily_goals WHERE date = ?', [today]);
  const goalAppIds = new Set(goalsToday.map(g => g.app_id));
  const { rows: apps } = await queryTurso(env, 'SELECT id, name FROM apps', []);
  const unsetApps = apps.filter(a => !goalAppIds.has(a.id));
  if (unsetApps.length === 0) return false;

  async function getUrgency(appName) {
    const parts = [];
    try {
      const { rows: lastCommit } = await queryTurso(env,
        'SELECT committed_at FROM commits c JOIN apps a ON c.app_id = a.id WHERE a.name = ? ORDER BY committed_at DESC LIMIT 1', [appName]);
      let daysSince = 'N/A';
      if (lastCommit.length > 0) {
        daysSince = String(Math.floor((Date.now() - new Date(lastCommit[0].committed_at).getTime()) / 86400000));
      }
      const { rows: openBugs } = await queryTurso(env,
        'SELECT COUNT(*) as cnt FROM bug_entries WHERE app_id = (SELECT id FROM apps WHERE name = ?) AND status = ?', [appName, 'open']);
      const bugCount = openBugs[0]?.cnt || 0;
      const { rows: blocked } = await queryTurso(env,
        'SELECT COUNT(*) as cnt FROM github_issues WHERE app_id = (SELECT id FROM apps WHERE name = ?) AND label = ? AND status = ?', [appName, 'blocked', 'open']);
      const blockedCount = blocked[0]?.cnt || 0;
      if (bugCount > 0) parts.push(bugCount + ' bugs \u{1F6A8}');
      if (blockedCount > 0) parts.push(blockedCount + ' blocked \u{26D4}');
      if (daysSince !== '0' && daysSince !== 'N/A') parts.push('no commits ' + daysSince + 'd \u{26A0}');
      else if (daysSince === '0') parts.push('committed today \u{2705}');
    } catch (_) {}
    return parts.length > 0 ? ' \u2014 ' + parts.join(' | ') : '';
  }

  const selMatch = text.match(/^(\d(?:,\d)*|all|rest)$/i);
  if (selMatch) {
    const selected = selMatch[1].toLowerCase();
    if (selected === 'all') {
      const lines = ['Got it! Goals for today:', ''];
      for (const a of unsetApps) {
        lines.push(`${APP_EMOJIS[a.name] || ''} *${a.name}*${await getUrgency(a.name)}`);
        lines.push(`Reply: \`${a.name}: [your goal]\``);
        lines.push('');
      }
      await sendTelegram(chatId, lines.join('\n'), env);
      return true;
    }
    if (selected === 'rest') {
      await sendTelegram(chatId, 'Rest day! \u{1F634} See you tomorrow.', env);
      return true;
    }
    const nums = selected.split(',').map(Number).filter(n => APP_MAP[n]);
    const selectedApps = nums.map(n => APP_MAP[n]).filter(s => unsetApps.some(u => u.name === s));
    if (selectedApps.length === 0) return false;
    const lines = ['Got it! Goals for today:', ''];
    for (const a of selectedApps) {
      lines.push(`${APP_EMOJIS[a] || ''} *${a}*${await getUrgency(a)}`);
      lines.push(`Reply: \`${a}: [your goal]\``);
      lines.push('');
    }
    await sendTelegram(chatId, lines.join('\n'), env);
    return true;
  }

  const goalLines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const goalPairs = [];
  for (const line of goalLines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const val = line.slice(colonIdx + 1).trim();
    if (unsetApps.some(a => a.name === key) && val) goalPairs.push({ name: key, goal: val });
  }
  if (goalPairs.length > 0) {
    for (const gp of goalPairs) {
      const app = apps.find(a => a.name === gp.name);
      if (!app) continue;
      await queryTurso(env, 'INSERT INTO daily_goals (app_id, date, goal) VALUES (?, ?, ?)', [app.id, today, gp.goal]);
    }
    const lines = ['Locked \u{1F4AA}', ''];
    for (const gp of goalPairs) lines.push(`${APP_EMOJIS[gp.name] || ''} *${gp.name}* \u{2192} ${gp.goal}`);
    lines.push('', 'Check-in at 9PM.');
    await sendTelegram(chatId, lines.join('\n'), env);
    return true;
  }
  return false;
}

async function tryEveningConfirm(chatId, text, today, env) {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const fields = {};
  for (const line of lines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    fields[line.slice(0, colonIdx).trim().toLowerCase()] = line.slice(colonIdx + 1).trim();
  }
  const hasHours = Object.keys(fields).some(k => k.endsWith('hours'));
  const hasGoalCheck = Object.keys(fields).some(k => k === 'goal_achieved');
  if (!hasHours && !hasGoalCheck) return false;

  const { rows: apps } = await queryTurso(env, 'SELECT id, name, display_name FROM apps', []);
  const results = [];

  for (const app of apps) {
    const hoursKey = Object.keys(fields).find(k => k.startsWith(app.name) && k.endsWith('hours'));
    const noteKey = Object.keys(fields).find(k => k.startsWith(app.name) && (k.endsWith('note') || k.endsWith('_note')));
    const goalAchieved = fields.goal_achieved || fields[`${app.name}_achieved`];
    if (!hoursKey && !goalAchieved) continue;

    const hours = hoursKey ? parseFloat(fields[hoursKey]) || null : null;
    const note = noteKey ? fields[noteKey] : '';
    const { rows: existing } = await queryTurso(env, 'SELECT id FROM checkins WHERE app_id = ? AND date = ?', [app.id, today]);

    if (existing.length > 0) {
      const updates = []; const params = [];
      if (hours !== null) { updates.push('hours_corrected = ?'); params.push(hours); }
      if (note) { updates.push('talk_note = ?'); params.push(note); }
      if (goalAchieved === 'yes' || goalAchieved === 'no') { updates.push('goal_achieved = ?'); params.push(goalAchieved === 'yes' ? 1 : 0); }
      if (updates.length > 0) { params.push(app.id, today); await queryTurso(env, `UPDATE checkins SET ${updates.join(', ')} WHERE app_id = ? AND date = ?`, params); }
    } else {
      await queryTurso(env, `INSERT INTO checkins (app_id, date, focus_hours, talk_note, goal_achieved, auto_hours_est, hours_corrected) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [app.id, today, hours || 0, note, goalAchieved === 'yes' ? 1 : 0, null, hours]);
    }
    await upsertStreak(app.id, today, env);
    const ga = goalAchieved ? (goalAchieved === 'yes' ? '\u{2705}' : '\u{274C}') : '';
    const { rows: featCount } = await queryTurso(env, "SELECT COUNT(*) as cnt FROM changelog_entries WHERE app_id = ? AND type = 'added' AND date = ?", [app.id, today]);
    results.push(`${APP_EMOJIS[app.name] || ''} *${app.display_name}*: ${hours || '?'}hrs${featCount[0]?.cnt > 0 ? ` | ${featCount[0].cnt} feat` : ''} ${ga}`);
  }

  if (results.length > 0) {
    results.unshift('\u{2705} *Logged!*');
    results.push('');
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
    for (const app of apps) {
      if (!results.some(r => r.includes(app.display_name))) continue;
      try {
        const [yToday, yYesterday] = await Promise.all([
          getDayMetrics(env.TURSO_URL, env.tursoauthtoken, app.id, today),
          getDayMetrics(env.TURSO_URL, env.tursoauthtoken, app.id, yesterday)
        ]);
        const delta = calcDelta(yToday, yYesterday);
        const parts = [];
        if (delta.hours_trend !== 'flat') parts.push(`hours ${delta.hours_delta > 0 ? '+' : ''}${delta.hours_delta}%`);
        if (delta.commits_trend !== 'flat') parts.push(`commits ${delta.commits_delta > 0 ? '+' : ''}${delta.commits_delta}%`);
        if (delta.features_shipped_trend !== 'flat') parts.push(`features ${delta.features_shipped_delta > 0 ? '+' : ''}${delta.features_shipped_delta}%`);
        if (yToday.features_shipped > 0) {
          const { rows: topFeat } = await queryTurso(env, "SELECT description FROM changelog_entries WHERE app_id = ? AND type = 'added' AND date = ? ORDER BY date DESC LIMIT 5", [app.id, today]);
          if (topFeat.length > 0) parts.push(`\u{1F4A1} ${topFeat.map(f => f.description).join(', ')}`);
        }
        if (parts.length > 0) results.push(`${APP_EMOJIS[app.name] || ''} vs yesterday: ${parts.join(', ')}`);
      } catch (_) {}
    }
    const awSummary = await formatAwSummary(env, today);
    if (awSummary) results.push('', awSummary);
    try {
      const { rows: awRow } = await queryTurso(env, 'SELECT * FROM aw_daily_summary WHERE date = ?', [today]);
      if (awRow.length > 0) {
        const { rows: commitCount } = await queryTurso(env, "SELECT COUNT(*) as cnt FROM commits WHERE date(committed_at) = ?", [today]);
        const { rows: totalHours } = await queryTurso(env, "SELECT COALESCE(SUM(hours_corrected), 0) as hrs FROM checkins WHERE date = ?", [today]);
        const insights = triangulate(awRow[0], { count: parseInt(commitCount[0]?.cnt) || 0 }, { hours_reported: parseFloat(totalHours[0]?.hrs) || 0 });
        if (insights.length > 0) results.push(insights[0].message);
      }
    } catch (_) {}
    try {
      const { rows: flags } = await queryTurso(env, "SELECT flag_text, severity FROM blindspot_flags WHERE date = ? ORDER BY CASE severity WHEN 'critical' THEN 0 WHEN 'warning' THEN 1 WHEN 'info' THEN 2 ELSE 3 END LIMIT 1", [today]);
      if (flags.length > 0) results.push(flags[0].flag_text);
    } catch (_) {}
    await sendTelegram(chatId, results.join('\n'), env);
    return true;
  }
  return false;
}

async function formatAwSummary(env, today) {
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  const { rows: todayRows } = await queryTurso(env, 'SELECT * FROM aw_daily_summary WHERE date = ?', [today]);
  if (todayRows.length === 0) return '\u{1F4CA} AW data syncs at 1AM';
  const t = todayRows[0];
  const lines = ['', '\u{1F4CA} AW today:'];
  lines.push(`\u{2192} Projects: ${(t.project_mins / 60).toFixed(1)}hrs (${Math.round(t.digital_focus_ratio * 100)}% focus)`);
  if (t.distraction_mins > 60) lines.push(`\u{2192} Distraction: ${(t.distraction_mins / 60).toFixed(1)}hrs \u{26A0}\u{FE0F}`);
  lines.push(`\u{2192} Effective: ${t.effective_hours.toFixed(1)}hrs`);
  if (t.ai_assist_mins > 0) lines.push(`\u{2192} AI assist: ${(t.ai_assist_mins / 60).toFixed(1)}hrs`);
  const { rows: yesterdayRows } = await queryTurso(env, 'SELECT * FROM aw_daily_summary WHERE date = ?', [yesterday]);
  if (yesterdayRows.length > 0) {
    const y = yesterdayRows[0];
    const ptDiff = Math.round(t.digital_focus_ratio * 100) - Math.round(y.digital_focus_ratio * 100);
    lines.push(`vs Yesterday: focus ${Math.round(t.digital_focus_ratio * 100)}% vs ${Math.round(y.digital_focus_ratio * 100)}% (${ptDiff >= 0 ? '+' : ''}${ptDiff}pt ${ptDiff >= 0 ? '\u{1F4C8}' : '\u{1F4C9}'})`);
  }
  return lines.join('\n');
}

async function upsertStreak(appId, today, env) {
  const { rows: existing } = await queryTurso(env, 'SELECT current_streak, longest_streak, last_checkin_date FROM streak WHERE app_id = ?', [appId]);
  if (existing.length > 0) {
    const s = existing[0];
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
    const newStreak = s.last_checkin_date === yesterday ? (s.current_streak || 0) + 1 : 1;
    await queryTurso(env, 'UPDATE streak SET current_streak = ?, longest_streak = ?, last_checkin_date = ? WHERE app_id = ?',
      [newStreak, Math.max(newStreak, s.longest_streak || 0), today, appId]);
  } else {
    await queryTurso(env, 'INSERT INTO streak (app_id, current_streak, longest_streak, last_checkin_date) VALUES (?, 1, 1, ?)', [appId, today]);
  }
}

async function handleManualCheckin(chatId, text, env) {
  const parsed = parseCheckin(text);
  if (!parsed) {
    await sendTelegram(chatId, formatHelp(), env);
    return;
  }
  const { rows: apps } = await queryTurso(env, 'SELECT id, name, display_name, color FROM apps WHERE LOWER(name) = ?', [parsed.app.toLowerCase()]);
  if (apps.length === 0) {
    await sendTelegram(chatId, `\u{274C} Unknown app "${parsed.app}". Try: shadora, goldradar`, env);
    return;
  }
  const app = apps[0];
  const today = new Date().toISOString().split('T')[0];
  await queryTurso(env, `INSERT INTO checkins (app_id, date, shipped, focus_hours, bugs_fixed, bugs_found, user_talks, blocked, blocked_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [app.id, today, parsed.shipped, parsed.hours, parsed.bugs_fixed, parsed.bugs_found, parsed.talks, parsed.blocked ? 1 : 0, parsed.blocked_reason || '']);
  await upsertStreak(app.id, today, env);
  await sendTelegram(chatId, formatConfirmation(app, parsed, env.DASHBOARD_URL), env);
}

async function sendTelegram(chatId, text, env) {
  const url = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`;
  await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: Number(chatId), text, parse_mode: 'Markdown' })
  });
}

// ─── AW INGEST ─────────────────────────────────

async function handleAwIngest(request, env) {
  if (request.headers.get('X-API-Key') !== env.AW_INGEST_SECRET) return new Response('Unauthorized', { status: 401 });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const { date, events } = await request.json();
  const { rows: apps } = await queryTurso(env, 'SELECT id, name FROM apps');
  const appIdByName = Object.fromEntries(apps.map(a => [a.name, a.id]));

  await queryTurso(env, 'DELETE FROM aw_sessions WHERE date = ?', [date]);
  await queryTurso(env, 'DELETE FROM aw_daily_summary WHERE date = ?', [date]);
  await queryTurso(env, 'DELETE FROM aw_project_daily WHERE date = ?', [date]);

  const sessionRows = [];
  for (const evt of events) {
    const { category, project } = categorize(evt.app, evt.title);
    if (category === 'ignored') continue;
    sessionRows.push([date, project ? appIdByName[project] : null, evt.app, evt.title, category, evt.duration_secs / 60, evt.timestamp]);
  }

  if (sessionRows.length > 0) {
    const placeholders = sessionRows.map(() => '(?, ?, ?, ?, ?, ?, ?)').join(', ');
    await queryTurso(env, `INSERT INTO aw_sessions (date, app_id, app_name, window_title, category, duration_mins, started_at) VALUES ${placeholders}`, sessionRows.flat());
  }

  await computeDailySummary(env, date);
  await computeProjectDaily(env, date);

  return Response.json({ ok: true, events_count: sessionRows.length, ignored: events.length - sessionRows.length });
}

async function computeDailySummary(env, date) {
  const { rows } = await queryTurso(env, 'SELECT category, SUM(duration_mins) as mins FROM aw_sessions WHERE date = ? GROUP BY category', [date]);
  const minsByCategory = Object.fromEntries(rows.map(r => [r.category, r.mins]));
  const total = Object.values(minsByCategory).reduce((a, b) => a + b, 0);
  const project = minsByCategory.project || 0;
  const distraction = minsByCategory.distraction || 0;
  const { rows: switchResult } = await queryTurso(env, 'SELECT COUNT(*) as count FROM aw_sessions WHERE date = ? AND category = ?', [date, 'distraction']);
  const switches = switchResult[0]?.count || 0;
  const digitalFocusRatio = total > 0 ? project / total : 0;

  await queryTurso(env, `INSERT INTO aw_daily_summary (date, total_mins, project_mins, distraction_mins, research_mins, planning_mins, communication_mins, recovery_mins, unknown_mins, ai_assist_mins, context_switches, digital_focus_ratio, effective_hours) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [date, total, project, distraction, minsByCategory.research || 0, minsByCategory.planning || 0, minsByCategory.communication || 0, minsByCategory.recovery || 0, minsByCategory.unknown || 0, minsByCategory.ai_assist || 0, switches, digitalFocusRatio, Math.max(0, (project - switches * 20) / 60)]);
}

async function computeProjectDaily(env, date) {
  const { rows } = await queryTurso(env, 'SELECT app_id, SUM(duration_mins) as mins FROM aw_sessions WHERE date = ? AND category = ? AND app_id IS NOT NULL GROUP BY app_id', [date, 'project']);
  if (rows.length === 0) return;
  const placeholders = rows.map(() => '(?, ?, ?)').join(', ');
  await queryTurso(env, `INSERT INTO aw_project_daily (app_id, date, total_mins) VALUES ${placeholders}`, rows.flatMap(r => [r.app_id, date, r.mins]));
}

// ─── DB UTILITY ───────────────────────────────

async function queryTurso(env, sql, params = []) {
  const resp = await fetch(env.TURSO_URL, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${env.tursoauthtoken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ statements: [{ q: sql, params }] })
  });
  const data = await resp.json();
  const result = Array.isArray(data) ? data[0] : data;
  if (result.error) throw new Error(result.error.message || JSON.stringify(result.error));
  const cols = result.results?.columns || [];
  const rows = result.results?.rows || [];
  return { rows: rows.map(r => { const obj = {}; cols.forEach((col, i) => { obj[col] = r[i] ?? null; }); return obj; }) };
}