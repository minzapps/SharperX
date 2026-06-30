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

function formatWeekLabel(ws) {
  if (!ws) return '';
  const d = new Date(ws + 'T00:00:00Z');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const start = new Date(d.getFullYear(), 0, 1);
  const diff = ((d - start + (start.getTimezoneOffset() - d.getTimezoneOffset()) * 60000) / 86400000);
  const wn = Math.ceil((diff + start.getDay() + 1) / 7);
  return `${months[d.getUTCMonth()]} W${wn}`;
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-label">{label}</div>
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
  const activeWeeks = (data || []).filter(w =>
    w.total_hours > 0 || w.total_commits > 0 || w.bugs_found > 0 || w.bugs_fixed > 0
  );
  const chartData = activeWeeks.map(w => ({
    ...w,
    week: formatWeekLabel(w.week_start),
    [metric]: w[metric] ?? 0
  }));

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
        <LineChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#2a2a2a" />
          <XAxis dataKey="week" stroke="#666" fontSize={12} />
          <YAxis stroke="#666" fontSize={12} />
          <Tooltip content={<CustomTooltip />} />
          <Line type="monotone" dataKey={metric} stroke={appColor} strokeWidth={2} dot={{ r: 4, fill: appColor }} activeDot={{ r: 6 }} name={activeMetric.label} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
