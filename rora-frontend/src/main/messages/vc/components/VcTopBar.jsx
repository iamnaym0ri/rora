import { RefreshCcw, X } from "lucide-react";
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
  onLeave,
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

        <button type="button" className="main-vc-inline-btn" onClick={onLeave} disabled={busy}>
          Leave
        </button>

        {canEnd ? (
          <button type="button" className="main-vc-inline-btn is-danger" onClick={onEnd} disabled={busy}>
            End call
          </button>
        ) : null}

        <button type="button" className="main-vc-icon-btn" onClick={onClose} aria-label="Close call overlay">
          <X size={14} />
        </button>
      </div>
    </header>
  );
}

