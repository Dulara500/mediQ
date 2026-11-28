/**
 * Reusable banner for error, warning, info, or success messages.
 */
export default function Alert({ variant = 'info', title, children, action }) {
  if (!children && !title) return null;

  return (
    <div className={`alert alert-${variant}`} role={variant === 'error' ? 'alert' : 'status'}>
      <div className="alert-body">
        {title && <strong className="alert-title">{title}</strong>}
        {children && <div className="alert-message">{children}</div>}
      </div>
      {action && <div className="alert-action">{action}</div>}
    </div>
  );
}
