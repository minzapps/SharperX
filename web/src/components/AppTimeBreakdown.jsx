function fmtHrs(h) {
  if (!h || h === 0) return '0hrs';
  return h.toFixed(1) + 'hrs';
}

export default function AppTimeBreakdown({ data, appColor }) {
  if (!data) return null;

  const hasAw = data.today_hrs > 0 || data.week_hrs > 0;
  const direction = data.direction === 'up' ? '\u{1F4C8}' : data.direction === 'down' ? '\u{1F4C9}' : '';

  return (
    <div className="aw-breakdown">
      <div className="aw-breakdown-header">Time breakdown</div>

      <div className="aw-period-row">
        <span className="aw-period-label">Today</span>
        <span className="aw-period-value">{fmtHrs(data.today_hrs)}</span>
      </div>
      <div className="aw-period-row">
        <span className="aw-period-label">This week</span>
        <span className="aw-period-value">{fmtHrs(data.week_hrs)}</span>
        {data.week_delta_pct !== 0 && (
          <span className="aw-period-delta" style={{ color: data.week_delta_pct > 0 ? '#22c55e' : '#ef4444' }}>
            {data.week_delta_pct > 0 ? '+' : ''}{data.week_delta_pct}% {direction}
          </span>
        )}
      </div>
      <div className="aw-period-row">
        <span className="aw-period-label">Last week</span>
        <span className="aw-period-value">{fmtHrs(data.last_week_hrs)}</span>
      </div>

      {data.top_apps && data.top_apps.length > 0 && (
        <div className="aw-top-apps">
          <div className="aw-top-header">Top apps used:</div>
          {data.top_apps.map((t, i) => (
            <div key={i} className="aw-top-row">
              <span className="aw-top-dot" style={{ background: appColor }} />
              <span className="aw-top-app">{t.app}</span>
              <span className="aw-top-mins">{t.mins}m</span>
            </div>
          ))}
        </div>
      )}

      <div className="aw-comparison">
        <div className="aw-top-header">vs estimates:</div>
        <div className="aw-comp-row">
          <span className="aw-comp-label">AW says</span>
          <span className="aw-comp-value">{fmtHrs(data.comparison.aw_hrs)}</span>
        </div>
        <div className="aw-comp-row">
          <span className="aw-comp-label">Git est</span>
          <span className="aw-comp-value">{fmtHrs(data.comparison.git_est_hrs)}</span>
        </div>
        <div className="aw-comp-row">
          <span className="aw-comp-label">Manual</span>
          <span className="aw-comp-value">{fmtHrs(data.comparison.manual_hrs)}</span>
        </div>
      </div>

      {!hasAw && (
        <div className="aw-no-data">No AW data today</div>
      )}
    </div>
  );
}
