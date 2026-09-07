import PortalTime from "./PortalTime.jsx";
import { TRANSPORT, usePortalLive } from "../portal/PortalLiveContext.jsx";

// R6 — TRANSPORT STATE AND DATA FRESHNESS, SHOWN APART.
//
// A heartbeat proves a socket is open. It proves nothing about whether the
// state behind it is current: the stream can be perfectly connected while the
// watcher that feeds it is failing its poll, and "connected" rendered alone is
// exactly the reassurance that would hide it.
//
// So this shows two clocks. `Live` is the transport. `Checked` is when the data
// this operator is looking at was last confirmed. When they disagree, the
// disagreement is the message.

const TRANSPORT_COPY = {
  [TRANSPORT.IDLE]: { label: "Manual", tone: "idle", detail: "Nothing on this screen updates on its own. Refresh to see another operator's changes." },
  [TRANSPORT.CONNECTING]: { label: "Connecting", tone: "pending", detail: "Opening the live connection." },
  [TRANSPORT.LIVE]: { label: "Live", tone: "live", detail: "Connected. Changes arrive as they happen." },
  [TRANSPORT.RETRYING]: { label: "Reconnecting", tone: "warn", detail: "The live connection dropped. What is on screen may already be out of date." },
  [TRANSPORT.STOPPED]: { label: "Not live", tone: "danger", detail: "The live connection stopped and will not retry. Reload to re-establish it." },
};

export default function LiveStatus({ topic = null, compact = false }) {
  const live = usePortalLive();
  if (!live) return null;

  const copy = TRANSPORT_COPY[live.transport] || TRANSPORT_COPY[TRANSPORT.IDLE];

  // DELIVERY IS NOT TRANSPORT, AND IT IS NOT MOMENTARY.
  //
  // Whether this backend can fan a change out to every instance is a property
  // of the deployment, learned once from `hello`. It was first folded into the
  // transport state, which was wrong twice over: a healthy single-instance
  // stream read as "broken", and the notice vanished every time the socket
  // blinked — so the limitation was least visible exactly when the connection
  // was least reliable. It is its own marker, shown whenever it is known.
  const singleInstance = live.crossInstance === false;
  const entry = topic ? live.observed?.get(topic) : null;

  // The watcher's own health. `lastPollOk: false` with a live socket is the
  // "connected and not fresh" case, and it is stated in those words.
  const watcherStuck = live.watcherHealth && live.watcherHealth.lastPollOk === false;

  return (
    <div className={`live-status live-status--${copy.tone}${compact ? " live-status--compact" : ""}`}>
      <span className="live-status__dot" aria-hidden="true" />
      <span className="live-status__label" title={copy.detail}>{copy.label}</span>

      {singleInstance ? (
        <span
          className="live-status__delivery"
          title="Cross-instance delivery is unavailable on this backend. A change made on another server reaches this screen at the state watcher's interval, not instantly."
        >
          single instance
        </span>
      ) : null}

      {topic ? (
        <span className="live-status__observed">
          {entry?.at
            ? <>checked <PortalTime value={new Date(entry.at).toISOString()} relative /></>
            : <span className="live-status__unknown">not yet checked</span>}
        </span>
      ) : null}

      {watcherStuck ? (
        <span className="live-status__warning" role="status">
          connected, but the last state check failed — this may be out of date
        </span>
      ) : null}

      {live.stopReason === "session_invalid" ? (
        <span className="live-status__warning" role="alert">your session ended</span>
      ) : null}
    </div>
  );
}

/**
 * A "there is new data" marker for a review list.
 *
 * Deliberately a PROMPT, not a refresh. R6's rule is that live changes must not
 * reorder or remove a selected row, move the scroll position or overwrite an
 * edit — so a list that has changed underneath says so and waits to be told.
 */
export function NewDataBanner({ count = 0, onRefresh, label = "items", message = null }) {
  if (!count) return null;
  return (
    <div className="new-data-banner" role="status">
      <span>
        {message
          || (count === 1
            ? "This list changed while you were reading it."
            : `This list changed ${count} times while you were reading it.`)}
      </span>
      <button type="button" className="button button--secondary button--small" onClick={onRefresh}>
        Load the newest {label}
      </button>
    </div>
  );
}
