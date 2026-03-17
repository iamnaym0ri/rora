export default function MainSurfaceModal({
  open,
  title,
  subtitle = "",
  onClose,
  footer = null,
  children,
}) {
  if (!open) return null;

  return (
    <div className="main-surface-modal-overlay" role="dialog" aria-modal="true" onMouseDown={onClose}>
      <div className="main-surface-modal-card" onMouseDown={(event) => event.stopPropagation()}>
        <header className="main-surface-modal-head">
          <div>
            <h3>{title}</h3>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button type="button" className="main-surface-modal-close" onClick={onClose} aria-label="Close modal">
            x
          </button>
        </header>

        <div className="main-surface-modal-body">{children}</div>

        {footer ? <footer className="main-surface-modal-footer">{footer}</footer> : null}
      </div>
    </div>
  );
}
