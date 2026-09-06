import { useState } from "react";
import { describeOperator } from "../lib/accountDirectory.js";

/**
 * Renders an actor id as something a person can read, and keeps the raw id
 * reachable when it cannot be resolved to a name.
 *
 * F-01 was two screens passing an id→account map to a helper that expected an
 * id→username map, handing React an object and blanking the page. F-26 was the
 * same information rendered five different ways across the portal — a raw UUID
 * here, an 8-character prefix there, "Unassigned" somewhere else.
 *
 * One component answers both. It never returns anything but text, and when the
 * viewer's access cannot resolve an id it says so rather than implying the
 * account is unknown to the platform — a mod genuinely cannot list admins.
 */
export default function OperatorLabel({
  accountId,
  directory,
  absentLabel = "Unassigned",
  // Off by default. The full id is always on the element's `title`, so it is
  // inspectable everywhere; a copy CONTROL is only worth a tab stop where a
  // single identity is being examined. Enabling it per row put ~67 extra
  // controls and ~67 extra tab stops on a hundred-row audit page.
  showCopy = false,
  className = "",
}) {
  const [copied, setCopied] = useState(false);
  const actor = describeOperator(accountId, directory, { absentLabel });

  async function copyFullId() {
    try {
      await navigator.clipboard.writeText(actor.fullId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  if (actor.kind === "absent") {
    return <span className={`operator-label operator-label--absent ${className}`.trim()}>{actor.label}</span>;
  }

  return (
    <span className={`operator-label operator-label--${actor.kind} ${className}`.trim()} title={actor.title}>
      <span className="operator-label__name">{actor.label}</span>
      {actor.kind === "unresolved" && showCopy ? (
        <button
          type="button"
          className="operator-label__copy"
          onClick={copyFullId}
          aria-label={copied ? "Account id copied" : `Copy the full account id ${actor.fullId}`}
        >
          {copied ? "copied" : "copy id"}
        </button>
      ) : null}
    </span>
  );
}
