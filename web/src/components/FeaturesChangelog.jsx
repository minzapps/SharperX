export default function FeaturesChangelog({ features }) {
  if (!features || features.length === 0) return null;

  return (
    <div className="features-section">
      <h2>Feature Changelog</h2>
      <div className="features-list">
        {features.map((f, i) => (
          <div key={i} className={`feature-item value-${f.value >= 8 ? 'high' : f.value >= 5 ? 'mid' : 'low'}`}>
            <span className="feature-value">[{f.value}]</span>
            <span className={`feature-type type-${f.type}`}>{f.type}</span>
            <span className="feature-desc">{f.description}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
