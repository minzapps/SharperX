import { useState } from 'react';
import AppTimeBreakdown from './AppTimeBreakdown';

function delta(v, prev) {
  if (prev === 0 && v === 0) return '—';
  if (prev === 0) return '↑new';
  const pct = Math.round(((v - prev) / prev) * 100);
  if (pct === 0) return '→0%';
  return pct > 0 ? `↑${pct}%` : `↓${Math.abs(pct)}%`;
}

function num(v) { return isNaN(v) ? 0 : v; }

export default function AppColumn({ app, checkins, prevCheckins, curCommits, prevCommits, curFeatures, prevFeatures, goals, streaks, flags, curLabel, prevLabel, isDaily, awData, changelog }) {
  const [showEstimates, setShowEstimates] = useState(false);
  const hours = num(checkins.reduce((s, c) => s + num(parseFloat(c.focus_hours)), 0));
  const prevHours = num(prevCheckins.reduce((s, c) => s + num(parseFloat(c.focus_hours)), 0));
  const bugsFound = num(checkins.reduce((s, c) => s + num(parseInt(c.bugs_found)), 0));
  const prevBugsFound = num(prevCheckins.reduce((s, c) => s + num(parseInt(c.bugs_found)), 0));
  const bugsFixed = num(checkins.reduce((s, c) => s + num(parseInt(c.bugs_fixed)), 0));
  const prevBugsFixed = num(prevCheckins.reduce((s, c) => s + num(parseInt(c.bugs_fixed)), 0));
  const bugsTotal = bugsFound + bugsFixed;
  const prevBugsTotal = prevBugsFound + prevBugsFixed;
  const appStreak = streaks.find(s => s.app_name === app.name);
  const currentStreak = appStreak?.current_streak || 0;
  const recent = checkins.slice(0, 5);

  const appChangelog = (changelog || []).filter(c => c.app_name === app.name);
  const chVisible = appChangelog.slice(0, 5);

  return (
    <div className="app-column">
      <h2 style={{ borderBottomColor: app.color }}>
        <a href={app.repo} target="_blank" rel="noopener noreferrer" className="app-link" style={{ color: app.color }}>
          {app.emoji} {app.display}
        </a>
        {currentStreak > 0 && <span className="streak-badge">🔥{currentStreak}</span>}
      </h2>

      <div className="metrics-grid">
        <div className="metric">
          <div className="metric-value" style={{ color: app.color }}>{hours.toFixed(1)}</div>
          <div className="metric-label">hours <span className="delta">{delta(hours, prevHours)}</span></div>
        </div>
        <div className="metric">
          <div className="metric-value">{curCommits}</div>
          <div className="metric-label">commits <span className="delta">{delta(curCommits, prevCommits)}</span></div>
        </div>
        <div className="metric">
          <div className="metric-value">{bugsFound} / {bugsFixed}</div>
          <div className="metric-label">bugs <span className="delta">{delta(bugsTotal, prevBugsTotal)}</span></div>
        </div>
        {curFeatures > 0 && (
          <div className="metric">
            <div className="metric-value">{curFeatures}</div>
            <div className="metric-label">features <span className="delta">{delta(curFeatures, prevFeatures)}</span></div>
          </div>
        )}
      </div>

      <div className="progress-bar-bg">
        <div className="progress-bar-fill" style={{ width: `${Math.min(100, (hours / 14) * 100)}%`, background: app.color }} />
      </div>
      <div className="week-label">{hours.toFixed(1)}h / 14h target ({curLabel})</div>

      <div className="compare-row">
        <span>{prevLabel}: {prevHours.toFixed(1)}h / {prevCommits} commits</span>
        <span className="delta">{delta(hours, prevHours)}</span>
      </div>

      {recent.length === 0 ? (
        <div className="no-data">No check-ins {isDaily ? 'today' : 'this week'}</div>
      ) : (
        recent.slice(0, 3).map((c) => (
          <div key={c.id} className="checkin-item">
            <div className="checkin-item-header">
              <span className="date">{c.date}</span>
              <span className="hours">{c.focus_hours}hrs</span>
            </div>
            {c.shipped && <div className="shipped-text">{c.shipped}</div>}
          </div>
        ))
      )}

      {appChangelog.length > 0 && (
        <div className="project-changelog-inline">
          <div className="changelog-section-label">Changelog</div>
          {chVisible.map((c, i) => (
            <div key={c.id || i} className="project-changelog-item">
              <span className={`project-changelog-type type-${c.type}`}>{c.type}</span>
              <span className="project-changelog-desc">{c.description}</span>
            </div>
          ))}
        </div>
      )}

      <button className="estimates-toggle" onClick={() => setShowEstimates(e => !e)}>
        {showEstimates ? 'Hide estimates' : 'Show estimates'}
      </button>
      {showEstimates && <AppTimeBreakdown data={awData} appColor={app.color} />}
    </div>
  );
}
