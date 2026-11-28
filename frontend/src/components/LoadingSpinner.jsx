/**
 * Accessible loading indicator for buttons and async sections.
 */
export default function LoadingSpinner({ label = 'Loading...', size = 'md' }) {
  return (
    <span className={`spinner-wrap spinner-${size}`} role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      {label && <span>{label}</span>}
    </span>
  );
}
