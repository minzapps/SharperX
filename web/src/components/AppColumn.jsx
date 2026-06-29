/**
 * AppColumn — one column per app showing weekly hours and recent check-ins
 */

export default function AppColumn({ app, checkins }) {
  const weekHours = checkins
    .filter((c) => isThisWeek(c.date))
    .reduce((sum, c) => sum + (parseFloat(c.focus_hours) || 0), 0);

  const recent = checkins.slice(0, 5);

  return (
    <div className="app-column">
      <h2 style={{ borderBottomColor: app.color, color: app.color }}>
        {app.emoji} {app.display}
      </h2>
      <div className="week-hours" style={{ color: app.color }}>
        {weekHours.toFixed(1)}
      </div>
      <div className="week-label">hours this week (target: {weekHours > 0 ? '—' : '—'})</div>
      {recent.length === 0 ? (
        <div style={{ color: '#555', fontSize: 13, paddingTop: 8 }}>No check-ins yet</div>
      ) : (
        recent.map((c) => (
          <div key={c.id} className="checkin-item">
            <div className="date">{c.date}</div>
            <div><span className="hours">{c.focus_hours}hrs</span>{c.shipped ? ` — ${c.shipped}` : ''}</div>
            {c.blocked ? <div style={{ color: '#ef4444', fontSize: 12 }}>⛔ Blocked{c.blocked_reason ? `: ${c.blocked_reason}` : ''}</div> : null}
          </div>
        ))
      )}
    </div>
  );
}

function isThisWeek(dateStr) {
  const d = new Date(dateStr);
  const now = new Date();
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - now.getDay() + (now.getDay() === 0 ? -6 : 1));
  startOfWeek.setHours(0, 0, 0, 0);
  return d >= startOfWeek;
}
