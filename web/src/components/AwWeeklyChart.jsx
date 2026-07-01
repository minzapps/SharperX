import { useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import { APPS } from '../constants';

const METRICS = [
  { key: 'digital_focus_ratio', label: 'Focus Ratio', suffix: '%', color: '#22c55e' },
  { key: 'effective_hours', label: 'Effective Hrs', suffix: 'hrs', color: '#3b82f6' },
  { key: 'distraction_mins', label: 'Distraction', suffix: 'm', color: '#ef4444' },
  { key: 'project_mins', label: 'Project Time', suffix: 'm', color: '#8b5cf6' },
];

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function dayLabel(dateStr) {
  const d = new Date(dateStr + 'T00:00:00Z');
  return DAY_LABELS[d.getUTCDay()];
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-label">{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color, fontSize: 12 }}>
          {p.name}: {typeof p.value === 'number' ? p.value.toFixed(1) : p.value}
        </div>
      ))}
    </div>
  );
}

export default function AwWeeklyChart({ data, lastWeekData }) {
  const [metric, setMetric] = useState('digital_focus_ratio');
  const activeMetric = METRICS.find(m => m.key === metric) || METRICS[0];

  if (!data?.days?.length) return null;

  const appColors = {};
  for (const app of APPS) appColors[app.name] = app.color;

  const chartData = data.days.map(d => {
    const row = { date: dayLabel(d.date), rawDate: d.date, [metric]: d[metric] ?? 0 };
    // Also include per-app project mins for each day
    for (const [appName, days] of Object.entries(data.app_days || {})) {
      const match = days?.find(ad => ad.date === d.date);
      row[appName + '_mins'] = match?.mins || 0;
    }
    return row;
  });

  // Compute deltas for summary
  const thisAgg = data.aggregates;
  const lastAgg = lastWeekData?.aggregates;
  const deltas = {};
  if (lastAgg) {
    const calc = (key) => {
      const a = thisAgg[key] ?? 0;
      const b = lastAgg[key] ?? 0;
      return b > 0 ? Math.round(((a - b) / b) * 100) : a > 0 ? 100 : 0;
    };
    deltas.avg_focus = thisAgg.avg_focus_ratio - (lastAgg.avg_focus_ratio || 0);
    deltas.effective = calc('total_effective_hrs');
    deltas.distraction = calc('total_distraction_hrs');
    deltas.project = calc('total_project_hrs');
  }

  return (
    <div className="aw-weekly">
      <div className="aw-weekly-summary">
        <h2>AW Weekly Summary</h2>
        <div className="aw-weekly-metrics">
          <div className="aw-weekly-metric">
            <span className="aw-weekly-label">Avg Focus</span>
            <span className="aw-weekly-value" style={{ color: thisAgg.avg_focus_ratio >= 70 ? '#22c55e' : '#ef4444' }}>
              {thisAgg.avg_focus_ratio}%
            </span>
            {lastAgg && (
              <span className="aw-weekly-delta" style={{ color: deltas.avg_focus >= 0 ? '#22c55e' : '#ef4444' }}>
                {deltas.avg_focus >= 0 ? '+' : ''}{deltas.avg_focus}pt
              </span>
            )}
          </div>
          <div className="aw-weekly-metric">
            <span className="aw-weekly-label">Effective hrs</span>
            <span className="aw-weekly-value">{thisAgg.total_effective_hrs}hrs</span>
            {lastAgg && (
              <span className="aw-weekly-delta" style={{ color: deltas.effective >= 0 ? '#22c55e' : '#ef4444' }}>
                {deltas.effective >= 0 ? '+' : ''}{deltas.effective}%
              </span>
            )}
          </div>
          <div className="aw-weekly-metric">
            <span className="aw-weekly-label">Distraction hrs</span>
            <span className="aw-weekly-value">{thisAgg.total_distraction_hrs}hrs</span>
            {lastAgg && (
              <span className="aw-weekly-delta" style={{ color: deltas.distraction <= 0 ? '#22c55e' : '#ef4444' }}>
                {deltas.distraction <= 0 ? '+' : ''}{Math.abs(deltas.distraction)}%
              </span>
            )}
          </div>
          <div className="aw-weekly-metric">
            <span className="aw-weekly-label">Project hrs</span>
            <span className="aw-weekly-value">{thisAgg.total_project_hrs}hrs</span>
            {lastAgg && (
              <span className="aw-weekly-delta" style={{ color: deltas.project >= 0 ? '#22c55e' : '#ef4444' }}>
                {deltas.project >= 0 ? '+' : ''}{deltas.project}%
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="rolling-chart">
        <div className="rolling-chart-header">
          <span className="rolling-chart-title">Focus Trend</span>
          <select className="chart-metric-select" value={metric} onChange={e => setMetric(e.target.value)}>
            {METRICS.map(m => (
              <option key={m.key} value={m.key}>{m.label}</option>
            ))}
          </select>
        </div>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#2a2a2a" />
            <XAxis dataKey="date" stroke="#666" fontSize={12} />
            <YAxis stroke="#666" fontSize={12} domain={metric === 'digital_focus_ratio' ? [0, 100] : ['auto', 'auto']} />
            <Tooltip content={<CustomTooltip />} />
            {metric === 'digital_focus_ratio' && (
              <ReferenceLine y={70} stroke="#22c55e" strokeDasharray="4 4" label={{ value: 'Target 70%', fill: '#22c55e', fontSize: 11, position: 'right' }} />
            )}
            <Line type="monotone" dataKey={metric} stroke={activeMetric.color} strokeWidth={2} dot={{ r: 4, fill: activeMetric.color }} activeDot={{ r: 6 }} name={activeMetric.label} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
