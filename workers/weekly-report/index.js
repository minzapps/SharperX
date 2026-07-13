/**
 * Weekly Report Worker — SharperX V1
 * Runs Sunday 9AM. Aggregates the week, prompts for milestones,
 * generates full report, sends Telegram brief + email.
 * Input: ScheduledEvent
 * Output: Telegram + Email report
 */

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const APP_EMOJIS = { labanvang: '\u{1F7E1}', shadora: '\u{1F311}', anan: '\u{1F3E5}' };
const APP_DISPLAY = { labanvang: 'Labanvang', shadora: 'Shadora', anan: 'Anan' };
import { getWeekMetrics, calcDelta, calcEfficiencyScore } from '../lib/compare.js';

export default {
  async scheduled(event, env) {
    try {
      await generateWeeklyReport(env);
    } catch (err) {
      console.error(`${new Date().toISOString()} weekly-report error: ${err.message}`);
    }
  },

  async fetch(request, env) {
    const result = await generateWeeklyReport(env);
    return new Response(JSON.stringify(result), { status: 200 });
  }
};

async function generateWeeklyReport(env) {
  const now = new Date();
  const dayOfWeek = now.getDay();
  const monday = new Date(now - (dayOfWeek === 0 ? 6 : dayOfWeek - 1) * 86400000);
  const weekStart = monday.toISOString().split('T')[0];
  const lastWeekStart = new Date(monday - 7 * 86400000).toISOString().split('T')[0];
  const weekNum = getWeekNumber(now);

  const { rows: apps } = await queryTurso(
    env.TURSO_URL, env.tursoauthtoken,
    'SELECT id, name, display_name FROM apps',
    []
  );

  const summaries = [];
  const bodyParts = ['<h1>SharperX Weekly Report</h1>', `<p><strong>Week ${weekNum}</strong> (${weekStart} - ${now.toISOString().split('T')[0]})</p>`, '<hr>'];
  let telegramText = `\u{1F4CA} *Sunday Review!*\n\nAuto-detected this week:\n`;

  for (const app of apps) {
    const weekData = await getWeekData(app, weekStart, now, env);
    const lastWeekData = await getWeekData(app, lastWeekStart, monday, env);
    const flags = await getActiveFlags(app, env);

    // Week-over-week delta
    let weekDelta = '';
    try {
      const thisWeek = await getWeekMetrics(env.TURSO_URL, env.tursoauthtoken, app.id, weekStart);
      const lastWeek = await getWeekMetrics(env.TURSO_URL, env.tursoauthtoken, app.id, lastWeekStart);
      const delta = calcDelta(thisWeek, lastWeek);
      const parts = [];
      if (delta.total_hours_trend !== 'flat') parts.push(`hours ${delta.total_hours_delta > 0 ? '+' : ''}${delta.total_hours_delta}%`);
      if (delta.total_commits_trend !== 'flat') parts.push(`commits ${delta.total_commits_delta > 0 ? '+' : ''}${delta.total_commits_delta}%`);
      if (parts.length > 0) weekDelta = ` (${parts.join(', ')})`;
    } catch (_) {}

    summaries.push({
      name: app.name,
      display: app.display_name,
      ...weekData,
      flags: flags.map(f => f.flag_text)
    });

    // Top 5 changelog items this week
    let changelogText = '';
    try {
      const { rows: total } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
        "SELECT COUNT(*) as cnt FROM changelog_entries WHERE app_id = ? AND date >= ? AND date <= ?",
        [app.id, weekStart, now.toISOString().split('T')[0]]);
      const totalCL = parseInt(total[0]?.cnt) || 0;
      const { rows: topCL } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
        "SELECT type, description FROM changelog_entries WHERE app_id = ? AND date >= ? AND date <= ? ORDER BY date DESC LIMIT 5",
        [app.id, weekStart, now.toISOString().split('T')[0]]);
      if (topCL.length > 0) {
        changelogText = '\n  \u{1F4CB} Changelog (' + totalCL + ' total): ' + topCL.map(c => `[${c.type}] ${c.description}`).join(', ');
      }
    } catch (_) {}

    telegramText += `${APP_EMOJIS[app.name] || ''} *${app.display_name}*: ${weekData.total_hours}h | ${weekData.total_commits} commits${weekDelta}`;
    if (weekData.bugs_fixed > 0 && weekData.bugs_found > 0) {
      telegramText += ` | ${Math.round((weekData.bugs_fixed / weekData.bugs_found) * 100)}% bugs`;
    }
    if (flags.length > 0) {
      const top = flags.find(f => f.severity === 'critical') || flags[0];
      telegramText += ` | ${top.flag_text}`;
    }
    telegramText += changelogText + '\n';

    bodyParts.push(`<h2>${app.display_name}</h2>`);
    bodyParts.push('<table border="1" cellpadding="6" cellspacing="0" style="border-collapse:collapse">');
    bodyParts.push(`<tr><td>Hours</td><td>${weekData.total_hours}</td></tr>`);
    bodyParts.push(`<tr><td>Commits</td><td>${weekData.total_commits}</td></tr>`);
    bodyParts.push(`<tr><td>Bugs</td><td>${weekData.bugs_found}/${weekData.bugs_fixed}</td></tr>`);
    bodyParts.push(`<tr><td>Features Shipped</td><td>${weekData.features_shipped || 0}</td></tr>`);
    bodyParts.push(`<tr><td>Goal Achievement</td><td>${weekData.goal_rate}%</td></tr>`);
    if (flags.length > 0) {
      bodyParts.push(`<tr><td>Flags</td><td>${flags.map(f => `${f.flag_text}`).join('<br>')}</td></tr>`);
    }
    bodyParts.push('</table>');
    bodyParts.push('<hr>');
  }

  // Dashboard link
  telegramText += `\n\u{1F517} [View full SharperX](${env.DASHBOARD_URL || 'https://sharperx.pages.dev'})\n`;

  // Send telegram milestone prompt
  telegramText += `\nUpdate milestones:\n`;
  for (const app of apps) {
    telegramText += `${app.name}_milestone: [0-100]\n`;
  }

  await sendTelegram(env, telegramText);

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{font-family:sans-serif;max-width:600px;margin:0 auto;padding:20px;color:#333}h1{color:#6C63FF}table{width:100%}td{padding:6px 10px}tr:nth-child(even){background:#f5f5f5}</style></head><body>${bodyParts.join('\n')}</body></html>`;
  const subject = `SharperX — Week ${weekNum} Report: ${summaries.map(s => `${s.display} ${s.total_hours}h`).join(' | ')}`;

  await sendEmail(subject, html, env);

  // Store weekly report in DB
  for (const app of apps) {
    const s = summaries.find(x => x.name === app.name);
    if (!s) continue;
    await queryTurso(
      env.TURSO_URL, env.tursoauthtoken,
      `INSERT INTO weekly_reports (app_id, week_start, total_hours, total_commits, bugs_found, bugs_fixed, efficiency_score, goal_achievement_rate, report_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [app.id, weekStart, s.total_hours, s.total_commits, s.bugs_found, s.bugs_fixed, s.efficiency_score, s.goal_rate, JSON.stringify(s)]
    );
  }

  return { week: weekNum, summaries };
}

async function getWeekData(app, fromDate, toDate, env) {
  const { rows } = await queryTurso(
    env.TURSO_URL, env.tursoauthtoken,
    `SELECT
       COALESCE(SUM(c.focus_hours), 0) as total_hours,
       COALESCE(SUM(c.bugs_found), 0) as bugs_found,
       COALESCE(SUM(c.bugs_fixed), 0) as bugs_fixed,
       COUNT(DISTINCT CASE WHEN c.focus_hours > 0 THEN c.date END) as days_active,
       COUNT(CASE WHEN c.goal_achieved = 1 THEN 1 END) as goals_achieved,
       COUNT(CASE WHEN c.goal_achieved IS NOT NULL THEN 1 END) as goals_set,
       (SELECT COUNT(*) FROM commits WHERE app_id = c.app_id AND date(committed_at) >= ? AND date(committed_at) <= ?) as total_commits
     FROM checkins c
     WHERE c.app_id = ? AND c.date >= ? AND c.date <= ?`,
    [fromDate, toDate.toISOString().split('T')[0], app.id, fromDate, toDate.toISOString().split('T')[0]]
  );

  const d = rows[0] || { total_hours: 0, bugs_found: 0, bugs_fixed: 0, days_active: 0, goals_achieved: 0, goals_set: 0, total_commits: 0 };
  const goal_rate = d.goals_set > 0 ? Math.round((parseInt(d.goals_achieved) / parseInt(d.goals_set)) * 100) : 0;

  return {
    total_hours: Math.round(parseFloat(d.total_hours) * 10) / 10,
    total_commits: parseInt(d.total_commits) || 0,
    bugs_found: parseInt(d.bugs_found) || 0,
    bugs_fixed: parseInt(d.bugs_fixed) || 0,
    goal_rate,
    days_active: parseInt(d.days_active) || 0,
    efficiency_score: calcEfficiencyScore({ total_hours: parseFloat(d.total_hours) || 0, total_commits: parseInt(d.total_commits) || 0, bugs_found: parseInt(d.bugs_found) || 0, bugs_fixed: parseInt(d.bugs_fixed) || 0, days_active: parseInt(d.days_active) || 0, goal_achievement_rate: goal_rate })
  };
}

async function getActiveFlags(app, env) {
  const { rows } = await queryTurso(
    env.TURSO_URL, env.tursoauthtoken,
    'SELECT flag_text, severity FROM blindspot_flags WHERE app_id = ? ORDER BY created_at DESC LIMIT 5',
    [app.id]
  );
  return rows;
}

function getWeekNumber(date) {
  const start = new Date(date.getFullYear(), 0, 1);
  const diff = (date - start + (start.getTimezoneOffset() - date.getTimezoneOffset()) * 60000) / 86400000;
  return Math.ceil((diff + start.getDay() + 1) / 7);
}

async function sendTelegram(env, text) {
  const url = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`;
  await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: Number(env.TELEGRAM_CHAT_ID), text, parse_mode: 'Markdown' })
  });
}

async function sendEmail(subject, html, env) {
  if (!env.RESEND_API_KEY) return;

  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: 'SharperX <reports@sharperx.dev>',
      to: env.USER_EMAIL || 'minz@sharperx.dev',
      subject,
      html
    })
  });

  if (!resp.ok) {
    const err = await resp.text();
    console.error(`${new Date().toISOString()} weekly-report: Resend error ${resp.status}: ${err}`);
  }
}

async function queryTurso(url, token, sql, params) {
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ statements: [{ q: sql, params }] })
  });
  const data = await resp.json();
  const result = Array.isArray(data) ? data[0] : data;
  if (result.error) throw new Error(result.error.message || JSON.stringify(result.error));
  const cols = result.results?.columns || [];
  const rows = result.results?.rows || [];
  return { rows: rows.map(r => {
    const obj = {};
    cols.forEach((col, i) => { obj[col] = r[i] ?? null; });
    return obj;
  })};
}
