import { X } from "lucide-react";

function cx(...parts) {
  return parts.filter(Boolean).join(" ");
}

export function MobileOverlayStack({ active = false, children }) {
  return (
    <div
      className={cx("main-mobile-overlay-stack", active && "is-open")}
      data-mobile-overlay-stack="true"
      data-open={active ? "true" : "false"}
      aria-hidden={active ? "false" : "true"}
    >
      {children}
    </div>
  );
}

export function MobileBottomSheet({
  open = false,
  title = "",
  kicker = "",
  onClose,
  children,
  footer = null,
  labelledBy = "main-mobile-sheet-title",
  placement = "bottom",
}) {
  if (!open) return null;

  return (
    <div className={cx("main-mobile-sheet-layer", placement && `is-${placement}`)} role="presentation">
      <button
        type="button"
        className="main-mobile-scrim"
        aria-label="Close overlay"
        onClick={onClose}
      />
      <section
        className={cx("main-mobile-sheet", placement && `is-${placement}`)}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? labelledBy : undefined}
      >
        <span className="main-mobile-sheet-handle" aria-hidden="true" />
        <header className="main-mobile-sheet-header">
          <div>
            {kicker ? <p className="main-mobile-sheet-kicker">{kicker}</p> : null}
            {title ? <h2 id={labelledBy}>{title}</h2> : null}
          </div>
          <button
            type="button"
            className="main-mobile-icon-btn"
            aria-label="Close"
            onClick={onClose}
          >
            <X size={17} />
          </button>
        </header>
        <div className="main-mobile-sheet-body">
          {children}
        </div>
        {footer ? <footer className="main-mobile-sheet-footer">{footer}</footer> : null}
      </section>
    </div>
  );
}

export function MobileDrawer({
  open = false,
  title = "",
  side = "right",
  onClose,
  children,
}) {
  if (!open) return null;

  return (
    <div className="main-mobile-drawer-layer" role="presentation">
      <button
        type="button"
        className="main-mobile-scrim"
        aria-label="Close drawer"
        onClick={onClose}
      />
      <aside
        className={cx("main-mobile-drawer", side && `is-${side}`)}
        role="dialog"
        aria-modal="true"
        aria-label={title || "Mobile drawer"}
      >
        <header className="main-mobile-drawer-header">
          {title ? <h2>{title}</h2> : <span aria-hidden="true" />}
          <button
            type="button"
            className="main-mobile-icon-btn"
            aria-label="Close drawer"
            onClick={onClose}
          >
            <X size={17} />
          </button>
        </header>
        <div className="main-mobile-drawer-body">{children}</div>
      </aside>
    </div>
  );
}

export function MobileActionSheet({
  open = false,
  title = "",
  actions = [],
  onClose,
}) {
  if (!open) return null;

  return (
    <MobileBottomSheet open={open} title={title} onClose={onClose} labelledBy="main-mobile-action-sheet-title">
      <div className="main-mobile-action-list">
        {actions.map((action) => (
          <button
            key={action.key || action.label}
            type="button"
            className={cx(
              "main-mobile-action-row",
              action.variant === "primary" && "is-primary",
              action.variant === "destructive" && "is-destructive",
            )}
            disabled={action.disabled}
            onClick={() => {
              action.onClick?.();
              if (action.closeOnSelect !== false) onClose?.();
            }}
          >
            {action.icon ? <span className="main-mobile-action-icon">{action.icon}</span> : null}
            <span>{action.label}</span>
          </button>
        ))}
        <button type="button" className="main-mobile-action-row is-cancel" onClick={onClose}>
          Cancel
        </button>
      </div>
    </MobileBottomSheet>
  );
}
