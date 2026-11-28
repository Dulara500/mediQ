const STATUS_LABELS = {
  waiting: 'Waiting',
  called: 'Called',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

/**
 * Color-coded pill displaying a patient's queue status.
 */
export default function StatusBadge({ status }) {
  const normalized = String(status || 'waiting').toLowerCase();
  const label = STATUS_LABELS[normalized] || normalized.replace(/_/g, ' ');

  return (
    <span className={`status-badge status-${normalized}`}>
      <span className="status-dot" aria-hidden="true" />
      {label}
    </span>
  );
}
