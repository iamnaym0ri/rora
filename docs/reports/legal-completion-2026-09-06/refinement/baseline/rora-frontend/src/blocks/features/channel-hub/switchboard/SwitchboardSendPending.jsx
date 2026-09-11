// Channel Hub Switchboard — the pending-send banner.
//
// Extracted verbatim from `SwitchboardStage` so all three presentation roots
// render the SAME delivery truth from the SAME controller view model rather
// than each writing their own. It renders nothing when there is no pending
// send, holds no state, and never claims a delivery the controller has not
// reported.

export default function SwitchboardSendPending({ pending }) {
  if (!pending) return null;
  return (
    <div
      className={`sbw-stage-pending sbw-stage-pending-${pending.tone || "progress"}`}
      role="status"
      aria-live="polite"
    >
      {pending.text && <span className="sbw-stage-pending-body">{pending.text}</span>}
      <span className="sbw-stage-pending-status">{pending.deliveryLabel}</span>
    </div>
  );
}
