import { Gamepad2, Link2, Loader2, Lock, Music2, RefreshCw, Tv } from "lucide-react";
import { formatConnectorState, formatRelativeTimeShort } from "../lib/activityFormatters.js";

function resolveTileIcon(label = "") {
  const key = String(label || "").toLowerCase();
  if (key.includes("spotify")) return Music2;
  if (key.includes("xbox") || key.includes("playstation")) return Gamepad2;
  if (key.includes("youtube")) return Tv;
  return Link2;
}

function ConnectorSkeletonRows() {
  return (
    <div className="profile-connector-skeleton-list">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={`connector-skeleton-${index}`} className="profile-activity-skeleton-line" />
      ))}
    </div>
  );
}

export default function ConnectorActivityCard({
  isSelf,
  rows,
  loading,
  error,
  systemUpdating,
  isSpotifyLinked,
  spotifyConnector,
  comingSoonTiles,
  actionBusy,
  onConnectSpotify,
  onDisconnectSpotify,
  onRefresh,
}) {
  if (!isSelf) {
    return (
      <article className="main-profile-activity-card profile-activity-card profile-connector-card is-private">
        <div className="profile-activity-card-head">
          <h4>Connector activity</h4>
        </div>
        <div className="profile-activity-private">
          <Lock size={14} />
          <p>Connector activity is private.</p>
        </div>
      </article>
    );
  }

  const topRow = rows[0] || null;
  const recentRows = rows.slice(1, 3);

  return (
    <article className="main-profile-activity-card profile-activity-card profile-connector-card">
      <div className="profile-activity-card-head">
        <h4>Connector activity</h4>
        {typeof onRefresh === "function" ? (
          <button
            type="button"
            className="profile-activity-refresh-btn is-icon"
            onClick={onRefresh}
            aria-label="Refresh connector activity"
            title="Refresh connector activity"
          >
            <RefreshCw size={13} />
          </button>
        ) : null}
      </div>

      {loading && rows.length === 0 ? <ConnectorSkeletonRows /> : null}

      {!loading && error && rows.length === 0 ? (
        <div className="profile-activity-error">
          <p>{error || "Could not load connector activity."}</p>
          {typeof onRefresh === "function" ? (
            <button type="button" onClick={onRefresh}>Retry</button>
          ) : null}
        </div>
      ) : null}

      {!loading && rows.length > 0 ? (
        <div className="profile-connector-activity-content">
          {topRow ? (
            <div className="profile-connector-top-row">
              {topRow.mediaThumbUrl ? (
                <img src={topRow.mediaThumbUrl} alt={topRow.trackTitle || topRow.summary} className="profile-connector-thumb" />
              ) : (
                <div className="profile-connector-thumb-fallback"><Music2 size={16} /></div>
              )}

              <div className="profile-connector-top-copy">
                <div className="profile-connector-top-head">
                  <strong>{topRow.trackTitle || topRow.summary}</strong>
                  <span className={`profile-connector-state-pill${topRow.isPlaying ? " is-live" : ""}`}>
                    {formatConnectorState(topRow)}
                  </span>
                </div>
                <p>{topRow.artist || topRow.summary}</p>
                <small>{formatRelativeTimeShort(topRow.occurredAt)}</small>
              </div>
            </div>
          ) : null}

          {recentRows.length > 0 ? (
            <div className="profile-connector-recent-list">
              {recentRows.map((row, index) => (
                <div className="profile-connector-recent-row" key={`connector-recent-${row.id || index}`}>
                  <span>{row.summary}</span>
                  <small>{formatRelativeTimeShort(row.occurredAt)}</small>
                </div>
              ))}
            </div>
          ) : null}

          {isSpotifyLinked ? (
            <button
              type="button"
              className="profile-connector-disconnect-btn"
              onClick={onDisconnectSpotify}
              disabled={actionBusy === "disconnect"}
            >
              {actionBusy === "disconnect" ? <Loader2 size={14} className="spin" /> : null}
              <span>{actionBusy === "disconnect" ? "Disconnecting..." : "Disconnect Spotify"}</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {!loading && rows.length === 0 && !error ? (
        <div className="profile-connector-empty-state">
          {!isSpotifyLinked ? (
            <>
              <p>Connect Spotify to show what you're listening to.</p>
              <button
                type="button"
                className="profile-connector-connect-btn"
                onClick={onConnectSpotify}
                disabled={actionBusy === "connect"}
              >
                {actionBusy === "connect" ? <Loader2 size={14} className="spin" /> : <Music2 size={14} />}
                <span>{actionBusy === "connect" ? "Connecting..." : "Connect Spotify"}</span>
              </button>

              <div className="profile-connector-coming-soon-list">
                {comingSoonTiles.map((tile) => {
                  const Icon = resolveTileIcon(tile.label);
                  return (
                    <div key={tile.key} className="connector-tile is-disabled" aria-disabled="true">
                      <Icon size={14} />
                      <div>
                        <strong>{tile.label}</strong>
                        <small>{tile.description || "Coming soon"}</small>
                      </div>
                    </div>
                  );
                })}
              </div>

              {systemUpdating ? <small>Connector system updating.</small> : null}
            </>
          ) : (
            <>
              <p>Spotify connected{spotifyConnector?.externalUsername ? ` as ${spotifyConnector.externalUsername}` : ""}.</p>
              <span>No recent listening activity yet.</span>
              <small>Once you play music, it will appear here.</small>
              <button
                type="button"
                className="profile-connector-disconnect-btn"
                onClick={onDisconnectSpotify}
                disabled={actionBusy === "disconnect"}
              >
                {actionBusy === "disconnect" ? <Loader2 size={14} className="spin" /> : null}
                <span>{actionBusy === "disconnect" ? "Disconnecting..." : "Disconnect Spotify"}</span>
              </button>
            </>
          )}
        </div>
      ) : null}
    </article>
  );
}
