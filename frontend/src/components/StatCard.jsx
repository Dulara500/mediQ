/**
 * Summary metric card for queue statistics and status highlights.
 */
export default function StatCard({ label, value, hint, accent = 'default' }) {
  return (
    <div className={`stat-card stat-card-${accent}`}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {hint && <span className="stat-hint">{hint}</span>}
    </div>
  );
}
