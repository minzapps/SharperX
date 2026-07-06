import { useState } from 'react';

const CATEGORY_META = {
  project: { label: 'Projects', color: '#22c55e', icon: '\u{1F7E2}' },
  research: { label: 'Research', color: '#3b82f6', icon: '\u{1F4DA}' },
  planning: { label: 'Planning', color: '#f59e0b', icon: '\u{270F}\u{FE0F}' },
  communication: { label: 'Communication', color: '#8b5cf6', icon: '\u{1F4AC}' },
  distraction: { label: 'Distraction', color: '#ef4444', icon: '\u{1F635}' },
  recovery: { label: 'Recovery', color: '#06b6d4', icon: '\u{1F3B5}' },
  ai_assist: { label: 'AI Assist', color: '#ec4899', icon: '\u{1F468}\u200D\u{1F4BB}' },
  unknown: { label: 'Unknown', color: '#6b7280', icon: '\u{2753}' },
};

function fmtHours(mins) {
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return h > 0 ? `${h}.${String(m).padStart(2, '0')}hrs` : `${m}m`;
}

function pct(val, total) {
  return total > 0 ? Math.round((val / total) * 100) : 0;
}

function categoryOrder(cat) {
  const order = ['project', 'research', 'planning', 'communication', 'distraction', 'recovery', 'ai_assist', 'unknown'];
  const idx = order.indexOf(cat);
  return idx >= 0 ? idx : 99;
}

export default function ContextPanel({ summary, topApps, date }) {
  const [tooltipCat, setTooltipCat] = useState(null);

  if (!summary) {
    return (
      <section className="context-panel">
        <h2>Today's Time Context</h2>
        <div className="context-empty">No ActivityWatch data for today. Device tracking runs 1AM daily.</div>
      </section>
    );
  }

  const today = new Date().toISOString().split('T')[0];
  const dateLabel = date === today ? 'Today' : date === new Date(Date.now() - 86400000).toISOString().split('T')[0] ? 'Yesterday' : date;

  const totalMins = summary.total_mins || 0;
  const categories = Object.keys(CATEGORY_META)
    .filter(c => (summary[c + '_mins'] || 0) > 0)
    .sort((a, b) => categoryOrder(a) - categoryOrder(b));

  return (
    <section className="context-panel">
      <h2>{dateLabel}'s Time Context</h2>

      <div className="context-bar">
        {categories.map(cat => {
          const mins = summary[cat + '_mins'] || 0;
          const meta = CATEGORY_META[cat];
          return (
            <div
              key={cat}
              className="context-bar-segment"
              style={{ width: pct(mins, totalMins) + '%', background: meta.color }}
              onMouseEnter={() => setTooltipCat(cat)}
              onMouseLeave={() => setTooltipCat(null)}
            />
          );
        })}
      </div>

      <div className="context-breakdown context-breakdown-grid">
        {categories.map(cat => {
          const mins = summary[cat + '_mins'] || 0;
          const meta = CATEGORY_META[cat];
          const isDistraction = cat === 'distraction';
          const top = topApps?.[cat];
          return (
            <div
              key={cat}
              className={`context-row ${isDistraction ? 'context-row-warn' : ''}`}
              onMouseEnter={() => setTooltipCat(cat)}
              onMouseLeave={() => setTooltipCat(null)}
            >
              <span className="context-row-icon">{meta.icon}</span>
              <span className="context-row-label" style={{ color: meta.color }}>{meta.label}</span>
              <span className="context-row-mins">{fmtHours(mins)}</span>
              <span className="context-row-pct">{pct(mins, totalMins)}%</span>
              {isDistraction && <span className="context-row-badge">⚠️</span>}
              {tooltipCat === cat && top && top.length > 0 && (
                <div className="context-tooltip">
                  {top.map((t, i) => (
                    <div key={i} className="context-tooltip-row">
                      <span className="context-tooltip-app">{t.app}</span>
                      <span className="context-tooltip-title">{t.title}</span>
                      <span className="context-tooltip-mins">{t.mins}m</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="context-metrics">
        <div className="context-metric">
          <span className="context-metric-label">Digital focus</span>
          <span className="context-metric-value" style={{ color: summary.digital_focus_ratio >= 0.7 ? '#22c55e' : '#ef4444' }}>
            {Math.round(summary.digital_focus_ratio * 100)}%
          </span>
          <span className="context-metric-target">target &gt;70%</span>
        </div>
        <div className="context-metric">
          <span className="context-metric-label">Effective hrs</span>
          <span className="context-metric-value">{summary.effective_hours?.toFixed(1)}hrs</span>
          <span className="context-metric-target">raw: {fmtHours(summary.project_mins || 0)}</span>
        </div>
        <div className="context-metric">
          <span className="context-metric-label">Context switches</span>
          <span className="context-metric-value">{summary.context_switches || 0}</span>
        </div>
      </div>

      <div className="context-disclaimer">
        Measures device attention only, not mental state
      </div>
    </section>
  );
}
