// Channel Hub Switchboard — control-truth boundary (Phase 4A-R3A).
//
// The ONLY place a control descriptor becomes an on-screen affordance. A
// component emits an intent; it never decides whether the actor is allowed.
//
//   real / retry          → enabled control; click emits the typed intent.
//   permission_hidden     → renders nothing.
//   honestly_unavailable  → visibly present but inert, with an explicit reason;
//                           NEVER a clickable success.
//   deferred / reference  → not a live control (renders nothing here).
//   error                 → honest inert error affordance carrying its reason.
//
// R3A wiring is intent-only. In the harness, `onIntent` records the intent and
// returns no success mutation.

import { normalizeControl } from "./switchboardViewModel.js";

export default function SwitchboardControl({
  control,
  onIntent,
  icon: Icon = null,
  label,
  variant = "button",
  className = "",
  ariaLabel,
  children,
}) {
  const c = normalizeControl(control);
  if (!c) return null;
  if (c.isHidden) return null; // permission_hidden → absent
  if (c.isReferenceOnly) return null; // deferred → never a live control

  const text = children ?? c.label ?? label ?? "";
  const cls = `sbw-control sbw-control-${variant} ${className}`.trim();

  if (c.isActive) {
    return (
      <button
        type="button"
        className={cls}
        data-truth={c.truth}
        aria-label={ariaLabel || (typeof text === "string" ? text : undefined)}
        onClick={() => {
          if (typeof onIntent === "function" && c.action) onIntent(c.action);
        }}
      >
        {Icon && <Icon className="sbw-control-icon" size={15} strokeWidth={2} aria-hidden="true" />}
        {text && <span className="sbw-control-label">{text}</span>}
      </button>
    );
  }

  // Inert truths (honestly_unavailable / error): shown, explained, never a
  // success. Uses aria-disabled (not just `disabled`) so the reason is
  // discoverable and the control keeps a stable accessible name.
  const inertTone = c.truth === "error" ? "error" : "unavailable";
  return (
    <span
      className={`${cls} sbw-control-inert sbw-control-${inertTone}`}
      data-truth={c.truth}
      role="note"
      aria-label={
        ariaLabel
        || `${typeof text === "string" ? text : "Control"} — ${inertTone === "error" ? "error" : "unavailable"}${c.reason ? `: ${c.reason}` : ""}`
      }
    >
      {Icon && <Icon className="sbw-control-icon" size={15} strokeWidth={2} aria-hidden="true" />}
      {text && <span className="sbw-control-label">{text}</span>}
      {c.reason && <span className="sbw-control-reason">{c.reason}</span>}
    </span>
  );
}
