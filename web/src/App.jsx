import { useState, useEffect } from 'react';
import { APPS } from './constants';
import AppColumn from './components/AppColumn';
import CheckinTable from './components/CheckinTable';
import ComparisonCard from './components/ComparisonCard';
import RollingTrendChart from './components/RollingTrendChart';
import ProjectChangelog from './components/ProjectChangelog';
import ContextPanel from './components/ContextPanel';
import AppTimeBreakdown from './components/AppTimeBreakdown';
import AwWeeklyChart from './components/AwWeeklyChart';

function getWeekStart(d) {
  const date = new Date(d);
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(date.setDate(diff));
  monday.setHours(0, 0, 0, 0);
  return monday.toISOString().split('T')[0];
}

function getWeekNumber(date) {
  const start = new Date(date.getFullYear(), 0, 1);
  const diff = (date - start + (start.getTimezoneOffset() - date.getTimezoneOffset()) * 60000) / 86400000;
  return Math.ceil((diff + start.getDay() + 1) / 7);
}

function getDateStr(d) {
  return d.toISOString().split('T')[0];
}

function ordinalWeekLabel(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00Z');
  const wom = Math.ceil(d.getUTCDate() / 7);
  const s = wom === 1 ? 'st' : wom === 2 ? 'nd' : wom === 3 ? 'rd' : 'th';
  return `${wom}${s} W`;
}

function monthLabel(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00Z');
  return d.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function countCommits(commits, appName, start, end) {
  return commits.filter(c => {
    if (c.app_name !== appName || !c.committed_at) return false;
    const d = c.committed_at.split('T')[0];
    return d >= start && d < end;
  }).length;
}

const TABS = [
  { key: 'today', label: 'Today', prevLabel: 'Yesterday' },
  { key: 'week', label: 'This Week', prevLabel: 'Last Week' },
];

export default function App() {
  const [checkins, setCheckins] = useState([]);
  const [commits, setCommits] = useState([]);
  const [changelog, setChangelog] = useState([]);
  const [bugs, setBugs] = useState([]);
  const [goals, setGoals] = useState([]);
  const [streaks, setStreaks] = useState([]);
  const [flags, setFlags] = useState([]);
  const [compareToday, setCompareToday] = useState({});
  const [compareWeek, setCompareWeek] = useState({});
  const [rollingTrends, setRollingTrends] = useState({});
  const [features, setFeatures] = useState([]);
  const [awContext, setAwContext] = useState(null);
  const [awProjectData, setAwProjectData] = useState({});
  const [awWeeklyData, setAwWeeklyData] = useState(null);
  const [awLastWeekData, setAwLastWeekData] = useState(null);
  const [awTopApps, setAwTopApps] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('week');
  const [weekOffset, setWeekOffset] = useState(0);
  const [compareExpanded, setCompareExpanded] = useState(false);
  const [changelogExpanded, setChangelogExpanded] = useState(false);

  const today = new Date();
  const todayStr = getDateStr(today);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const yesterdayStr = getDateStr(yesterday);

  const currentWeekStart = new Date(today);
  currentWeekStart.setDate(today.getDate() - today.getDay() + (today.getDay() === 0 ? -6 : 1));
  currentWeekStart.setHours(0, 0, 0, 0);

  const selectedWeekStart = new Date(currentWeekStart);
  selectedWeekStart.setDate(currentWeekStart.getDate() + weekOffset * 7);
  const weekStartStr = getDateStr(selectedWeekStart);
  const weekEnd = new Date(selectedWeekStart);
  weekEnd.setDate(selectedWeekStart.getDate() + 7);
  const weekEndStr = getDateStr(weekEnd);
  const lastWeekStart = new Date(selectedWeekStart);
  lastWeekStart.setDate(selectedWeekStart.getDate() - 7);
  const lastWeekStartStr = getDateStr(lastWeekStart);
  const weekNum = getWeekNumber(selectedWeekStart);

  const isDaily = tab === 'today';
  const curStart = isDaily ? todayStr : weekStartStr;
  const curEnd = isDaily ? getDateStr(new Date(today.getTime() + 86400000)) : weekEndStr;
  const prevStart = isDaily ? yesterdayStr : lastWeekStartStr;
  const prevEnd = isDaily ? todayStr : weekStartStr;

  useEffect(() => {
    async function load() {
      try {
        const base = 'https://sharperx-daily-ping.minza.workers.dev';
        const [dashboardResp, ...compareResp] = await Promise.all([
          fetch(base + '/dashboard'),
          ...APPS.map(a => fetch(base + '/api/compare/today/' + a.name)),
          ...APPS.map(a => fetch(base + '/api/compare/week/' + a.name)),
          ...APPS.map(a => fetch(base + '/api/compare/rolling/' + a.name + '?weeks=4')),
        ]);
        if (!dashboardResp.ok) throw new Error(await dashboardResp.text());
        const data = await dashboardResp.json();
        setCheckins(data.checkins || []);
        setCommits(data.commits || []);
        setChangelog(data.changelog || []);
        setBugs(data.bugs || []);
        setGoals(data.goals || []);
        setStreaks(data.streaks || []);
        setFlags(data.flags || []);

        const n = APPS.length;
        const todayData = {};
        for (let i = 0; i < n; i++) {
          if (compareResp[i].ok) todayData[APPS[i].name] = await compareResp[i].json();
        }
        setCompareToday(todayData);

        const weekData = {};
        for (let i = 0; i < n; i++) {
          const r = compareResp[n + i];
          if (r.ok) weekData[APPS[i].name] = await r.json();
        }
        setCompareWeek(weekData);

        const rollingData = {};
        for (let i = 0; i < n; i++) {
          const r = compareResp[2 * n + i];
          if (r.ok) rollingData[APPS[i].name] = await r.json();
        }
        setRollingTrends(rollingData);

        // features changelog
        try {
          const fResp = await fetch(base + '/api/changelog/features');
          if (fResp.ok) setFeatures((await fResp.json()).features || []);
        } catch (_) {}

        // AW context
        try {
          const awResp = await fetch(base + '/api/aw/context');
          if (awResp.ok) {
            const aw = await awResp.json();
            setAwContext(aw.summary);
            setAwTopApps(aw.topApps || {});
          }
        } catch (_) {}

        // AW per-project data
        const awProject = {};
        for (const app of APPS) {
          try {
            const r = await fetch(base + '/api/aw/project/' + app.name);
            if (r.ok) awProject[app.name] = await r.json();
          } catch (_) {}
        }
        setAwProjectData(awProject);

        // AW weekly data
        try {
          const r = await fetch(base + '/api/aw/weekly?week_start=' + weekStartStr);
          if (r.ok) {
            const w = await r.json();
            setAwWeeklyData({ ...w.this_week, app_days: w.app_days });
            setAwLastWeekData(w.last_week);
          }
        } catch (_) {}
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return <div className="app"><div className="loading">Loading...</div></div>;
  }

  if (error) {
    return <div className="app"><div className="error">Error: {error}</div></div>;
  }

  const activeTab = TABS.find(t => t.key === tab) || TABS[1];

  // Sort apps by activity (commits + checkins) in current period
  const sortedApps = [...APPS].sort((a, b) => {
    const aCommits = countCommits(commits, a.name, curStart, curEnd);
    const bCommits = countCommits(commits, b.name, curStart, curEnd);
    const aCheckins = checkins.filter(c => c.app_name === a.name && c.date >= curStart && c.date < curEnd).length;
    const bCheckins = checkins.filter(c => c.app_name === b.name && c.date >= curStart && c.date < curEnd).length;
    return (bCommits + bCheckins) - (aCommits + aCheckins);
  });

  return (
    <div className="app">
      <header className="header">
        <div className="header-top">
          <h1>SharperX</h1>
          {!isDaily && (
            <div className="week-nav">
              <button onClick={() => setWeekOffset(w => w - 1)}>&larr; {ordinalWeekLabel(getDateStr(new Date(selectedWeekStart.getTime() - 7 * 86400000)))}</button>
              <span className="week-label-nav">{ordinalWeekLabel(weekStartStr)} <span className="week-month-label">{monthLabel(weekStartStr)}</span></span>
              <button onClick={() => setWeekOffset(w => w + 1)} disabled={weekOffset >= 0}>
                {ordinalWeekLabel(getDateStr(new Date(selectedWeekStart.getTime() + 7 * 86400000)))} &rarr;
              </button>
            </div>
          )}
        </div>
        <div className="tabs">
          {TABS.map(t => (
            <button key={t.key} className={`tab ${tab === t.key ? 'active' : ''}`} onClick={() => setTab(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <div className="top-grid">
        <ContextPanel summary={awContext} topApps={awTopApps} />
        <AwWeeklyChart data={awWeeklyData} lastWeekData={awLastWeekData} />
        {sortedApps.some(a => rollingTrends[a.name]?.weeks) && (
          <section className="trends-section">
            <h2>Trends</h2>
            <div className="trends-grid">
              {sortedApps.map(app => {
                const data = rollingTrends[app.name]?.weeks;
                if (!data) return null;
                return (
                  <RollingTrendChart key={app.name} data={data} appColor={app.color} />
                );
              })}
            </div>
          </section>
        )}
      </div>

      <div className="columns">
        {sortedApps.map((app) => {
          const appCheckins = checkins.filter(c => c.app_name === app.name);
          const appCommits = commits.filter(c => c.app_name === app.name);
          return (
            <AppColumn
              key={app.name}
              app={app}
              checkins={appCheckins.filter(c => c.date >= curStart && c.date < curEnd)}
              prevCheckins={appCheckins.filter(c => c.date >= prevStart && c.date < prevEnd)}
              curCommits={countCommits(commits, app.name, curStart, curEnd)}
              prevCommits={countCommits(commits, app.name, prevStart, prevEnd)}
              bugs={bugs.filter(b => b.app_name === app.name)}
              goals={goals.filter(g => g.app_name === app.name)}
              streaks={streaks}
              flags={flags.filter(f => f.app_name === app.name)}
              curLabel={activeTab.label}
              prevLabel={activeTab.prevLabel}
              isDaily={isDaily}
              awData={awProjectData[app.name]}
            />
          );
        })}
      </div>

      <section className="comparison-section">
        <h2>Comparison &mdash; {activeTab.label} vs {activeTab.prevLabel}</h2>
        <div className="comparison-grid">
          {sortedApps.map(app => {
            const cd = isDaily ? compareToday[app.name] : compareWeek[app.name];
            if (!cd) return null;
            const current = isDaily ? cd.today : cd.this_week;
            const previous = isDaily ? cd.yesterday : cd.last_week;
            const metrics = isDaily
              ? ['hours', 'commits', 'features_shipped', 'bugs_found', 'bugs_fixed', 'additions', 'deletions']
              : ['total_hours', 'total_commits', 'features_shipped', 'bugs_found', 'bugs_fixed', 'additions', 'deletions', 'goal_achievement_rate', 'efficiency_score'];
            return (
              <ComparisonCard
                key={app.name}
                app={app.name}
                current={current}
                previous={previous}
                delta={cd.delta}
                label={app.display_name}
                metrics={metrics}
                showAll={compareExpanded}
              />
            );
          })}
        </div>
        <button className="compare-toggle" onClick={() => setCompareExpanded(e => !e)}>
          {compareExpanded ? 'Show less' : 'Show all'}
        </button>
      </section>

      <section className="comparison-section">
        <h2>Feature Changelog</h2>
        <div className="comparison-grid">
          {sortedApps.map(app => (
            <ProjectChangelog key={app.name} app={app} changelog={changelog} showAll={changelogExpanded} />
          ))}
        </div>
        <button className="compare-toggle" onClick={() => setChangelogExpanded(e => !e)}>
          {changelogExpanded ? 'Show less' : 'Show all'}
        </button>
      </section>

      <section className="logs">
        <h2>Recent Check-ins</h2>
        <CheckinTable checkins={checkins} />
      </section>
    </div>
  );
}
