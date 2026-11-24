/**
 * The founding marker (Track A / A2c, R1).
 *
 * One badge, used on every surface that shows a Verse's identity: the hub, the
 * preview page and the Verse's own launcher.
 *
 * IT IS A MARKER, NOTHING ELSE. It says a Verse was one of the communities
 * Rora started with. It confers no capability, no role and no access, and no
 * code anywhere reads it to decide what somebody may do. It is also NOT the
 * user backer badge (a person's Kickstarter entitlement, which the client stopped
 * showing in release 2.2.19z): the two are different facts and never share state.
 *
 * It renders only when the server sent a date. With RORA_FOUNDING_ENABLED off
 * the field is never projected, so nothing here has to know about the flag.
 */
import "./FoundingBadge.css";

function foundingYear(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.getUTCFullYear();
}

/**
 * `variant="chip"` (default) is the pill used beside a Verse's name.
 * `variant="mark"` is the compact dot-and-word for dense rows, such as the
 * launcher, where a full pill would crowd the control.
 */
export default function FoundingBadge({
  foundingAt,
  variant = "chip",
  className = "",
  showYear = false,
}) {
  if (!foundingAt) return null;
  const year = foundingYear(foundingAt);
  const label = year ? `Founding community since ${year}` : "Founding community";

  return (
    <span
      className={`rora-founding-badge is-${variant} ${className}`.trim()}
      data-role="founding-badge"
      role="img"
      aria-label={label}
      title={label}
    >
      <span className="rora-founding-badge__mark" aria-hidden="true" />
      <span className="rora-founding-badge__text">
        Founding{showYear && year ? ` ${year}` : ""}
      </span>
    </span>
  );
}
