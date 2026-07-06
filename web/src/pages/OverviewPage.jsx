import { useState } from 'react';
import { useData } from '../context/SharperxContext';
import { APPS } from '../constants';
import AppColumn from '../components/AppColumn';
import CheckinTable from '../components/CheckinTable';
import ComparisonCard from '../components/ComparisonCard';
import RollingTrendChart from '../components/RollingTrendChart';
import ProjectChangelog from '../components/ProjectChangelog';
import ContextPanel from '../components/ContextPanel';
import AwWeeklyChart from '../components/AwWeeklyChart';
import { getDateStr, getWeekStart, getWeekNumber, ordinalWeekLabel, monthLabel, countCommits } from '../utils';

const TABS = [
  { key: 'today', label: 'Today', prevLabel: 'Yesterday' },
  { key: 'week', label: 'This Week', prevLabel: 'Last Week' },
];

export default function OverviewPage() {
  const data = useData();
  const [tab, setTab] = useState('week');
  const [weekOffset, setWeekOffset] = useState(0);
  const [compareExpanded, setCompareExpanded] = useState(false);
  const [changelogExpanded, setChangelogExpanded] = useState(false);

  const today = new Date();
  const todayStr = getDateStr(today);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const yesterdayStr = getDateStr(yesterday);

  const currentWeekStart = getWeekStart(today);
  const selectedWeekStart = new Date(currentWeekStart);
  selectedWeekStart.setDate(currentWeekStart.getDate() + weekOffset * 7);
  const weekStartStr = getDateStr(selectedWeekStart);
  const weekEnd = new Date(selectedWeekStart);
  weekEnd.setDate(selectedWeekStart.getDate() + 7);
  const weekEndStr = getDateStr(weekEnd);
  const lastWeekStart = new Date(selectedWeekStart);
  lastWeekStart.setDate(selectedWeekStart.getDate() - 7);
  const lastWeekStartStr = getDateStr(lastWeekStart);

  const isDaily = tab === 'today';
  const curStart = isDaily ? todayStr : weekStartStr;
  const curEnd = isDaily ? getDateStr(new Date(today.getTime() + 86400000)) : weekEndStr;
  const prevStart = isDaily ? yesterdayStr : lastWeekStartStr;
  const prevEnd = isDaily ? todayStr : weekStartStr;

  const activeTab = TABS.find(t => t.key === tab) || TABS[1];

  const sortedApps = [...APPS].sort((a, b) => {
    const aCommits = countCommits(data.commits, a.name, curStart, curEnd);
    const bCommits = countCommits(data.commits, b.name, curStart, curEnd);
    const aCheckins = data.checkins.filter(c => c.app_name === a.name && c.date >= curStart && c.date < curEnd).length;
    const bCheckins = data.checkins.filter(c => c.app_name === b.name && c.date >= curStart && c.date < curEnd).length;
    return (bCommits + bCheckins) - (aCommits + aCheckins);
  });

  return (
    <>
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
        <ContextPanel summary={data.awContext} topApps={data.awTopApps} date={data.awContextDate} />
        <AwWeeklyChart data={data.awWeeklyData} lastWeekData={data.awLastWeekData} />
        {sortedApps.some(a => data.rollingTrends[a.name]?.weeks) && (
          <section className="trends-section">
            <h2>Trends</h2>
            <div className="trends-grid">
              {sortedApps.map(app => {
                const trend = data.rollingTrends[app.name]?.weeks;
                if (!trend) return null;
                return <RollingTrendChart key={app.name} data={trend} appColor={app.color} />;
              })}
            </div>
          </section>
        )}
      </div>

      <div className="columns">
        {sortedApps.map(app => {
          const appCheckins = data.checkins.filter(c => c.app_name === app.name);
          return (
            <AppColumn
              key={app.name}
              app={app}
              checkins={appCheckins.filter(c => c.date >= curStart && c.date < curEnd)}
              prevCheckins={appCheckins.filter(c => c.date >= prevStart && c.date < prevEnd)}
              curCommits={countCommits(data.commits, app.name, curStart, curEnd)}
              prevCommits={countCommits(data.commits, app.name, prevStart, prevEnd)}
              bugs={data.bugs.filter(b => b.app_name === app.name)}
              goals={data.goals.filter(g => g.app_name === app.name)}
              streaks={data.streaks}
              flags={data.flags.filter(f => f.app_name === app.name)}
              curLabel={activeTab.label}
              prevLabel={activeTab.prevLabel}
              isDaily={isDaily}
              awData={data.awProjectData[app.name]}
            />
          );
        })}
      </div>

      <section className="comparison-section">
        <h2>Comparison &mdash; {activeTab.label} vs {activeTab.prevLabel}</h2>
        <div className="comparison-grid">
          {sortedApps.map(app => {
            const cd = isDaily ? data.compareToday[app.name] : data.compareWeek[app.name];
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
            <ProjectChangelog key={app.name} app={app} changelog={data.changelog} showAll={changelogExpanded} />
          ))}
        </div>
        <button className="compare-toggle" onClick={() => setChangelogExpanded(e => !e)}>
          {changelogExpanded ? 'Show less' : 'Show all'}
        </button>
      </section>

      <section className="logs">
        <h2>Recent Check-ins</h2>
        <CheckinTable checkins={data.checkins} />
      </section>
    </>
  );
}
