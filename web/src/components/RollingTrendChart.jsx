import { useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const METRICS = [
  { key: 'efficiency_score', label: 'Efficiency' },
  { key: 'total_hours', label: 'Hours' },
  { key: 'total_commits', label: 'Commits' },
  { key: 'bugs_found', label: 'Bugs Found' },
  { key: 'bugs_fixed', label: 'Bugs Fixed' },
  { key: 'days_active', label: 'Active Days' },
];

function getOrdinalWeek(ws) {
  if (!ws) return '';
  const d = new Date(ws + 'T00:00:00Z');
  const dayOfMonth = d.getUTCDate();
  const wom = Math.ceil(dayOfMonth / 7);
  const s = wom === 1 ? 'st' : wom === 2 ? 'nd' : wom === 3 ? 'rd' : 'th';
  return { label: `${wom}${s} W`, month: d.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) };
}

function CustomizedAxisTick({ x, y, payload }) {
  const parts = (payload.value || '').split('|');
  return (
    <g transform={`translate(${x},${y})`}>
      <text x={0} y={0} dy={12} textAnchor="middle" fill="#888" fontSize={10}>{parts[0]}</text>
      <text x={0} y={0} dy={24} textAnchor="middle" fill="#666" fontSize={8}>{parts[1] || ''}</text>
    </g>
  );
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const parts = (label || '').split('|');
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-label">{parts[0]} — {parts[1]}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color }}>
          {p.name}: {typeof p.value === 'number' ? p.value.toFixed(1) : p.value}
        </div>
      ))}
    </div>
  );
}

export default function RollingTrendChart({ data, appColor }) {
  const [metric, setMetric] = useState('total_hours');
  const activeMetric = METRICS.find(m => m.key === metric) || METRICS[0];
  const JUN1 = '2026-06-01';
  const activeWeeks = (data || []).filter(w =>
    w.week_start >= JUN1 &&
    (w.total_hours > 0 || w.total_commits > 0 || w.features_shipped > 0 || w.bugs_found > 0 || w.bugs_fixed > 0 || w.days_active > 0)
  );
  if (activeWeeks.length === 0) return null;

  const chartData = activeWeeks.map(w => {
    const ow = getOrdinalWeek(w.week_start);
    return {
      ...w,
      week: ow.label + '|' + ow.month,
      [metric]: w[metric] ?? 0
    };
  });

  return (
    <div className="rolling-chart">
      <div className="rolling-chart-header">
        <span className="rolling-chart-title">{activeWeeks.length}-Week Trend</span>
        <select className="chart-metric-select" value={metric} onChange={e => setMetric(e.target.value)}>
          {METRICS.map(m => (
            <option key={m.key} value={m.key}>{m.label}</option>
          ))}
        </select>
      </div>
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 20 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#2a2a2a" />
          <XAxis dataKey="week" tick={<CustomizedAxisTick />} interval={0} height={40} />
          <YAxis stroke="#666" fontSize={12} />
          <Tooltip content={<CustomTooltip />} />
          <Line type="monotone" dataKey={metric} stroke={appColor} strokeWidth={2} dot={{ r: 4, fill: appColor }} activeDot={{ r: 6 }} name={activeMetric.label} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
