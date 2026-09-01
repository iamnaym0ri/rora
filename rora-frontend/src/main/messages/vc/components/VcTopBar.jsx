import { Minus, RefreshCcw } from "lucide-react";
import { formatRoomStatus } from "../lib/vcFormat.js";

export default function VcTopBar({
  title = "Voice Call",
  participantCount = 0,
  roomStatus = "idle",
  busy = false,
  canEnd = false,
  showRetry = false,
  onRetry,
  onClose,
  onEnd,
}) {
  return (
    <header className="main-vc-room-topbar">
      <div className="main-vc-room-topbar-copy">
        <h3>{title}</h3>
        <p>{participantCount} participant{participantCount === 1 ? "" : "s"}</p>
      </div>

      <div className="main-vc-room-topbar-actions">
        <span className={`main-vc-room-status-pill is-${roomStatus}`}>
          {formatRoomStatus(roomStatus)}
        </span>

        {showRetry ? (
          <button type="button" className="main-vc-inline-btn" onClick={onRetry} disabled={busy}>
            <RefreshCcw size={13} /> Retry
          </button>
        ) : null}

        {canEnd ? (
          <button type="button" className="main-vc-inline-btn is-danger" onClick={onEnd} disabled={busy}>
            End for everyone
          </button>
        ) : null}

        <button type="button" className="main-vc-icon-btn" onClick={onClose} aria-label="Minimize call">
          <Minus size={16} />
        </button>
      </div>
    </header>
  );
}
