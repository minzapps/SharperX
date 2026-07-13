/**
 * Comparison Engine — SharperX V2
 * Utility module: day/week metrics retrieval, delta calculation, rolling weeks.
 * NOT a standalone worker. Imported by daily-ping, telegram-webhook, weekly-report.
 * Input: DB client (url + token), app id, dates
 * Output: metric objects with deltas
 */

export function getMonday(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d.toISOString().split('T')[0];
}

export function getWeekDates(weekStartDate) {
  const start = new Date(weekStartDate + 'T00:00:00Z');
  const dates = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    dates.push(d.toISOString().split('T')[0]);
  }
  return dates;
}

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
  return rows.map(r => { const obj = {}; cols.forEach((col, i) => { obj[col] = r[i] ?? null; }); return obj; });
}

export async function getDayMetrics(url, token, appId, date) {
  const [checkins, commits, changelog] = await Promise.all([
    queryTurso(url, token,
      'SELECT focus_hours, bugs_found, bugs_fixed, goal_achieved, shipped FROM checkins WHERE app_id = ? AND date = ?',
      [appId, date]),
    queryTurso(url, token,
      "SELECT COUNT(*) as cnt, COALESCE(SUM(additions), 0) as additions, COALESCE(SUM(deletions), 0) as deletions FROM commits WHERE app_id = ? AND date(committed_at) = ?",
      [appId, date]),
    queryTurso(url, token,
      "SELECT COUNT(*) as cnt FROM changelog_entries WHERE app_id = ? AND date = ?",
      [appId, date])
  ]);

  const c = checkins[0] || {};
  const cm = commits[0] || {};
  const cl = changelog[0] || {};
  const bf = parseInt(c.bugs_found) || 0;
  const bfx = parseInt(c.bugs_fixed) || 0;
  return {
    hours: parseFloat(c.focus_hours) || 0,
    commits: parseInt(cm.cnt) || 0,
    bugs_found: bf,
    bugs_fixed: bfx,
    bugs: bf + bfx,
    additions: parseInt(cm.additions) || 0,
    deletions: parseInt(cm.deletions) || 0,
    goal_achieved: c.goal_achieved === 1,
    shipped: c.shipped || '',
    features_shipped: parseInt(cl.cnt) || 0
  };
}

export async function getWeekMetrics(url, token, appId, weekStartDate) {
  const dates = getWeekDates(weekStartDate);
  const startDate = dates[0];
  const endDate = dates[6];

  const [checkins, commits] = await Promise.all([
    queryTurso(url, token,
      'SELECT date, focus_hours, bugs_found, bugs_fixed, goal_achieved FROM checkins WHERE app_id = ? AND date >= ? AND date <= ?',
      [appId, startDate, endDate]),
    queryTurso(url, token,
      "SELECT date(committed_at) as day, COUNT(*) as cnt, COALESCE(SUM(additions), 0) as additions, COALESCE(SUM(deletions), 0) as deletions FROM commits WHERE app_id = ? AND date(committed_at) >= ? AND date(committed_at) <= ? GROUP BY date(committed_at)",
      [appId, startDate, endDate])
  ]);

  const dayMap = {};
  for (const c of checkins) dayMap[c.date] = c;
  const commitMap = {};
  for (const c of commits) commitMap[c.day] = c;

  // Count changelog entries in week range
  const [changelog] = await Promise.all([
    queryTurso(url, token,
      "SELECT COUNT(*) as cnt FROM changelog_entries WHERE app_id = ? AND date >= ? AND date <= ?",
      [appId, startDate, endDate])
  ]);
  const clCount = parseInt((changelog[0] || {}).cnt) || 0;

  let total = { hours: 0, commits: 0, bugs_found: 0, bugs_fixed: 0, additions: 0, deletions: 0, days_active: 0, goals_set: 0, goals_achieved: 0, features_shipped: 0 };

  for (const date of dates) {
    const c = dayMap[date] || {};
    const cm = commitMap[date] || {};
    const h = parseFloat(c.focus_hours) || 0;
    const cmt = parseInt(cm.cnt) || 0;
    total.hours += h;
    total.commits += cmt;
    total.bugs_found += parseInt(c.bugs_found) || 0;
    total.bugs_fixed += parseInt(c.bugs_fixed) || 0;
    total.additions += parseInt(cm.additions) || 0;
    total.deletions += parseInt(cm.deletions) || 0;
    if (h > 0 || cmt > 0) total.days_active++;
    if (c.goal_achieved !== null && c.goal_achieved !== undefined) {
      total.goals_set++;
      if (c.goal_achieved == 1) total.goals_achieved++;
    }
  }

    total.features_shipped = clCount;

  return {
    week_start: weekStartDate,
    total_hours: Math.round(total.hours * 10) / 10,
    total_commits: total.commits,
    bugs_found: total.bugs_found,
    bugs_fixed: total.bugs_fixed,
    bugs: total.bugs_found + total.bugs_fixed,
    additions: total.additions,
    deletions: total.deletions,
    days_active: total.days_active,
    features_shipped: clCount,
    goal_achievement_rate: total.goals_set > 0 ? Math.round((total.goals_achieved / total.goals_set) * 100) : null,
    efficiency_score: calcEfficiencyScore(total)
  };
}

export function calcDelta(current, previous) {
  const delta = (curr, prev) => {
    if (!prev || prev === 0) return curr > 0 ? 100 : 0;
    return Math.round(((curr - prev) / prev) * 100);
  };
  const trend = (v) => v > 5 ? 'up' : v < -5 ? 'down' : 'flat';

  const fields = ['hours', 'commits', 'bugs_found', 'bugs_fixed', 'bugs', 'additions', 'deletions', 'features_shipped'];
  const result = {};
  for (const f of fields) {
    const d = delta(current[f] || 0, previous[f] || 0);
    result[f + '_delta'] = d;
    result[f + '_trend'] = trend(d);
  }
  if (current.total_hours !== undefined) {
    const d = delta(current.total_hours, previous.total_hours);
    result.total_hours_delta = d;
    result.total_hours_trend = trend(d);
    const d2 = delta(current.total_commits, previous.total_commits);
    result.total_commits_delta = d2;
    result.total_commits_trend = trend(d2);
    result.efficiency_delta = delta(current.efficiency_score, previous.efficiency_score);
  }
  return result;
}

export async function getRollingWeeks(url, token, appId, weeksCount = 4) {
  const today = new Date();
  const currentMonday = getMonday(today);
  const weeks = [];
  for (let i = weeksCount - 1; i >= 0; i--) {
    const d = new Date(currentMonday + 'T00:00:00Z');
    d.setDate(d.getDate() - i * 7);
    const ws = d.toISOString().split('T')[0];
    const weekData = await getWeekMetrics(url, token, appId, ws);
    weeks.push(weekData);
  }
  const occupied = weeks.filter(w =>
    (w.total_hours || 0) > 0 || (w.total_commits || 0) > 0 || (w.bugs_found || 0) > 0 || (w.bugs_fixed || 0) > 0
  );
  return occupied.length > 0 ? occupied : weeks.slice(-1);
}

export function calcEfficiencyScore(data) {
  if (!data || (data.total_hours === 0 && data.total_commits === 0 && data.bugs_found === 0)) return 0;
  const commitRate = Math.min(30, ((data.total_commits || 0) / Math.max(data.total_hours || 0.5, 0.5)) * 15);
  const bugFixRate = data.bugs_found > 0 ? Math.min(25, ((data.bugs_fixed || 0) / data.bugs_found) * 25) : 25;
  const consistency = Math.min(25, ((data.days_active || 0) / 7) * 25);
  const goals = data.goal_achievement_rate !== null ? Math.min(20, (data.goal_achievement_rate / 100) * 20) : 0;
  return Math.round(Math.min(100, commitRate + bugFixRate + consistency + goals));
}
