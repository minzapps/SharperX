import { useState, useEffect } from 'react';
import { query } from './turso';
import { APPS } from './constants';
import AppColumn from './components/AppColumn';
import CheckinTable from './components/CheckinTable';
import CommitCount from './components/CommitCount';

export default function App() {
  const [checkins, setCheckins] = useState([]);
  const [commits, setCommits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    async function load() {
      try {
        const [checkinRows, commitRows] = await Promise.all([
          query(`SELECT c.*, a.display_name, a.color, a.name as app_name
            FROM checkins c JOIN apps a ON c.app_id = a.id
            ORDER BY c.date DESC, c.created_at DESC LIMIT 50`),
          query(`SELECT co.*, a.display_name, a.name as app_name, a.color
            FROM commits co JOIN apps a ON co.app_id = a.id
            ORDER BY co.committed_at DESC LIMIT 100`),
        ]);
        setCheckins(checkinRows);
        setCommits(commitRows);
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

  return (
    <div className="app">
      <header className="header">
        <h1>SharperX</h1>
        <div className="commit-summary">
          {APPS.map((app) => (
            <CommitCount key={app.name} app={app} commits={commits} />
          ))}
        </div>
      </header>

      <div className="columns">
        {APPS.map((app) => (
          <AppColumn
            key={app.name}
            app={app}
            checkins={checkins.filter((c) => c.app_name === app.name)}
          />
        ))}
      </div>

      <section className="logs">
        <h2>Recent Check-ins</h2>
        <CheckinTable checkins={checkins} />
      </section>
    </div>
  );
}
