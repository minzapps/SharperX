import { createContext, useContext, useState, useEffect } from 'react';
import { APPS } from '../constants';

const Context = createContext(null);

function getWeekStart(d) {
  const date = new Date(d);
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(date.setDate(diff));
  monday.setHours(0, 0, 0, 0);
  return monday.toISOString().split('T')[0];
}

async function loadAll() {
  const base = 'https://sharperx-daily-ping.minza.workers.dev';
  const [dashboardResp, ...compareResp] = await Promise.all([
    fetch(base + '/dashboard'),
    ...APPS.map(a => fetch(base + '/api/compare/today/' + a.name)),
    ...APPS.map(a => fetch(base + '/api/compare/week/' + a.name)),
    ...APPS.map(a => fetch(base + '/api/compare/rolling/' + a.name + '?weeks=4')),
  ]);
  if (!dashboardResp.ok) throw new Error(await dashboardResp.text());
  const d = await dashboardResp.json();

  const n = APPS.length;
  const todayData = {};
  for (let i = 0; i < n; i++) if (compareResp[i].ok) todayData[APPS[i].name] = await compareResp[i].json();
  const weekData = {};
  for (let i = 0; i < n; i++) { const r = compareResp[n + i]; if (r.ok) weekData[APPS[i].name] = await r.json(); }
  const rollingData = {};
  for (let i = 0; i < n; i++) { const r = compareResp[2 * n + i]; if (r.ok) rollingData[APPS[i].name] = await r.json(); }

  let features = [];
  try { const r = await fetch(base + '/api/changelog/features'); if (r.ok) features = (await r.json()).features || []; } catch (_) {}

  let awContext = null, awTopApps = {}, awContextDate = null;
  try { const r = await fetch(base + '/api/aw/context'); if (r.ok) { const aw = await r.json(); awContext = aw.summary; awTopApps = aw.topApps || {}; awContextDate = aw.date || null; } } catch (_) {}

  const awProject = {};
  for (const app of APPS) { try { const r = await fetch(base + '/api/aw/project/' + app.name); if (r.ok) awProject[app.name] = await r.json(); } catch (_) {} }

  let awWeeklyData = null, awLastWeekData = null;
  try {
    const ws = getWeekStart(new Date());
    const r = await fetch(base + '/api/aw/weekly?week_start=' + ws);
    if (r.ok) { const w = await r.json(); awWeeklyData = { ...w.this_week, app_days: w.app_days }; awLastWeekData = w.last_week; }
  } catch (_) {}

  return {
    checkins: d.checkins || [], commits: d.commits || [], changelog: d.changelog || [],
    bugs: d.bugs || [], goals: d.goals || [], streaks: d.streaks || [], flags: d.flags || [],
    featuresShipped: d.featuresShipped || {},
    compareToday: todayData, compareWeek: weekData, rollingTrends: rollingData,
    features, awContext, awTopApps, awContextDate, awProjectData: awProject, awWeeklyData, awLastWeekData,
  };
}

export function SharperxProvider({ children }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadAll().then(setData).catch(e => setError(e.message)).finally(() => setLoading(false));
  }, []);

  return <Context.Provider value={{ ...data, loading, error }}>{children}</Context.Provider>;
}

export function useData() {
  const ctx = useContext(Context);
  if (!ctx) throw new Error('useData outside SharperxProvider');
  return ctx;
}
