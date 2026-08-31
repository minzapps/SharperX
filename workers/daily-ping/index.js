/**
 * SharperX Cron Worker — V2 (Merged)
 * Mon-Sat 7AM PDT: runs auto-track (changelog, bugs, github sync), evening reminder, daily email.
 * Sun 9AM PDT: generates weekly report (Telegram + email).
 * Input: ScheduledEvent
 * Output: Telegram + email
 */

import { getDayMetrics, getWeekMetrics, getRollingWeeks, calcDelta, getMonday } from '../lib/compare.js';
import { triangulate } from '../lib/triangulation.js';
import { runRules } from '../lib/rules.js';
import { generateWeeklyReport } from '../lib/weekly-report.js';

const SECTIONS = { '### Added': 'added', '### Fixed': 'fixed', '### Changed': 'changed', '### Next': 'next' };
const FIX_KEYWORDS = /\b(fix|bug|hotfix|patch|bugfix)\b/i;
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const APPS = [
  { name: 'shadora', display: 'Shadora', emoji: '\u{1F311}' },
  { name: 'goldradar', display: 'GoldRadar', emoji: '\u{1F7E1}' },
];

export default {
  async scheduled(event, env) {
    try {
      const now = new Date();
      const dayOfWeek = now.getUTCDay();
      if (dayOfWeek === 0) {
        await generateWeeklyReport(env);
      } else {
        const hour = now.getUTCHours();
        if (hour < 6) {
          await sendMorning(env);
        } else {
          await runEvening(env);
        }
      }
    } catch (err) {
      console.error(`${new Date().toISOString()} cron error: ${err.message}`);
    }
  },

  async fetch(request, env) {
    const corsHeaders = { 'access-control-allow-origin': '*' };
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { ...corsHeaders, 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'Content-Type, X-API-Key' } });
    }
    try {
      const url = new URL(request.url);
      const path = url.pathname;

      if (path === '/morning') {
        await sendMorning(env);
        return new Response('Morning done', { status: 200 });
      }
      if (path === '/remind') {
        await sendEveningReminder(env);
        return new Response('Reminder sent', { status: 200 });
      }
      if (path === '/email') {
        await sendDailyReport(env);
        return new Response('Email sent', { status: 200 });
      }
      if (path === '/changelog') {
        await parseAllChangelogs(env);
        return new Response('Changelogs parsed', { status: 200 });
      }
      if (path === '/bugs') {
        await parseAllBugs(env);
        return new Response('Bugs parsed', { status: 200 });
      }
      if (path === '/sync') {
        await syncAll(env);
        return new Response('GitHub synced', { status: 200 });
      }
      if (path === '/dashboard') {
        const data = await getDashboardData(env);
        return new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
      }
      if (path === '/api/compare/all') {
        const data = await getCompareAll(env);
        return new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
      }

      const matchApp = path.match(/^\/api\/compare\/today\/(.+)$/);
      if (matchApp) {
        const { rows } = await queryTurso(env.TURSO_URL, env.tursoauthtoken, 'SELECT id FROM apps WHERE name = ?', [matchApp[1]]);
        if (!rows[0]) return new Response('Not found', { status: 404 });
        const today = new Date().toISOString().split('T')[0];
        const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
        const [todayMetrics, yesterdayMetrics] = await Promise.all([
          getDayMetrics(env.TURSO_URL, env.tursoauthtoken, rows[0].id, today),
          getDayMetrics(env.TURSO_URL, env.tursoauthtoken, rows[0].id, yesterday)
        ]);
        return new Response(JSON.stringify({ today: todayMetrics, yesterday: yesterdayMetrics, delta: calcDelta(todayMetrics, yesterdayMetrics) }), { status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
      }

      const matchWeek = path.match(/^\/api\/compare\/week\/(.+)$/);
      if (matchWeek) {
        const { rows } = await queryTurso(env.TURSO_URL, env.tursoauthtoken, 'SELECT id FROM apps WHERE name = ?', [matchWeek[1]]);
        if (!rows[0]) return new Response('Not found', { status: 404 });
        const monday = getMonday(new Date());
        const lastMonday = new Date(monday + 'T00:00:00Z');
        lastMonday.setDate(lastMonday.getDate() - 7);
        const [thisWeek, lastWeek] = await Promise.all([
          getWeekMetrics(env.TURSO_URL, env.tursoauthtoken, rows[0].id, monday),
          getWeekMetrics(env.TURSO_URL, env.tursoauthtoken, rows[0].id, lastMonday.toISOString().split('T')[0])
        ]);
        return new Response(JSON.stringify({ this_week: thisWeek, last_week: lastWeek, delta: calcDelta(thisWeek, lastWeek) }), { status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
      }

      const matchRolling = path.match(/^\/api\/compare\/rolling\/(.+)$/);
      if (matchRolling) {
        const { rows } = await queryTurso(env.TURSO_URL, env.tursoauthtoken, 'SELECT id FROM apps WHERE name = ?', [matchRolling[1]]);
        if (!rows[0]) return new Response('Not found', { status: 404 });
        const weeks = await getRollingWeeks(env.TURSO_URL, env.tursoauthtoken, rows[0].id, 4);
        return new Response(JSON.stringify({ weeks }), { status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
      }

      const matchAwProject = path.match(/^\/api\/aw\/project\/(.+)$/);
      if (matchAwProject) {
        const { rows: appRows } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
          'SELECT id, name FROM apps WHERE name = ?', [matchAwProject[1]]);
        if (!appRows[0]) return new Response('Not found', { status: 404, headers: corsHeaders });
        const appId = appRows[0].id;
        const today = new Date().toISOString().split('T')[0];
        const dayOfWeek = new Date().getDay();
        const monday = new Date(Date.now() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1) * 86400000).toISOString().split('T')[0];
        const lastMonday = new Date(new Date(monday + 'T00:00:00Z').getTime() - 7 * 86400000).toISOString().split('T')[0];

        const [
          { rows: todayAwRows },
          { rows: weekAwRows },
          { rows: lastWeekAwRows },
          { rows: topSessionsRows },
          { rows: commitsTodayRows },
          { rows: manualCheckinRows }
        ] = await Promise.all([
          queryTurso(env.TURSO_URL, env.tursoauthtoken,
            'SELECT total_mins FROM aw_project_daily WHERE app_id = ? AND date = ?', [appId, today]),
          queryTurso(env.TURSO_URL, env.tursoauthtoken,
            'SELECT COALESCE(SUM(total_mins), 0) as mins FROM aw_project_daily WHERE app_id = ? AND date >= ? AND date <= ?', [appId, monday, today]),
          queryTurso(env.TURSO_URL, env.tursoauthtoken,
            'SELECT COALESCE(SUM(total_mins), 0) as mins FROM aw_project_daily WHERE app_id = ? AND date >= ? AND date < ?', [appId, lastMonday, monday]),
          queryTurso(env.TURSO_URL, env.tursoauthtoken, `
            SELECT app_name, window_title, SUM(duration_mins) as mins
            FROM aw_sessions WHERE app_id = ? AND date = ? AND category = 'project'
            GROUP BY app_name, window_title ORDER BY mins DESC LIMIT 5
          `, [appId, today]),
          queryTurso(env.TURSO_URL, env.tursoauthtoken,
            "SELECT COUNT(*) as cnt FROM commits WHERE app_id = ? AND date(committed_at) = ?", [appId, today]),
          queryTurso(env.TURSO_URL, env.tursoauthtoken,
            "SELECT focus_hours, auto_hours_est FROM checkins WHERE app_id = ? AND date = ?", [appId, today])
        ]);

        const awToday = todayAwRows[0] ? todayAwRows[0].total_mins / 60 : 0;
        const awWeek = parseFloat(weekAwRows[0]?.mins) / 60 || 0;
        const awLastWeek = parseFloat(lastWeekAwRows[0]?.mins) / 60 || 0;
        const weekDelta = awLastWeek > 0 ? Math.round(((awWeek - awLastWeek) / awLastWeek) * 100) : 0;
        const gitEstHours = parseFloat(manualCheckinRows[0]?.auto_hours_est) || (parseInt(commitsTodayRows[0]?.cnt) || 0) * 0.5;
        const manualHours = parseFloat(manualCheckinRows[0]?.focus_hours) || 0;

        return new Response(JSON.stringify({
          today_hrs: Math.round(awToday * 10) / 10,
          week_hrs: Math.round(awWeek * 10) / 10,
          last_week_hrs: Math.round(awLastWeek * 10) / 10,
          week_delta_pct: weekDelta,
          direction: weekDelta > 0 ? 'up' : weekDelta < 0 ? 'down' : 'flat',
          top_apps: topSessionsRows.map(r => ({ app: r.app_name, title: r.window_title, mins: Math.round(r.mins) })),
          comparison: {
            aw_hrs: Math.round(awToday * 10) / 10,
            git_est_hrs: gitEstHours,
            manual_hrs: manualHours
          }
        }), { status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
      }

      if (path === '/api/aw/weekly') {
        const weekStart = url.searchParams.get('week_start');
        if (!weekStart) return new Response('Missing week_start', { status: 400, headers: corsHeaders });
        const weekEnd = new Date(new Date(weekStart + 'T00:00:00Z').getTime() + 6 * 86400000).toISOString().split('T')[0];
        const lastWeekStart = new Date(new Date(weekStart + 'T00:00:00Z').getTime() - 7 * 86400000).toISOString().split('T')[0];
        const lastWeekEnd = new Date(new Date(lastWeekStart + 'T00:00:00Z').getTime() + 6 * 86400000).toISOString().split('T')[0];

        const fetchWeek = async (start, end) => {
          const { rows: days } = await queryTurso(env.TURSO_URL, env.tursoauthtoken, `
            SELECT date, digital_focus_ratio, effective_hours, distraction_mins, project_mins, context_switches
            FROM aw_daily_summary WHERE date >= ? AND date <= ? ORDER BY date
          `, [start, end]);
          const agg = days.reduce((a, d) => ({
            total_effective_hrs: a.total_effective_hrs + parseFloat(d.effective_hours || 0),
            total_distraction_hrs: a.total_distraction_hrs + (parseFloat(d.distraction_mins || 0) / 60),
            total_project_hrs: a.total_project_hrs + (parseFloat(d.project_mins || 0) / 60),
            focus_sum: a.focus_sum + parseFloat(d.digital_focus_ratio || 0),
            count: a.count + 1
          }), { total_effective_hrs: 0, total_distraction_hrs: 0, total_project_hrs: 0, focus_sum: 0, count: 0 });
          return {
            days: days.map(d => ({ ...d, digital_focus_ratio: Math.round(parseFloat(d.digital_focus_ratio) * 100), effective_hours: Math.round(parseFloat(d.effective_hours) * 10) / 10, distraction_mins: Math.round(parseFloat(d.distraction_mins)), project_mins: Math.round(parseFloat(d.project_mins)) })),
            aggregates: {
              avg_focus_ratio: agg.count > 0 ? Math.round((agg.focus_sum / agg.count) * 100) : 0,
              total_effective_hrs: Math.round(agg.total_effective_hrs * 10) / 10,
              total_distraction_hrs: Math.round(agg.total_distraction_hrs * 10) / 10,
              total_project_hrs: Math.round(agg.total_project_hrs * 10) / 10
            }
          };
        };

        const [thisWeek, lastWeek] = await Promise.all([
          fetchWeek(weekStart, weekEnd),
          fetchWeek(lastWeekStart, lastWeekEnd)
        ]);

        // Per-app project daily data for the week
        const { rows: apps } = await queryTurso(env.TURSO_URL, env.tursoauthtoken, 'SELECT id, name FROM apps', []);
        const appDays = {};
        for (const app of apps) {
          const { rows } = await queryTurso(env.TURSO_URL, env.tursoauthtoken, `
            SELECT date, total_mins FROM aw_project_daily WHERE app_id = ? AND date >= ? AND date <= ? ORDER BY date
          `, [app.id, weekStart, weekEnd]);
          if (rows.length > 0) appDays[app.name] = rows.map(r => ({ date: r.date, mins: Math.round(parseFloat(r.total_mins)) }));
        }

        return new Response(JSON.stringify({ this_week: thisWeek, last_week: lastWeek, app_days: appDays }), {
          status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }
        });
      }

      if (path === '/api/aw/context') {
        const today = new Date().toISOString().split('T')[0];
        const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
        
        let { rows: summary } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
          'SELECT * FROM aw_daily_summary WHERE date = ?', [today]);
        let queryDate = today;
        
        if (!summary[0]) {
          const fallback = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
            'SELECT * FROM aw_daily_summary WHERE date = ?', [yesterday]);
          if (fallback.rows[0]) {
            summary = fallback.rows;
            queryDate = yesterday;
          }
        }
        
        const { rows: topByCategory } = await queryTurso(env.TURSO_URL, env.tursoauthtoken, `
          SELECT category, app_name, window_title, SUM(duration_mins) as mins
          FROM aw_sessions WHERE date = ?
          GROUP BY category, app_name, window_title
          ORDER BY category, mins DESC
        `, [queryDate]);
        const topApps = {};
        for (const r of topByCategory) {
          if (!topApps[r.category]) topApps[r.category] = [];
          if (topApps[r.category].length < 3) topApps[r.category].push({ app: r.app_name, title: r.window_title, mins: Math.round(r.mins) });
        }
        return new Response(JSON.stringify({ summary: summary[0] || null, topApps, date: queryDate }), {
          status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }
        });
      }

      if (path === '/weekly') {
        const result = await generateWeeklyReport(env);
        return new Response(JSON.stringify(result), { status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
      }

      return new Response('SharperX cron. Use /morning /remind /email /changelog /bugs /sync /weekly /dashboard /api/compare/* /api/aw/context', { status: 200, headers: corsHeaders });
    } catch (err) {
      console.error(`${new Date().toISOString()} daily-ping fetch error: ${err.message}`);
      const body = JSON.stringify({ error: err.message, stack: err.stack });
      return new Response(body, { status: 500, headers: { 'content-type': 'application/json', ...corsHeaders } });
    }
  }
};

// ─── MORNING ────────────────────────────────

async function sendMorning(env) {
  const lines = ['\u{1F305} *Morning! Auto-detected priorities:*', ''];
  for (const app of APPS) {
    const urgency = await getUrgency(app.name, env);
    lines.push(`${app.emoji} *${app.display}*:${urgency}`);
  }
  lines.push('');
  lines.push('Which app(s) today?');
  lines.push('Reply: `1` / `2` / `3` / `1,2` / `1,3` / `all` / `rest`');
  await sendTelegram(env, lines.join('\n'));
}

async function getUrgency(appName, env) {
  const today = new Date().toISOString().split('T')[0];
  const { rows: lastCommit } = await queryTurso(
    env.TURSO_URL, env.tursoauthtoken,
    'SELECT committed_at FROM commits c JOIN apps a ON c.app_id = a.id WHERE a.name = ? ORDER BY committed_at DESC LIMIT 1',
    [appName]
  );
  let daysSince = 'N/A';
  if (lastCommit.length > 0) {
    const last = new Date(lastCommit[0].committed_at);
    const diff = Math.floor((Date.now() - last.getTime()) / (1000 * 60 * 60 * 24));
    daysSince = String(diff);
  }
  const { rows: openBugs } = await queryTurso(
    env.TURSO_URL, env.tursoauthtoken,
    'SELECT COUNT(*) as cnt FROM bug_entries WHERE app_id = (SELECT id FROM apps WHERE name = ?) AND status = ?',
    [appName, 'open']
  );
  const bugCount = openBugs[0]?.cnt || 0;
  const { rows: nextItems } = await queryTurso(
    env.TURSO_URL, env.tursoauthtoken,
    'SELECT COUNT(*) as cnt FROM changelog_entries WHERE app_id = (SELECT id FROM apps WHERE name = ?) AND type = ?',
    [appName, 'next']
  );
  const nextCount = nextItems[0]?.cnt || 0;
  const { rows: blocked } = await queryTurso(
    env.TURSO_URL, env.tursoauthtoken,
    'SELECT COUNT(*) as cnt FROM github_issues WHERE app_id = (SELECT id FROM apps WHERE name = ?) AND label = ? AND status = ?',
    [appName, 'blocked', 'open']
  );
  const blockedCount = blocked[0]?.cnt || 0;
  const parts = [];
  if (bugCount > 0) parts.push(`${bugCount} open bugs \u{1F6A8}`);
  if (blockedCount > 0) parts.push(`${blockedCount} blocked \u{26D4}`);
  if (daysSince !== '0' && daysSince !== 'N/A') parts.push(`no commits ${daysSince}d \u{26A0}\u{FE0F}`);
  else if (daysSince === '0') parts.push('committed today \u{2705}');
  if (nextCount > 0) parts.push(`${nextCount} next items \u{1F4DD}`);
  return parts.length > 0 ? ' ' + parts.join(' | ') : ' on track \u{2705}';
}

// ─── EVENING (AUTO-TRACK + REMINDER + EMAIL) ──

async function runEvening(env) {
  // Run auto-track + reminder + email in sequence
  await parseAllChangelogs(env);
  await parseAllBugs(env);
  await syncAll(env);
  await estimateAllHours(env);
  await runAllRules(env);
  await sendEveningReminder(env);
  await sendDailyReport(env);
}

// ─── CHANGELOG PARSER ─────────────────────

async function parseAllChangelogs(env) {
  const { rows: apps } = await queryTurso(
    env.TURSO_URL, env.tursoauthtoken,
    "SELECT id, name, github_repo FROM apps WHERE github_repo != ''",
    []
  );
  for (const app of apps) {
    try {
      const content = await fetchGitHubFile(app.github_repo, 'docs/CHANGELOG.md', env.GITHUB_TOKEN);
      if (!content) continue;
      const entries = parseChangelog(content);
      const today = new Date().toISOString().split('T')[0];
      const { rows: existing } = await queryTurso(
        env.TURSO_URL, env.tursoauthtoken,
        'SELECT raw_line FROM changelog_entries WHERE app_id = ? AND date = ?',
        [app.id, today]
      );
      const existingLines = new Set(existing.map(r => r.raw_line));
      const newEntries = entries.filter(e => !existingLines.has(e.raw_line));
      if (newEntries.length === 0) continue;
      // Batch INSERT with multi-row VALUES
      const placeholders = newEntries.map(() => '(?, ?, ?, ?, ?)').join(', ');
      const params = [];
      for (const e of newEntries) {
        params.push(app.id, today, e.type, e.description, e.raw_line);
      }
      await queryTurso(env.TURSO_URL, env.tursoauthtoken,
        `INSERT INTO changelog_entries (app_id, date, type, description, raw_line) VALUES ${placeholders}`, params);
    } catch (err) {
      console.error(`${new Date().toISOString()} changelog error for ${app.name}: ${err.message}`);
    }
  }
}

function parseChangelog(content) {
  const entries = [];
  const lines = content.split('\n');
  let currentSection = '';
  for (const line of lines) {
    const trimmed = line.trim();
    if (SECTIONS[trimmed]) { currentSection = SECTIONS[trimmed]; continue; }
    if (!currentSection) continue;
    if (trimmed.startsWith('###')) { currentSection = ''; continue; }
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      const description = trimmed.replace(/^[-*]\s*/, '').trim();
      if (description) entries.push({ type: currentSection, description, raw_line: description });
    }
  }
  return entries;
}

// ─── BUGS PARSER ──────────────────────────

async function parseAllBugs(env) {
  const { rows: apps } = await queryTurso(
    env.TURSO_URL, env.tursoauthtoken,
    "SELECT id, name, github_repo FROM apps WHERE github_repo != ''",
    []
  );
  for (const app of apps) {
    try {
      const content = await fetchGitHubFile(app.github_repo, 'docs/BUGS.md', env.GITHUB_TOKEN);
      if (!content) continue;
      const parsed = parseBugsMd(content);
      const { rows: existing } = await queryTurso(
        env.TURSO_URL, env.tursoauthtoken,
        'SELECT description FROM bug_entries WHERE app_id = ?',
        [app.id]
      );
      const existingDescs = new Set(existing.map(r => r.description));
      for (const entry of parsed) {
        if (existingDescs.has(entry.description)) continue;
        await queryTurso(
          env.TURSO_URL, env.tursoauthtoken,
          `INSERT INTO bug_entries (app_id, description, status, priority, found_date, fixed_date) VALUES (?, ?, ?, ?, ?, ?)`,
          [app.id, entry.description, entry.status, entry.priority, entry.found_date || new Date().toISOString().split('T')[0], entry.fixed_date || '']
        );
      }
    } catch (err) {
      console.error(`${new Date().toISOString()} bugs error for ${app.name}: ${err.message}`);
    }
  }
}

function parseBugsMd(content) {
  const entries = [];
  const lines = content.split('\n');
  let currentSection = '';
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === '## Open') { currentSection = 'open'; continue; }
    if (trimmed === '## Fixed Today') { currentSection = 'fixed'; continue; }
    if (trimmed === '## Tech Debt') { currentSection = 'debt'; continue; }
    if (trimmed.startsWith('## ')) { currentSection = ''; continue; }
    if (!currentSection) continue;
    const match = trimmed.match(/^-\s*\[([ xX])\]\s*(BUG|DEBT):\s*(.+)$/);
    if (!match) continue;
    const checked = match[1] === 'x' || match[1] === 'X';
    const type = match[2];
    const rest = match[3].trim();
    if (currentSection === 'open' || currentSection === 'fixed') {
      const bugMatch = rest.match(/^(.+?)\s*\|\s*found:\s*(\S+)/);
      const description = bugMatch ? bugMatch[1].trim() : rest;
      const foundDate = bugMatch ? bugMatch[2] : '';
      if (currentSection === 'fixed' || checked) {
        const fixedMatch = rest.match(/\|\s*fixed:\s*(\S+)/);
        const fixedDate = fixedMatch ? fixedMatch[1] : '';
        entries.push({ description, status: 'fixed', priority: '', found_date: foundDate, fixed_date: fixedDate });
      } else {
        entries.push({ description, status: 'open', priority: '', found_date: foundDate, fixed_date: '' });
      }
    }
    if (currentSection === 'debt' || type === 'DEBT') {
      const debtMatch = rest.match(/^(.+?)\s*\|\s*priority:\s*(high|med|low)/i);
      const description = debtMatch ? debtMatch[1].trim() : rest;
      const priority = debtMatch ? debtMatch[2].toLowerCase() : 'med';
      entries.push({ description, status: 'debt', priority, found_date: '', fixed_date: '' });
    }
  }
  return entries;
}

// ─── GITHUB SYNC ──────────────────────────

async function syncAll(env) {
  const { rows: apps } = await queryTurso(
    env.TURSO_URL, env.tursoauthtoken,
    "SELECT id, name, github_repo FROM apps WHERE github_repo != ''",
    []
  );
  for (const app of apps) {
    try {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const seen = new Set();
      const branches = ['main', 'dev'];
      for (const branch of branches) {
        const commits = await fetchGitHubCommits(app.github_repo, since, env.GITHUB_TOKEN, branch);
        if (commits) {
          for (const c of commits) {
            if (seen.has(c.sha)) continue;
            seen.add(c.sha);
            const sha = c.sha;
            const message = c.commit?.message || '';
            const committedAt = c.commit?.committer?.date || c.commit?.author?.date || '';
            const isFix = FIX_KEYWORDS.test(message) ? 1 : 0;
            try {
              await queryTurso(env.TURSO_URL, env.tursoauthtoken,
                `INSERT INTO commits (app_id, commit_sha, message, additions, deletions, is_fix_commit, committed_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [app.id, sha, message, 0, 0, isFix, committedAt]);
            } catch (e) { if (!e.message?.includes('UNIQUE')) throw e; }
          }
        }
      }
      const issues = await fetchGitHubIssues(app.github_repo, env.GITHUB_TOKEN);
      if (issues) {
        for (const issue of issues) {
          const label = issue.labels?.[0]?.name?.toLowerCase() || '';
          if (!['bug', 'feature', 'debt', 'next', 'blocked'].includes(label)) continue;
          const { rows: existing } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
            'SELECT id FROM github_issues WHERE app_id = ? AND issue_number = ?', [app.id, issue.number]);
          if (existing.length > 0) continue;
          await queryTurso(env.TURSO_URL, env.tursoauthtoken,
            `INSERT INTO github_issues (app_id, issue_number, title, status, label, opened_date, closed_date) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [app.id, issue.number, issue.title, issue.state === 'closed' ? 'closed' : 'open', label, issue.created_at?.split('T')[0] || '', issue.closed_at?.split('T')[0] || '']);
        }
      }
    } catch (err) {
      console.error(`${new Date().toISOString()} github-sync error for ${app.name}: ${err.message}`);
    }
  }
}

async function fetchGitHubCommits(repo, since, token, branch) {
  const url = `https://api.github.com/repos/${repo}/commits?sha=${branch}&since=${encodeURIComponent(since)}&per_page=100`;
  const resp = await fetch(url, {
    headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/vnd.github+json', 'User-Agent': 'sharperx' }
  });
  if (!resp.ok) return null;
  const data = await resp.json();
  return Array.isArray(data) ? data : null;
}

async function fetchGitHubIssues(repo, token) {
  const url = `https://api.github.com/repos/${repo}/issues?state=all&per_page=50&sort=updated&direction=desc`;
  const resp = await fetch(url, {
    headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/vnd.github+json', 'User-Agent': 'sharperx' }
  });
  if (!resp.ok) return null;
  const data = await resp.json();
  if (!Array.isArray(data)) return null;
  return data.filter(i => !i.pull_request);
}

// ─── GITHUB FILE FETCH (shared) ──────────

async function fetchGitHubFile(repo, file, token) {
  const url = `https://api.github.com/repos/${repo}/contents/${file}`;
  const resp = await fetch(url, {
    headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/vnd.github.raw+json', 'User-Agent': 'sharperx' }
  });
  if (resp.status === 404) return null;
  if (!resp.ok) return null;
  return await resp.text();
}

// ─── GIT HOURS ESTIMATION ────────────────

async function estimateAllHours(env) {
  const { rows: apps } = await queryTurso(
    env.TURSO_URL, env.tursoauthtoken,
    'SELECT id, name FROM apps', []
  );
  const today = new Date().toISOString().split('T')[0];

  for (const app of apps) {
    try {
      const { rows: commits } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
        "SELECT committed_at FROM commits WHERE app_id = ? AND date(committed_at) = ? ORDER BY committed_at",
        [app.id, today]);
      if (commits.length === 0) continue;

      const estimated = estimateHoursFromCommits(commits.map(c => c.committed_at));
      if (estimated <= 0) continue;

      const { rows: existing } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
        'SELECT id FROM checkins WHERE app_id = ? AND date = ?', [app.id, today]);

      if (existing.length > 0) {
        await queryTurso(env.TURSO_URL, env.tursoauthtoken,
          'UPDATE checkins SET auto_hours_est = ? WHERE app_id = ? AND date = ?',
          [estimated, app.id, today]);
      } else {
        await queryTurso(env.TURSO_URL, env.tursoauthtoken,
          'INSERT INTO checkins (app_id, date, auto_hours_est) VALUES (?, ?, ?)',
          [app.id, today, estimated]);
      }
    } catch (err) {
      console.error(`${new Date().toISOString()} estimateHours error for ${app.name}: ${err.message}`);
    }
  }
}

function estimateHoursFromCommits(timestamps) {
  if (!timestamps || timestamps.length === 0) return 0;
  const sorted = timestamps.map(t => new Date(t).getTime()).sort((a, b) => a - b);
  const sessions = [];
  let sessionStart = sorted[0];
  let prev = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i] - prev;
    if (gap > 2 * 60 * 60 * 1000) {
      sessions.push([sessionStart, prev]);
      sessionStart = sorted[i];
    }
    prev = sorted[i];
  }
  sessions.push([sessionStart, prev]);

  let totalHours = 0;
  for (const [start, end] of sessions) {
    const mins = (end - start) / 60000 + 30;
    totalHours += Math.min(mins / 60, 4);
  }
  return Math.round(totalHours * 10) / 10;
}

// ─── RULES ENGINE ────────────────────────

async function runAllRules(env) {
  const { rows: apps } = await queryTurso(
    env.TURSO_URL, env.tursoauthtoken,
    'SELECT id, name FROM apps', []
  );
  const today = new Date().toISOString().split('T')[0];

  for (const app of apps) {
    try {
      const { rows: checkin } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
        "SELECT c.focus_hours, c.auto_hours_est, c.user_talks FROM checkins c WHERE c.app_id = ? AND c.date = ?",
        [app.id, today]);
      const { rows: commitCount } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
        "SELECT COUNT(*) as cnt FROM commits WHERE app_id = ? AND date(committed_at) = ?",
        [app.id, today]);
      const { rows: bugCount } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
        "SELECT COUNT(*) as cnt FROM bug_entries WHERE app_id = ? AND status = 'open'",
        [app.id]);
      const { rows:changelogCount} = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
        "SELECT COUNT(*) as cnt FROM changelog_entries WHERE app_id = ? AND date = ?",
        [app.id, today]);
      const { rows: lastCommit } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
        "SELECT date(MAX(committed_at)) as last_date FROM commits WHERE app_id = ?",
        [app.id]);

      const d = checkin[0] || {};
      const hours = parseFloat(d.focus_hours) || parseFloat(d.auto_hours_est) || 0;
      const commits = parseInt(commitCount[0]?.cnt) || 0;
      const lastDate = lastCommit[0]?.last_date;
      const daysSince = lastDate ? Math.floor((Date.now() - new Date(lastDate).getTime()) / 86400000) : 99;

      // Count user talks this week
      const weekStart = new Date();
      weekStart.setDate(weekStart.getDate() - weekStart.getDay() + 1);
      const { rows: weekTalks } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
        "SELECT COALESCE(SUM(user_talks), 0) as total FROM checkins WHERE app_id = ? AND date >= ?",
        [app.id, weekStart.toISOString().split('T')[0]]);
      // Count days active this week
      const { rows: weekDays } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
        "SELECT COUNT(*) as cnt FROM checkins WHERE app_id = ? AND date >= ? AND focus_hours > 0",
        [app.id, weekStart.toISOString().split('T')[0]]);

      const data = {
        hours,
        commits,
        bugs_found: parseInt(bugCount[0]?.cnt) || 0,
        changelog_updates: parseInt(changelogCount[0]?.cnt) || 0,
        days_since_last_commit: daysSince,
        user_talks_week: parseInt(weekTalks[0]?.total) || 0,
        days_in_week: parseInt(weekDays[0]?.cnt) || 0,
        hours_actual: hours,
        hours_planned: 0,
        quality_self: 0,
        same_debt_note_weeks: 0,
        cost_trend_rising_weeks: 0,
      };

      const flags = runRules(data);
      if (flags.length === 0) continue;

      // Remove old flags for today, store new ones
      await queryTurso(env.TURSO_URL, env.tursoauthtoken,
        'DELETE FROM blindspot_flags WHERE app_id = ? AND date = ?', [app.id, today]);
      const placeholders = flags.map(() => '(?, ?, ?, ?, ?)').join(', ');
      const params = [];
      for (const f of flags) {
        params.push(app.id, today, f.name, f.flag, f.severity);
      }
      await queryTurso(env.TURSO_URL, env.tursoauthtoken,
        `INSERT INTO blindspot_flags (app_id, date, flag_name, flag_text, severity) VALUES ${placeholders}`, params);
    } catch (err) {
      console.error(`${new Date().toISOString()} runAllRules error for ${app.name}: ${err.message}`);
    }
  }
}

// ─── EVENING REMINDER ─────────────────────

async function sendEveningReminder(env) {
  const today = new Date().toISOString().split('T')[0];
  const { rows: apps } = await queryTurso(
    env.TURSO_URL, env.tursoauthtoken,
    'SELECT id, name, display_name FROM apps', []
  );
  const lines = ['\u{1F4CB} *Daily Summary*', ''];

  for (const app of apps) {
    const { rows: checkin } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
      "SELECT c.focus_hours, (SELECT COUNT(*) FROM commits WHERE app_id = c.app_id AND date(committed_at) = ?) as commits FROM checkins c WHERE c.app_id = ? AND c.date = ?",
      [today, app.id, today]);
    const d = checkin[0] || {};
    const { rows: goal } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
      'SELECT goal, achieved FROM daily_goals WHERE app_id = ? AND date = ?',
      [app.id, today]);
    const { rows: clCount } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
      "SELECT COUNT(*) as cnt FROM changelog_entries WHERE app_id = ? AND date = ?",
      [app.id, today]);
    const hours = parseFloat(d.focus_hours) || 0;
    const commits = parseInt(d.commits) || 0;
    const clTotal = parseInt(clCount[0]?.cnt) || 0;
    const achieved = goal[0]?.achieved ? '\u2705' : goal[0]?.goal ? '\u23F3' : '';
    lines.push(`${app.display_name}: ${hours}h | ${commits} commits | ${clTotal} changelog ${achieved}`);
  }

  // AW Yesterday Summary
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  try {
    const { rows: awRow } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
      'SELECT * FROM aw_daily_summary WHERE date = ?', [yesterday]);
    if (awRow.length > 0) {
      const a = awRow[0];
      const focusPct = Math.round(a.digital_focus_ratio * 100);
      lines.push('');
      lines.push(`\u{1F4CA} AW yesterday: ${(a.project_mins / 60).toFixed(1)}hr project | ${focusPct}% focus | ${a.effective_hours.toFixed(1)}hr effective`);
      if (a.ai_assist_mins > 0) lines.push(`\u{2192} AI assist: ${(a.ai_assist_mins / 60).toFixed(1)}hr`);

      // vs day before
      const dayBefore = new Date(Date.now() - 2 * 86400000).toISOString().split('T')[0];
      const { rows: prevRow } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
        'SELECT * FROM aw_daily_summary WHERE date = ?', [dayBefore]);
      if (prevRow.length > 0) {
        const p = prevRow[0];
        const pFocus = Math.round(p.digital_focus_ratio * 100);
        const diff = focusPct - pFocus;
        lines.push(`\u{2192} Focus vs prev day: ${diff >= 0 ? '+' : ''}${diff}pt ${diff >= 0 ? '\u{1F4C8}' : '\u{1F4C9}'}`);
      }
    }
  } catch (err) {
    console.error(`${new Date().toISOString()} reminder AW error: ${err.message}`);
  }

  lines.push('');
  lines.push(`\u{1F517} [Dashboard](${env.DASHBOARD_URL || 'https://sharperx.pages.dev'})`);
  lines.push('');
  lines.push('To correct:');
  lines.push('```');
  lines.push('app: [name]');
  lines.push('hours: [actual]');
  lines.push('goal_achieved: yes/no');
  lines.push('note: [anything missed]');
  lines.push('```');
  await sendTelegram(env, lines.join('\n'));
}

// ─── DAILY EMAIL REPORT ───────────────────

async function sendDailyReport(env) {
  const today = new Date().toISOString().split('T')[0];
  const dayName = DAY_NAMES[new Date().getDay()];

  const { rows: apps } = await queryTurso(
    env.TURSO_URL, env.tursoauthtoken,
    'SELECT id, name, display_name FROM apps',
    []
  );

  if (!env.RESEND_API_KEY) return;

  let subject = `SharperX \u2014 ${dayName}: `;
  const appSummaries = [];
  const bodyParts = ['<h1>SharperX Daily Report</h1>', `<p><strong>${dayName}, ${today}</strong></p>`, '<hr>'];

  for (const app of apps) {
    const { rows: checkin } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
      `SELECT c.focus_hours, c.bugs_found, c.bugs_fixed, c.goal_achieved, c.auto_hours_est, c.hours_corrected,
        (SELECT COUNT(*) FROM commits WHERE app_id = c.app_id AND date(committed_at) = ?) as commits
       FROM checkins c WHERE c.app_id = ? AND c.date = ?`,
      [today, app.id, today]);
    const d = checkin[0] || { focus_hours: 0, bugs_found: 0, bugs_fixed: 0, commits: 0, goal_achieved: null, auto_hours_est: null, hours_corrected: null };

    const { rows: goal } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
      'SELECT goal, achieved FROM daily_goals WHERE app_id = ? AND date = ?', [app.id, today]);

    const { rows: changelog } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
      'SELECT description, type FROM changelog_entries WHERE app_id = ? AND date = ?', [app.id, today]);

    const dayOfWeek = new Date().getDay();
    const monday = new Date(Date.now() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1) * 86400000).toISOString().split('T')[0];
    const { rows: weekTotal } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
      "SELECT COALESCE(SUM(focus_hours), 0) as total_hours FROM checkins WHERE app_id = ? AND date >= ?",
      [app.id, monday]);
    const { rows: target } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
      'SELECT weekly_hour_target FROM apps WHERE id = ?', [app.id]);

    if (parseFloat(d.focus_hours) > 0 || parseInt(d.commits) > 0) {
      appSummaries.push(`${app.display_name} ${d.focus_hours}hrs`);
    }

    bodyParts.push(`<h2>${app.display_name}</h2>`);
    bodyParts.push('<table border="1" cellpadding="6" cellspacing="0" style="border-collapse:collapse">');
    if (goal[0]) {
      bodyParts.push(`<tr><td><strong>Goal</strong></td><td>${goal[0].goal}</td><td>${goal[0].achieved ? '\u2705' : '\u23F3'}</td></tr>`);
    }
    bodyParts.push(`<tr><td><strong>Hours</strong></td><td>${d.focus_hours}${d.hours_corrected ? ` (corr ${d.hours_corrected})` : ''}</td><td></td></tr>`);
    bodyParts.push(`<tr><td><strong>Commits</strong></td><td>${d.commits}</td><td></td></tr>`);
    bodyParts.push(`<tr><td><strong>Bugs</strong></td><td>${d.bugs_found}/${d.bugs_fixed}</td><td></td></tr>`);
    bodyParts.push(`<tr><td><strong>Changelog</strong></td><td>${changelog.length} items</td><td></td></tr>`);
    if (changelog.length > 0) {
      bodyParts.push(`<tr><td><strong>Changelog</strong></td><td colspan="2"><ul>${changelog.map(c => `<li>[${c.type}] ${c.description}</li>`).join('')}</ul></td></tr>`);
    }
    bodyParts.push('</table>');
    bodyParts.push(`<p>Week: <strong>${Math.round(parseFloat(weekTotal[0]?.total_hours || 0) * 10) / 10}h</strong> / ${target[0]?.weekly_hour_target || 0}h target</p>`);
    bodyParts.push('<hr>');
  }

  subject += appSummaries.join(' + ') || 'No activity';

  // ── AW Yesterday Summary + Triangulation ──
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  bodyParts.push('<h2>ActivityWatch (Yesterday)</h2>');
  try {
    const { rows: awRow } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
      'SELECT * FROM aw_daily_summary WHERE date = ?', [yesterday]);
    if (awRow.length > 0) {
      const a = awRow[0];
      bodyParts.push('<table border="1" cellpadding="6" cellspacing="0" style="border-collapse:collapse">');
      bodyParts.push(`<tr><td>Focus</td><td>${Math.round(a.digital_focus_ratio * 100)}%</td></tr>`);
      bodyParts.push(`<tr><td>Project Hours</td><td>${(a.project_mins / 60).toFixed(1)}h</td></tr>`);
      bodyParts.push(`<tr><td>Effective Hours</td><td>${a.effective_hours.toFixed(1)}h</td></tr>`);
      if (a.ai_assist_mins > 0) bodyParts.push(`<tr><td>AI Assist</td><td>${(a.ai_assist_mins / 60).toFixed(1)}h</td></tr>`);
      if (a.distraction_mins > 0) bodyParts.push(`<tr><td>Distraction</td><td>${(a.distraction_mins / 60).toFixed(1)}h</td></tr>`);
      bodyParts.push('</table>');

      const { rows: commitCount } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
        "SELECT COUNT(*) as cnt FROM commits WHERE date(committed_at) = ?", [yesterday]);
      const { rows: totalHours } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
        "SELECT COALESCE(SUM(focus_hours), 0) as hrs FROM checkins WHERE date = ?", [yesterday]);
      const insights = triangulate(a, { count: parseInt(commitCount[0]?.cnt) || 0 }, { hours_reported: parseFloat(totalHours[0]?.hrs) || 0 });
      if (insights.length > 0) {
        bodyParts.push('<h3>Insights</h3><ul>');
        for (const ins of insights) {
          bodyParts.push(`<li>${ins.message}</li>`);
        }
        bodyParts.push('</ul>');
      }
    } else {
      bodyParts.push('<p>AW data syncs at 9AM. Check back later.</p>');
    }
  } catch (err) {
    console.error(`${new Date().toISOString()} email AW error: ${err.message}`);
    bodyParts.push('<p>AW data unavailable.</p>');
  }
  bodyParts.push('<hr>');

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{font-family:sans-serif;max-width:600px;margin:0 auto;padding:20px;color:#333}h1{color:#6C63FF}table{width:100%}td{padding:8px 12px}tr:nth-child(even){background:#f5f5f5}</style></head><body>${bodyParts.join('\n')}</body></html>`;

  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'SharperX <reports@sharperx.dev>',
      to: env.USER_EMAIL || 'minz@sharperx.dev',
      subject,
      html
    })
  });
  if (!resp.ok) {
    const err = await resp.text();
    console.error(`${new Date().toISOString()} email error: ${resp.status}: ${err}`);
  }
}

// ─── DASHBOARD API ─────────────────────────

async function getDashboardData(env) {
  const [checkins, commits, changelog, bugs, goals, streaks, flags] = await Promise.all([
    queryTurso(env.TURSO_URL, env.tursoauthtoken,
      `SELECT c.*, a.display_name, a.color, a.name as app_name FROM checkins c JOIN apps a ON c.app_id = a.id ORDER BY c.date DESC, c.created_at DESC LIMIT 200`, []),
    queryTurso(env.TURSO_URL, env.tursoauthtoken,
      `SELECT co.*, a.display_name, a.name as app_name, a.color FROM commits co JOIN apps a ON co.app_id = a.id ORDER BY co.committed_at DESC LIMIT 200`, []),
    queryTurso(env.TURSO_URL, env.tursoauthtoken,
      `SELECT ce.*, a.name as app_name FROM changelog_entries ce JOIN apps a ON ce.app_id = a.id ORDER BY ce.date DESC LIMIT 100`, []),
    queryTurso(env.TURSO_URL, env.tursoauthtoken,
      `SELECT b.*, a.name as app_name FROM bug_entries b JOIN apps a ON b.app_id = a.id ORDER BY b.created_at DESC LIMIT 100`, []),
    queryTurso(env.TURSO_URL, env.tursoauthtoken,
      `SELECT dg.*, a.name as app_name FROM daily_goals dg JOIN apps a ON dg.app_id = a.id ORDER BY dg.date DESC LIMIT 200`, []),
    queryTurso(env.TURSO_URL, env.tursoauthtoken,
      `SELECT s.*, a.name as app_name FROM streak s JOIN apps a ON s.app_id = a.id`, []),
    queryTurso(env.TURSO_URL, env.tursoauthtoken,
      `SELECT f.*, a.name as app_name FROM blindspot_flags f JOIN apps a ON f.app_id = a.id ORDER BY f.created_at DESC LIMIT 50`, [])
  ]);
  const todayStr = new Date().toISOString().split('T')[0];
  const dayOfWeek = new Date().getDay();
  const monday = new Date(Date.now() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1) * 86400000).toISOString().split('T')[0];
  const featuresShipped = {};
  const { rows: appIds } = await queryTurso(
    env.TURSO_URL, env.tursoauthtoken, 'SELECT id, name FROM apps', []);
  for (const app of appIds) {
    const todayR = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
      "SELECT COUNT(*) as cnt FROM changelog_entries WHERE app_id = ? AND date = ?", [app.id, todayStr]);
    const weekR = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
      "SELECT COUNT(*) as cnt FROM changelog_entries WHERE app_id = ? AND date >= ?", [app.id, monday]);
    featuresShipped[app.name] = {
      daily: parseInt((todayR.rows[0] || {}).cnt) || 0,
      weekly: parseInt((weekR.rows[0] || {}).cnt) || 0
    };
  }
  return { checkins: checkins.rows, commits: commits.rows, changelog: changelog.rows, bugs: bugs.rows, goals: goals.rows, streaks: streaks.rows, flags: flags.rows, featuresShipped };
}

async function getCompareAll(env) {
  const { rows: apps } = await queryTurso(env.TURSO_URL, env.tursoauthtoken, 'SELECT id, name, display_name FROM apps', []);
  const today = new Date().toISOString().split('T')[0];
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  const monday = getMonday(new Date());
  const lastMonday = new Date(monday + 'T00:00:00Z');
  lastMonday.setDate(lastMonday.getDate() - 7);
  const lastMondayStr = lastMonday.toISOString().split('T')[0];

  const results = await Promise.all(apps.map(async (app) => {
    const [todayMetrics, yesterdayMetrics, thisWeek, lastWeek] = await Promise.all([
      getDayMetrics(env.TURSO_URL, env.tursoauthtoken, app.id, today),
      getDayMetrics(env.TURSO_URL, env.tursoauthtoken, app.id, yesterday),
      getWeekMetrics(env.TURSO_URL, env.tursoauthtoken, app.id, monday),
      getWeekMetrics(env.TURSO_URL, env.tursoauthtoken, app.id, lastMondayStr)
    ]);
    return {
      name: app.name,
      display_name: app.display_name,
      today: todayMetrics,
      yesterday: yesterdayMetrics,
      daily_delta: calcDelta(todayMetrics, yesterdayMetrics),
      this_week: thisWeek,
      last_week: lastWeek,
      weekly_delta: calcDelta(thisWeek, lastWeek),
      rolling: []
    };
  }));
  return { apps: results };
}

function rankValue(type, desc) {
  const s = (type + ' ' + desc).toLowerCase();
  if (s.includes('pipeline') || s.includes('mvp')) return 10;
  if (s.includes('dashboard') || s.includes('telegram')) return 9;
  if (s.includes('sync') || s.includes('github api')) return 8;
  if (s.includes('cron') || s.includes('check-in')) return 7;
  if (s.includes('schema') || s.includes('db')) return 6;
  if (s.includes('web') || s.includes('react')) return 5;
  if (s.includes('script') || s.includes('helper')) return 4;
  if (s.includes('workflow') || s.includes('action')) return 3;
  return 1;
}

async function getFeaturesRanked(env) {
  const { rows } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
    'SELECT DISTINCT type, description FROM changelog_entries', []);
  const ranked = rows.map(r => ({
    type: r.type, description: r.description, value: rankValue(r.type, r.description)
  })).sort((a, b) => b.value - a.value);
  const grouped = {};
  for (const f of ranked) {
    grouped[f.type] = grouped[f.type] || [];
    grouped[f.type].push(f);
  }
  return { features: ranked, grouped };
}

// ─── UTILITIES ─────────────────────────────

async function queryTurso(url, token, sql, params) {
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
  return { rows: rows.map(r => { const obj = {}; cols.forEach((col, i) => { obj[col] = r[i] ?? null; }); return obj; }) };
}

async function sendTelegram(env, text) {
  const url = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`;
  await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: Number(env.TELEGRAM_CHAT_ID), text, parse_mode: 'Markdown' })
  });
}
