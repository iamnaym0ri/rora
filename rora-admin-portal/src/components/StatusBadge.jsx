import { useId, useState } from "react";

/**
 * A status chip that can carry its explanation.
 *
 * R1 / F-22. This component accepted a `title` prop and silently dropped it.
 * Measured on the Control Plane: 44 availability badges, **zero** with a title
 * attribute. The server computes a human-readable sentence for every
 * "unavailable", "stale" and "degraded" answer — `availability.text`,
 * `observation.reason` — sends it down, and the browser threw it away, leaving
 * the operator with a machine token and no explanation.
 *
 * A native `title` alone would not have been the whole answer either: it is
 * unreachable by keyboard and absent on touch. So an explained badge becomes a
 * real button that toggles the explanation inline, keeps the native tooltip for
 * a pointer, and announces itself through `aria-describedby`.
 *
 * `explanation` is the accessible route; `title` is kept as an alias so the
 * existing call sites work unchanged.
 */
export default function StatusBadge({
  tone = "neutral",
  mono = false,
  outlined = false,
  className = "",
  title = "",
  explanation = "",
  children,
}) {
  const [open, setOpen] = useState(false);
  const detailId = useId();
  const text = String(explanation || title || "").trim();
  const classes = `status-badge status-badge--${tone}${mono ? " status-badge--mono" : ""}${outlined ? " status-badge--outlined" : ""}${className ? ` ${className}` : ""}`;

  if (!text) {
    return <span className={classes}>{children}</span>;
  }

  return (
    <span className="status-badge-group">
      <button
        type="button"
        className={`${classes} status-badge--explained`}
        title={text}
        aria-expanded={open}
        aria-describedby={open ? detailId : undefined}
        onClick={() => setOpen((current) => !current)}
      >
        {children}
        <span className="status-badge__marker" aria-hidden="true">?</span>
        <span className="sr-only">{open ? " — hide explanation" : " — show explanation"}</span>
      </button>
      {open ? <span id={detailId} className="status-badge__explanation">{text}</span> : null}
    </span>
  );
}
