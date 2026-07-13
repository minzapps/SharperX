import { Link } from 'react-router-dom';
import { useData } from '../context/SharperxContext';
import { APPS } from '../constants';
import RollingTrendChart from '../components/RollingTrendChart';
import AwWeeklyChart from '../components/AwWeeklyChart';

function DeltaPill({ value, suffix }) {
  if (value == null || value === '-') return <span className="delta-pill delta-flat">—</span>;
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(num)) return <span className="delta-pill delta-flat">—</span>;
  const cls = num > 0 ? 'delta-positive' : num < 0 ? 'delta-negative' : 'delta-flat';
  const sign = num > 0 ? '+' : '';
  return <span className={`delta-pill ${cls}`}>{sign}{num.toFixed(1)}{suffix || ''}</span>;
}

const METRICS = [
  { key: 'total_hours', label: 'Hours' },
  { key: 'total_commits', label: 'Commits' },
  { key: 'features_shipped', label: 'Features' },
  { key: 'bugs', label: 'Bugs (found/fixed)' },
  { key: 'additions', label: 'Additions' },
  { key: 'deletions', label: 'Deletions' },
  { key: 'goal_achievement_rate', label: 'Goal Rate', suffix: '%' },
  { key: 'efficiency_score', label: 'Efficiency', suffix: '%' },
];

export default function WeeklyPage() {
  const data = useData();

  const flagsAll = data.flags || [];
  const criticalFlags = flagsAll.filter(f => f.severity === 'critical');
  const warningFlags = flagsAll.filter(f => f.severity === 'warning');

  return (
    <>
      <Link to="/" className="back-link">&larr; Dashboard</Link>
      <header className="header">
        <h1>Weekly Comparison</h1>
      </header>

      <div className="top-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <AwWeeklyChart data={data.awWeeklyData} lastWeekData={data.awLastWeekData} />
        <section className="context-panel">
          <h2>Red Flag Summary</h2>
          {criticalFlags.length === 0 && warningFlags.length === 0 && (
            <div className="context-empty">No active flags</div>
          )}
          {criticalFlags.map(f => (
            <div key={f.id} className="flag flag-critical" style={{ marginBottom: 4 }}>
              <strong>{f.flag_type}</strong> — {f.app_name}: {f.message}
            </div>
          ))}
          {warningFlags.map(f => (
            <div key={f.id} className="flag flag-warning" style={{ marginBottom: 4 }}>
              <strong>{f.flag_type}</strong> — {f.app_name}: {f.message}
            </div>
          ))}
        </section>
      </div>

      <section className="comparison-section">
        <h2>This Week vs Last Week</h2>
        <div style={{ background: '#1a1a1a', borderRadius: 12, padding: 16, overflowX: 'auto' }}>
          <table className="checkin-table">
            <thead>
              <tr>
                <th>Metric</th>
                {APPS.map(a => <th key={a.name} style={{ color: a.color }}>{a.display_name}</th>)}
              </tr>
            </thead>
            <tbody>
              {METRICS.map(m => {
                const rows = APPS.map(a => {
                  const cd = data.compareWeek[a.name];
                  if (!cd) return { val: '-', del: null };
                const cur = cd.this_week?.[m.key];
              const prev = cd.last_week?.[m.key];
              const del = cd.delta?.[m.key];
              let val;
              if (m.key === 'bugs') {
                const fCur = cd.this_week?.bugs_found ?? 0;
                const fPrev = cd.last_week?.bugs_fixed ?? 0;
                val = `${fCur}/${cd.this_week?.bugs_fixed ?? 0}`;
              } else {
                val = cur != null ? (typeof cur === 'number' ? cur.toFixed(1) : cur) : '-';
              }
                  return { val: val + (m.suffix || ''), del };
                });
                return (
                  <tr key={m.key}>
                    <td className="metric-name">{m.label}</td>
                    {rows.map((r, i) => (
                      <td key={i}>
                        <span className="col-current">{r.val}</span>
                        {r.del != null && <DeltaPill value={r.del} suffix={m.suffix} />}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="trends-section">
        <h2>4-Week Rolling Trends</h2>
        <div className="trends-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
          {APPS.map(app => {
            const trend = data.rollingTrends[app.name]?.weeks;
            if (!trend) return null;
            return <RollingTrendChart key={app.name} data={trend} appColor={app.color} />;
          })}
        </div>
      </section>
    </>
  );
}
