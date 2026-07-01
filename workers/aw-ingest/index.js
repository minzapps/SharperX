/**
 * AW Ingest Worker — SharperX V2
 * Receives ActivityWatch session data, categorizes, stores in Turso.
 * POST /api/aw-ingest
 * Body: { date: "YYYY-MM-DD", events: [{app, title, duration_secs, timestamp}] }
 * Auth: X-API-Key header matches AW_INGEST_SECRET env var
 */

import { categorize } from '../lib/aw-mapping.js';

export default {
  async fetch(request, env) {
    if (request.headers.get('X-API-Key') !== env.AW_INGEST_SECRET) {
      return new Response('Unauthorized', { status: 401 });
    }
    if (request.method !== 'POST') {
      return new Response('Method not allowed', { status: 405 });
    }

    const { date, events } = await request.json();

    const apps = await queryTurso(env, 'SELECT id, name FROM apps');
    const appIdByName = Object.fromEntries(apps.map(a => [a.name, a.id]));

    await executeTurso(env, 'DELETE FROM aw_sessions WHERE date = ?', [date]);
    await executeTurso(env, 'DELETE FROM aw_daily_summary WHERE date = ?', [date]);
    await executeTurso(env, 'DELETE FROM aw_project_daily WHERE date = ?', [date]);

    const sessionRows = [];
    for (const evt of events) {
      const { category, project } = categorize(evt.app, evt.title);
      if (category === 'ignored') continue;
      sessionRows.push([date, project ? appIdByName[project] : null, evt.app, evt.title, category, evt.duration_secs / 60, evt.timestamp]);
    }

    if (sessionRows.length > 0) {
      const placeholders = sessionRows.map(() => '(?, ?, ?, ?, ?, ?, ?)').join(', ');
      const sessionParams = sessionRows.flat();
      await executeTurso(env, `
        INSERT INTO aw_sessions (date, app_id, app_name, window_title, category, duration_mins, started_at)
        VALUES ${placeholders}
      `, sessionParams);
    }

    await computeDailySummary(env, date);
    await computeProjectDaily(env, date);

    return Response.json({ ok: true, events_count: sessionRows.length, ignored: events.length - sessionRows.length });
  }
};

async function computeDailySummary(env, date) {
  const rows = await queryTurso(env, `
    SELECT category, SUM(duration_mins) as mins
    FROM aw_sessions WHERE date = ?
    GROUP BY category
  `, [date]);

  const minsByCategory = Object.fromEntries(
    rows.map(r => [r.category, r.mins])
  );

  const total = Object.values(minsByCategory).reduce((a, b) => a + b, 0);
  const project = minsByCategory.project || 0;
  const distraction = minsByCategory.distraction || 0;

  const switchResult = await queryTurso(env, `
    SELECT COUNT(*) as count
    FROM aw_sessions
    WHERE date = ? AND category = 'distraction'
  `, [date]);
  const switches = switchResult[0]?.count || 0;

  const digitalFocusRatio = total > 0 ? project / total : 0;
  const effectiveHours = Math.max(0, (project - switches * 20) / 60);

  await executeTurso(env, `
    INSERT INTO aw_daily_summary
      (date, total_mins, project_mins, distraction_mins, research_mins,
       planning_mins, communication_mins, recovery_mins, unknown_mins,
       ai_assist_mins, context_switches, digital_focus_ratio, effective_hours)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    date, total, project, distraction,
    minsByCategory.research || 0,
    minsByCategory.planning || 0,
    minsByCategory.communication || 0,
    minsByCategory.recovery || 0,
    minsByCategory.unknown || 0,
    minsByCategory.ai_assist || 0,
    switches, digitalFocusRatio, effectiveHours
  ]);
}

async function computeProjectDaily(env, date) {
  const rows = await queryTurso(env, `
    SELECT app_id, SUM(duration_mins) as mins
    FROM aw_sessions
    WHERE date = ? AND category = 'project' AND app_id IS NOT NULL
    GROUP BY app_id
  `, [date]);

  if (rows.length === 0) return;

  const placeholders = rows.map(() => '(?, ?, ?)').join(', ');
  const params = rows.flatMap(r => [r.app_id, date, r.mins]);
  await executeTurso(env, `
    INSERT INTO aw_project_daily (app_id, date, total_mins)
    VALUES ${placeholders}
  `, params);
}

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
  return rows.map(r => { const obj = {}; cols.forEach((col, i) => { obj[col] = r[i] ?? null; }); return obj; });
}

async function executeTurso(env, sql, params = []) {
  const resp = await fetch(env.TURSO_URL, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${env.tursoauthtoken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ statements: [{ q: sql, params }] })
  });
  const data = await resp.json();
  const result = Array.isArray(data) ? data[0] : data;
  if (result.error) throw new Error(result.error.message || JSON.stringify(result.error));
}
