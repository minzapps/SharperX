import { useParams, Link } from 'react-router-dom';
import { useData } from '../context/SharperxContext';
import { APPS } from '../constants';
import ComparisonCard from '../components/ComparisonCard';
import RollingTrendChart from '../components/RollingTrendChart';
import CheckinTable from '../components/CheckinTable';

export default function AppDetailPage() {
  const { name } = useParams();
  const data = useData();
  const app = APPS.find(a => a.name === name);
  if (!app) return <div className="error">App "{name}" not found</div>;

  const appBugs = data.bugs.filter(b => b.app_name === app.name);
  const appFlags = data.flags.filter(f => f.app_name === app.name);
  const appCheckins = data.checkins.filter(c => c.app_name === app.name);
  const appCommits = data.commits.filter(c => c.app_name === app.name);
  const cdWeek = data.compareWeek[app.name];
  const cdToday = data.compareToday[app.name];
  const trend = data.rollingTrends[app.name]?.weeks;

  return (
    <>
      <Link to="/" className="back-link">&larr; Dashboard</Link>
      <header className="header">
        <h1 style={{ borderLeft: `4px solid ${app.color}`, paddingLeft: 12 }}>
          {app.display_name}
        </h1>
      </header>

      <div className="top-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
        {cdWeek && (
          <ComparisonCard
            app={app.name}
            current={cdWeek.this_week}
            previous={cdWeek.last_week}
            delta={cdWeek.delta}
            label={`${app.display_name} — This Week vs Last Week`}
            metrics={['total_hours', 'total_commits', 'features_shipped', 'bugs_found', 'bugs_fixed', 'additions', 'deletions', 'goal_achievement_rate', 'efficiency_score']}
            showAll={true}
          />
        )}
        {cdToday && (
          <ComparisonCard
            app={app.name}
            current={cdToday.today}
            previous={cdToday.yesterday}
            delta={cdToday.delta}
            label={`${app.display_name} — Today vs Yesterday`}
            metrics={['hours', 'commits', 'features_shipped', 'bugs_found', 'bugs_fixed', 'additions', 'deletions']}
            showAll={true}
          />
        )}
      </div>

      {trend && (
        <section className="trends-section">
          <h2>4-Week Rolling Trend</h2>
          <div className="trends-grid" style={{ gridTemplateColumns: '1fr' }}>
            <RollingTrendChart data={trend} appColor={app.color} />
          </div>
        </section>
      )}

      {appBugs.length > 0 && (
        <section className="comparison-section">
          <h2>Open Bugs ({appBugs.filter(b => b.status === 'open').length})</h2>
          <div style={{ background: '#1a1a1a', borderRadius: 12, padding: 16 }}>
            {appBugs.filter(b => b.status === 'open').map(b => (
              <div key={b.id} className="checkin-item" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>{b.title}</span>
                <span className="date">{b.severity}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {appFlags.length > 0 && (
        <section className="comparison-section">
          <h2>Blindspot Flags</h2>
          <div className="flags-section">
            {appFlags.map(f => (
              <div key={f.id} className={`flag flag-${f.severity}`}>
                <strong>{f.flag_type}</strong> — {f.message}
                <span className="date" style={{ float: 'right' }}>{f.date}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="logs">
        <h2>Check-ins ({appCheckins.length})</h2>
        <CheckinTable checkins={appCheckins} />
      </section>
    </>
  );
}
