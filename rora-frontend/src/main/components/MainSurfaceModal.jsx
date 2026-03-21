import { XI } from "../../assets/svg.jsx";

export default function MainSurfaceModal({
  open,
  title,
  subtitle = "",
  onClose,
  footer = null,
  overlayClassName = "",
  cardClassName = "",
  bodyClassName = "",
  children,
}) {
  if (!open) return null;

  return (
    <div
      className={`main-surface-modal-overlay${overlayClassName ? ` ${overlayClassName}` : ""}`}
      role="dialog"
      aria-modal="true"
      onMouseDown={onClose}
    >
      <div
        className={`main-surface-modal-card${cardClassName ? ` ${cardClassName}` : ""}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="main-surface-modal-head">
          <div>
            <h3>{title}</h3>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button type="button" className="main-surface-modal-close" onClick={onClose} aria-label="Close modal">
            <XI size={16} />
          </button>
        </header>

        <div className={`main-surface-modal-body${bodyClassName ? ` ${bodyClassName}` : ""}`}>{children}</div>

        {footer ? <footer className="main-surface-modal-footer">{footer}</footer> : null}
      </div>
    </div>
  );
}
