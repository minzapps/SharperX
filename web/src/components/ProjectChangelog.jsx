import { useState } from 'react';

export default function ProjectChangelog({ app, changelog }) {
  const [expanded, setExpanded] = useState(false);
  const items = (changelog || []).filter(c => c.app_name === app.name);
  const visible = expanded ? items : items.slice(0, 5);
  const hasMore = items.length > 5;

  if (items.length === 0) return null;

  return (
    <div className="project-changelog">
      <div className="project-changelog-header">
        <span className="project-changelog-title">Changelog</span>
        <span className="project-changelog-count">{items.length} items</span>
      </div>
      <div className="project-changelog-list">
        {visible.map((c, i) => (
          <div key={c.id || i} className="project-changelog-item">
            <span className={`project-changelog-type type-${c.type}`}>{c.type}</span>
            <span className="project-changelog-desc">{c.description}</span>
          </div>
        ))}
      </div>
      {hasMore && (
        <button className="project-changelog-toggle" onClick={() => setExpanded(e => !e)}>
          {expanded ? 'Lite' : `Show all (${items.length})`}
        </button>
      )}
    </div>
  );
}
