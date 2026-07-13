import { APPS } from '../constants';

function deltaBadge(v) {
  if (v === 0 || v === undefined || v === null) return null;
  if (v > 5) return { cls: 'delta-positive', icon: '\u2191', text: `+${v}%` };
  if (v < -5) return { cls: 'delta-negative', icon: '\u2193', text: `${v}%` };
  return { cls: 'delta-flat', icon: '\u2192', text: `${v > 0 ? '+' : ''}${v}%` };
}

export default function ComparisonCard({ app, current, previous, delta, label, metrics, showAll }) {
  const appColor = APPS.find(a => a.name === app)?.color || '#888';
  const visible = showAll ? metrics : metrics.slice(0, 5);

  return (
    <div className="comparison-card">
      <div className="comparison-header">{label}</div>
      <table className="comparison-table">
        <thead>
          <tr>
            <th>Metric</th>
            <th className="col-current">Current</th>
            <th className="col-previous">Previous</th>
            <th className="col-delta">Change</th>
          </tr>
        </thead>
        <tbody>
          {visible.map(m => {
            if (m === 'bugs') {
              const fCur = current?.bugs_found ?? 0;
              const fPrev = previous?.bugs_found ?? 0;
              const fxCur = current?.bugs_fixed ?? 0;
              const fxPrev = previous?.bugs_fixed ?? 0;
              const cur = current?.bugs ?? 0;
              const prev = previous?.bugs ?? 0;
              const d = delta?.['bugs_delta'];
              const badge = deltaBadge(d);
              return (
                <tr key={m}>
                  <td className="metric-name">bugs</td>
                  <td className="col-current" style={{ color: appColor }}>{fCur}/{fxCur}</td>
                  <td className="col-previous">{fPrev}/{fxPrev}</td>
                  <td className="col-delta">
                    {badge ? <span className={`delta-pill ${badge.cls}`}>{badge.icon} {badge.text}</span> : '\u2014'}
                  </td>
                </tr>
              );
            }
            const cur = current?.[m] ?? 0;
            const prev = previous?.[m] ?? 0;
            const d = delta?.[m + '_delta'];
            const badge = deltaBadge(d);
            return (
              <tr key={m}>
                <td className="metric-name">{m.replace(/_/g, ' ')}</td>
                <td className="col-current" style={{ color: appColor }}>
                  {typeof cur === 'number' ? (m.includes('hours') || m.includes('rate') ? cur.toFixed(1) : cur) : cur}
                </td>
                <td className="col-previous">{typeof prev === 'number' ? (m.includes('hours') || m.includes('rate') ? prev.toFixed(1) : prev) : prev}</td>
                <td className="col-delta">
                  {badge ? <span className={`delta-pill ${badge.cls}`}>{badge.icon} {badge.text}</span> : '\u2014'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
