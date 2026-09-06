import StatusBadge from "./StatusBadge.jsx";

// R4 / F-39 — ONE rendering of an operation's metadata.
//
// `Availability`, `Requirements`, `RISK_TONE` and `AVAILABILITY_TONE` existed
// twice, byte-for-byte, in ControlPlaneScreen.jsx and OperationsScreen.jsx —
// two sidebar entries onto the same 44-operation catalog. Two copies of the
// rendering of an authority decision is two places for them to drift, and the
// thing they render is the difference between "you may not", "not built" and
// "the dependency is down".
//
// These are presentation only. Every state, reason and requirement shown was
// computed server-side; nothing here decides anything.

export const RISK_TONE = {
  read_only: "neutral",
  sensitive_read: "accent",
  routine_mutation: "accent",
  moderated_subject_mutation: "warning",
  sensitive_mutation: "warning",
  high_blast: "warning",
  security_critical: "danger",
};

export const AVAILABILITY_TONE = {
  available: "accent",
  degraded: "warning",
  stale: "warning",
  unavailable: "danger",
  dependency_unavailable: "danger",
  unauthorized: "warning",
  not_implemented: "neutral",
  unsupported: "neutral",
  unknown: "danger",
};

export const LIFECYCLE_TONE = {
  completed: "accent",
  reconciled: "accent",
  executed: "accent",
  started: "neutral",
  cancelled: "neutral",
  failed_before_effect: "warning",
  failed_after_effect: "danger",
  verification_failed: "danger",
  reconciliation_required: "danger",
};

export const label = (token) => String(token || "—").replaceAll("_", " ");

/**
 * §49 — the four kinds of no, kept visibly distinct, always with the server's
 * own reason token beside the state.
 */
export function Availability({ availability }) {
  if (!availability) return <StatusBadge tone="neutral">UNKNOWN</StatusBadge>;
  return (
    <span className="control-plane-availability">
      {/* R1 / F-22 + R2 — the explanation is attached only where it explains
          something. `available` carries the same generic sentence for every
          operation, so surfacing it as a control on all 44 rows added 44 tab
          stops and told nobody anything. A non-available answer is exactly
          where the server's sentence matters. */}
      <StatusBadge
        tone={AVAILABILITY_TONE[availability.state] || "neutral"}
        explanation={availability.state === "available" ? "" : availability.text || ""}
      >
        {label(availability.state).toUpperCase()}
      </StatusBadge>
      <code className="control-plane-reason">{availability.reason}</code>
      {availability.detail?.servedBy ? (
        <code className="control-plane-reason">served by {availability.detail.servedBy}</code>
      ) : null}
    </span>
  );
}

/** §36 — what this operation costs, derived from the SERVER's risk policy. */
export function Requirements({ risk, riskPolicy }) {
  const policy = riskPolicy?.[risk];
  if (!policy) return <span>—</span>;
  const parts = [];
  if (policy.requiresExecutionIntent) parts.push("bound intent");
  if (policy.requiresTypedAck) parts.push("typed ack");
  if (policy.requiresReason) parts.push("reason");
  if (policy.requiresDurableRun) parts.push("durable run");
  if (policy.verification === "required") parts.push("verification");
  if (policy.previewBinding === "required") parts.push("preview");
  return <span>{parts.length ? parts.join(" · ") : "none"}</span>;
}

export function RiskBadge({ risk }) {
  return <StatusBadge tone={RISK_TONE[risk] || "neutral"}>{label(risk).toUpperCase()}</StatusBadge>;
}
