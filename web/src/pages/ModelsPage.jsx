import { useState, useEffect } from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis } from 'recharts';

const COLORS = ['#6C63FF', '#FF6B6B', '#4ECDC4', '#FFD93D', '#FF8C42', '#95E1D3', '#F38181', '#AA96DA', '#FCBAD3', '#A8D8EA'];
const SOURCE_COLORS = { opencode: '#6C63FF', 'claude-code': '#FF8C42', 'claude-desktop': '#888', 'vs-code': '#007ACC', codex: '#FF6B6B', antigravity: '#00BFFF' };
const SOURCE_LABELS = { opencode: 'OpenCode', 'claude-code': 'Claude Code', 'claude-desktop': 'Claude Code', 'vs-code': 'VS Code', codex: 'Codex', antigravity: 'Antigravity' };
const BASE = 'https://sharperx-oc-stats.minza.workers.dev';

function fmt(n) { return (n / 1000000).toFixed(1) + 'M'; }
function fmtK(n) { return (n / 1000).toFixed(0) + 'K'; }
function fmtCost(n) { return '$' + parseFloat(n || 0).toFixed(2); }
function shortName(model) { return model.split('/').pop().slice(0, 22); }

function SourceBadge({ source }) {
  const color = SOURCE_COLORS[source] || '#888';
  const label = SOURCE_LABELS[source] || source;
  return <span style={{ background: color + '22', color, border: `1px solid ${color}44`, borderRadius: 4, padding: '1px 6px', fontSize: 10, fontWeight: 600 }}>{label}</span>;
}

export default function ModelsPage() {
  const [models, setModels] = useState([]);
  const [daily, setDaily] = useState([]);
  const [latestDate, setLatestDate] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([
      fetch(BASE + '/models').then(r => r.json()),
      fetch(BASE + '/data').then(r => r.json()),
      fetch(BASE + '/daily?limit=30').then(r => r.json()),
    ])
      .then(([m, data, dl]) => {
        setModels(m);
        setLatestDate(dl[dl.length - 1]?.date || '');
        setDaily(dl);
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="app"><div className="loading">Loading models...</div></div>;
  if (error) return <div className="app"><div className="error">Error: {error}</div></div>;

  // Source summary — static list so tabs show even without data
  const sources = Object.keys(SOURCE_LABELS);

  // Filter by source
  const filtered = sourceFilter === 'all' ? models : models.filter(m => m.source === sourceFilter);
  const hasData = filtered.length > 0;

  const totalCost = filtered.reduce((s, m) => s + (m.cost || 0), 0);
  const totalTokens = filtered.reduce((s, m) => s + (m.total || 0), 0);
  const totalInput = filtered.reduce((s, m) => s + (m.input || 0), 0);
  const totalOutput = filtered.reduce((s, m) => s + (m.output || 0), 0);

  // Cost per model (aggregated across sources)
  const costByModel = filtered
    .map(m => ({ model: shortName(m.model), cost: parseFloat(m.cost || 0), total: parseInt(m.total || 0), source: m.source }))
    .filter(m => m.total > 0)
    .sort((a, b) => b.cost - a.cost);

  // Token usage per model
  const tokenByModel = filtered
    .map(m => ({ model: shortName(m.model), tokens: parseInt(m.total || 0), input: parseInt(m.input || 0), output: parseInt(m.output || 0), cache: parseInt(m.cache_read || 0), source: m.source }))
    .filter(m => m.tokens > 0)
    .sort((a, b) => b.tokens - a.tokens);

  // Daily cost trend
  const costTrend = daily.map(d => ({ date: d.date.slice(5), cost: parseFloat(d.total_cost || 0) })).filter(d => d.cost > 0);

  // Source summary — static list so tabs show even without data
  const sources = Object.keys(SOURCE_LABELS);

  return (
    <>
      <header className="header">
        <h1>AI Models</h1>
        <p style={{ color: '#888', fontSize: 13 }}>
          Usage across all AI tools{latestDate ? ` — last updated ${latestDate}` : ''}
        </p>
      </header>

      {/* Source tabs */}
      <div className="tabs" style={{ marginBottom: 16 }}>
        <button className={`tab ${sourceFilter === 'all' ? 'active' : ''}`} onClick={() => setSourceFilter('all')}>All</button>
        {sources.map(s => (
          <button key={s} className={`tab ${sourceFilter === s ? 'active' : ''}`} onClick={() => setSourceFilter(s)} style={{ borderColor: SOURCE_COLORS[s] }}>
            {SOURCE_LABELS[s] || s}
          </button>
        ))}
      </div>

      <div className="aw-weekly-metrics">
        <div className="aw-weekly-metric">
          <span className="aw-weekly-label">Total Cost</span>
          <span className="aw-weekly-value">{fmtCost(totalCost)}</span>
        </div>
        <div className="aw-weekly-metric">
          <span className="aw-weekly-label">Total Tokens</span>
          <span className="aw-weekly-value">{fmt(totalTokens)}</span>
        </div>
        <div className="aw-weekly-metric">
          <span className="aw-weekly-label">Input</span>
          <span className="aw-weekly-value">{fmt(totalInput)}</span>
        </div>
        <div className="aw-weekly-metric">
          <span className="aw-weekly-label">Output</span>
          <span className="aw-weekly-value">{fmt(totalOutput)}</span>
        </div>
      </div>

  {!hasData && (
    <div style={{ textAlign: 'center', padding: 40, color: '#666', fontSize: 14 }}>
      No data for this source yet
    </div>
  )}

  {hasData && (<section className="chart-section">
        <h2>Cost by Model</h2>
        <div className="chart-container">
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={costByModel}
                dataKey="cost"
                nameKey="model"
                cx="50%"
                cy="50%"
                outerRadius={110}
                label={({ model, percent }) => `${model} ${(percent * 100).toFixed(0)}%`}
                labelLine={false}
              >
                {costByModel.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Tooltip
                contentStyle={{ background: '#1a1a1a', border: 'none', borderRadius: 8 }}
                formatter={(v) => fmtCost(v)}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </section>)

  {hasData && (<section className="chart-section">
        <h2>Cost Breakdown</h2>
        <div className="chart-container">
          <ResponsiveContainer width="100%" height={Math.max(180, costByModel.length * 36)}>
            <BarChart data={costByModel} layout="vertical" margin={{ left: 100 }}>
              <XAxis type="number" tick={{ fill: '#888', fontSize: 11 }} tickFormatter={(v) => '$' + v.toFixed(2)} />
              <YAxis dataKey="model" type="category" tick={{ fill: '#888', fontSize: 11 }} width={100} />
              <Tooltip contentStyle={{ background: '#1a1a1a', border: 'none', borderRadius: 8 }} formatter={(v) => fmtCost(v)} />
              <Bar dataKey="cost" fill="#6C63FF" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

  {hasData && (<section className="chart-section">
        <h2>Token Usage by Model</h2>
        <div className="chart-container">
          <ResponsiveContainer width="100%" height={Math.max(180, tokenByModel.length * 36)}>
            <BarChart data={tokenByModel} layout="vertical" margin={{ left: 100 }}>
              <XAxis type="number" tick={{ fill: '#888', fontSize: 11 }} tickFormatter={(v) => fmtK(v)} />
              <YAxis dataKey="model" type="category" tick={{ fill: '#888', fontSize: 11 }} width={100} />
              <Tooltip contentStyle={{ background: '#1a1a1a', border: 'none', borderRadius: 8 }} formatter={(v) => fmt(v)} />
              <Bar dataKey="input" stackId="a" fill="#6C63FF" name="Input" />
              <Bar dataKey="output" stackId="a" fill="#4ECDC4" name="Output" />
              <Bar dataKey="cache" stackId="a" fill="#FFD93D" name="Cache Read" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>)

  {hasData && costTrend.length > 1 && (
        <section className="chart-section">
          <h2>Daily Cost Trend</h2>
          <div className="chart-container">
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={costTrend}>
                <XAxis dataKey="date" tick={{ fill: '#888', fontSize: 11 }} />
                <YAxis tick={{ fill: '#888', fontSize: 11 }} tickFormatter={(v) => '$' + v.toFixed(2)} />
                <Tooltip contentStyle={{ background: '#1a1a1a', border: 'none', borderRadius: 8 }} formatter={(v) => fmtCost(v)} />
                <Bar dataKey="cost" fill="#6C63FF" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

  {hasData && (<section className="chart-section">
        <h2>All Models — Cumulative</h2>
        <div style={{ background: '#1a1a1a', borderRadius: 12, padding: 16, overflowX: 'auto' }}>
          <table className="checkin-table" style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>Source</th>
                <th>Model</th>
                <th>Input</th>
                <th>Output</th>
                <th>Cache Read</th>
                <th>Total</th>
                <th>Cost</th>
              </tr>
            </thead>
            <tbody>
              {tokenByModel.map((m, i) => (
                <tr key={`${m.source}-${m.model}`}>
                  <td><SourceBadge source={m.source} /></td>
                  <td>
                    <span style={{ color: COLORS[i % COLORS.length] }}>{m.model}</span>
                  </td>
                  <td>{fmtK(m.input)}</td>
                  <td>{fmtK(m.output)}</td>
                  <td>{fmtK(m.cache)}</td>
                  <td>{fmt(m.tokens)}</td>
                  <td>{fmtCost(costByModel.find(c => c.model === m.model && c.source === m.source)?.cost)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ fontWeight: 700, borderTop: '2px solid #333' }}>
                <td></td>
                <td>Total</td>
                <td>{fmtK(tokenByModel.reduce((s, m) => s + m.input, 0))}</td>
                <td>{fmtK(tokenByModel.reduce((s, m) => s + m.output, 0))}</td>
                <td>{fmtK(tokenByModel.reduce((s, m) => s + m.cache, 0))}</td>
                <td>{fmt(tokenByModel.reduce((s, m) => s + m.tokens, 0))}</td>
                <td>{fmtCost(costByModel.reduce((s, m) => s + m.cost, 0))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>)
    </>
  );
}
