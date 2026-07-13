import { useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, Legend } from 'recharts';

const COLORS = ['#6C63FF', '#FF6B6B', '#4ECDC4', '#FFD93D', '#FF8C42', '#95E1D3', '#F38181', '#AA96DA', '#FCBAD3', '#A8D8EA'];

export default function OCStatsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [view, setView] = useState('overview');

  const base = 'https://sharperx-oc-stats.minza.workers.dev';

  useState(() => {
    Promise.all([
      fetch(base + '/daily?limit=30').then(r => r.json()),
      fetch(base + '/models').then(r => r.json()),
      fetch(base + '/data').then(r => r.json()),
    ]).then(([daily, models, data]) => {
      setData({ daily, models, ...data });
    }).catch(e => setError(e.message))
    .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="app"><div className="loading">Loading stats...</div></div>;
  if (error) return <div className="app"><div className="error">Error: {error}</div></div>;
  if (!data) return <div className="app"><div className="loading">No data</div></div>;

  const { daily, models, snapshots, latestModels } = data;
  const totalCost = models.reduce((s, m) => s + (m.cost || 0), 0);
  const totalTokens = models.reduce((s, m) => s + (m.total || 0), 0);
  const topModel = models.length > 0 ? models[0] : null;
  const recentSnapshots = (snapshots || []).slice(0, 7).reverse();

  return (
    <>
      <header className="header">
        <div className="header-top">
          <h1>AI Token Usage</h1>
          <div className="tabs">
            <button className={`tab ${view === 'overview' ? 'active' : ''}`} onClick={() => setView('overview')}>Overview</button>
            <button className={`tab ${view === 'models' ? 'active' : ''}`} onClick={() => setView('models')}>Models</button>
            <button className={`tab ${view === 'trends' ? 'active' : ''}`} onClick={() => setView('trends')}>Trends</button>
          </div>
        </div>
      </header>

      <div className="aw-weekly-metrics">
        <div className="aw-weekly-metric">
          <span className="aw-weekly-label">Total Cost</span>
          <span className="aw-weekly-value">${totalCost.toFixed(2)}</span>
        </div>
        <div className="aw-weekly-metric">
          <span className="aw-weekly-label">Total Tokens</span>
          <span className="aw-weekly-value">{(totalTokens / 1000000).toFixed(1)}M</span>
        </div>
        <div className="aw-weekly-metric">
          <span className="aw-weekly-label">Models Used</span>
          <span className="aw-weekly-value">{models.length}</span>
        </div>
        <div className="aw-weekly-metric">
          <span className="aw-weekly-label">Top Model</span>
          <span className="aw-weekly-value">{topModel ? topModel.model.split('/').pop().slice(0, 20) : '-'}</span>
        </div>
      </div>

      {view === 'overview' && (
        <>
          <section className="chart-section">
            <h2>Daily Cost</h2>
            <div className="chart-container">
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={daily}>
                  <XAxis dataKey="date" tick={{ fill: '#888', fontSize: 11 }} tickFormatter={v => v.slice(5)} />
                  <YAxis tick={{ fill: '#888', fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: '#1a1a1a', border: 'none', borderRadius: 8, fontSize: 13 }} />
                  <Bar dataKey="total_cost" fill="#6C63FF" radius={[4, 4, 0, 0]} name="Cost ($)" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="chart-section">
            <h2>Daily Tokens</h2>
            <div className="chart-container">
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={daily}>
                  <XAxis dataKey="date" tick={{ fill: '#888', fontSize: 11 }} tickFormatter={v => v.slice(5)} />
                  <YAxis tick={{ fill: '#888', fontSize: 11 }} tickFormatter={v => (v / 1000000).toFixed(1) + 'M'} />
                  <Tooltip contentStyle={{ background: '#1a1a1a', border: 'none', borderRadius: 8, fontSize: 13 }} />
                  <Bar dataKey="total_tokens" fill="#4ECDC4" radius={[4, 4, 0, 0]} name="Tokens" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {daily.length > 0 && (
            <section className="chart-section">
              <h2>Last 7 Days</h2>
              <table className="checkin-table" style={{ width: '100%' }}>
                <thead>
                  <tr><th>Date</th><th>Cost</th><th>Tokens</th><th>Requests</th><th>Models</th></tr>
                </thead>
                <tbody>
                  {recentSnapshots.map(s => (
                    <tr key={s.date}>
                      <td>{s.date}</td>
                      <td>${parseFloat(s.total_cost || 0).toFixed(2)}</td>
                      <td>{(parseInt(s.total_tokens || 0) / 1000000).toFixed(2)}M</td>
                      <td>{s.total_requests || 0}</td>
                      <td>{s.model_count || 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>
      )}

      {view === 'models' && (
        <>
          <section className="chart-section">
            <h2>Cost by Model</h2>
            <div className="chart-container">
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie data={models} dataKey="cost" nameKey="model" cx="50%" cy="50%" outerRadius={100} label={({ model, percent }) => `${model.split('/').pop().slice(0, 15)} ${(percent * 100).toFixed(0)}%`}>
                    {models.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: '#1a1a1a', border: 'none', borderRadius: 8 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="chart-section">
            <h2>Model Breakdown</h2>
            <div className="chart-container">
              <ResponsiveContainer width="100%" height={Math.max(200, models.length * 40)}>
                <BarChart data={models} layout="vertical" margin={{ left: 120 }}>
                  <XAxis type="number" tick={{ fill: '#888', fontSize: 11 }} />
                  <YAxis dataKey="model" type="category" tick={{ fill: '#888', fontSize: 11 }} tickFormatter={v => v.split('/').pop().slice(0, 18)} />
                  <Tooltip contentStyle={{ background: '#1a1a1a', border: 'none', borderRadius: 8 }} />
                  <Bar dataKey="cost" fill="#FF6B6B" radius={[0, 4, 4, 0]} name="Cost ($)" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="chart-section">
            <h2>All Models</h2>
            <table className="stats-table">
              <thead>
                <tr><th>Model</th><th>Input</th><th>Output</th><th>Cache Read</th><th>Total</th><th>Cost</th></tr>
              </thead>
              <tbody>
                {models.map(m => (
                  <tr key={m.model}>
                    <td>{m.model.split('/').pop()}</td>
                    <td>{(parseInt(m.input || 0) / 1000).toFixed(0)}K</td>
                    <td>{(parseInt(m.output || 0) / 1000).toFixed(0)}K</td>
                    <td>{(parseInt(m.cache_read || 0) / 1000).toFixed(0)}K</td>
                    <td>{(parseInt(m.total || 0) / 1000000).toFixed(2)}M</td>
                    <td>${parseFloat(m.cost || 0).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      {view === 'trends' && daily.length > 1 && (
        <>
          <section className="chart-section">
            <h2>Cost Trend</h2>
            <div className="chart-container">
              <ResponsiveContainer width="100%" height={250}>
                <LineChart data={daily}>
                  <XAxis dataKey="date" tick={{ fill: '#888', fontSize: 11 }} tickFormatter={v => v.slice(5)} />
                  <YAxis tick={{ fill: '#888', fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: '#1a1a1a', border: 'none', borderRadius: 8 }} />
                  <Line type="monotone" dataKey="total_cost" stroke="#6C63FF" strokeWidth={2} dot={false} name="Cost ($)" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="chart-section">
            <h2>Token Trend (Input vs Output)</h2>
            <div className="chart-container">
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={daily}>
                  <XAxis dataKey="date" tick={{ fill: '#888', fontSize: 11 }} tickFormatter={v => v.slice(5)} />
                  <YAxis tick={{ fill: '#888', fontSize: 11 }} tickFormatter={v => (v / 1000000).toFixed(1) + 'M'} />
                  <Tooltip contentStyle={{ background: '#1a1a1a', border: 'none', borderRadius: 8 }} />
                  <Bar dataKey="total_input" stackId="a" fill="#6C63FF" name="Input" />
                  <Bar dataKey="total_output" stackId="a" fill="#4ECDC4" name="Output" />
                  <Bar dataKey="total_cache_read" stackId="a" fill="#FFD93D" name="Cache Read" />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </>
      )}
    </>
  );
}
