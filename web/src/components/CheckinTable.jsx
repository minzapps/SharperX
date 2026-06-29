/**
 * CheckinTable — raw log of recent check-ins in table format
 */

export default function CheckinTable({ checkins }) {
  if (checkins.length === 0) {
    return <div style={{ color: '#555', padding: '16px 0' }}>No check-ins recorded yet.</div>;
  }

  return (
    <table className="checkin-table">
      <thead>
        <tr>
          <th>Date</th>
          <th>App</th>
          <th>Hours</th>
          <th>Shipped</th>
          <th>Bugs</th>
          <th>Talks</th>
          <th>Blocked</th>
        </tr>
      </thead>
      <tbody>
        {checkins.map((c) => (
          <tr key={c.id}>
            <td>{c.date}</td>
            <td>
              <span
                className="app-badge"
                style={{ background: c.color + '22', color: c.color }}
              >
                {c.app_name}
              </span>
            </td>
            <td>{c.focus_hours}</td>
            <td style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {c.shipped || '—'}
            </td>
            <td>{c.bugs_found > 0 || c.bugs_fixed > 0 ? `${c.bugs_found}F / ${c.bugs_fixed}X` : '—'}</td>
            <td>{c.user_talks || '—'}</td>
            <td>{c.blocked ? '⛔' : '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
