import { useState } from "react";
import ProtectedImage from "../../../components/media/ProtectedImage.jsx";
import { Link } from "react-router";
import {
  Gamepad2, Github, Link2, Loader2, Lock, Music2, Tv, Twitch,
} from "lucide-react";
import DiscordIcon from "../../components/DiscordIcon.jsx";
import { formatConnectorState, formatRelativeTimeShort } from "../lib/activityFormatters.js";

// Account linking lives in Settings, so the profile sends people there rather
// than starting a second OAuth entry point. It deep-links to the exact section
// so the redirect lands on the control, not the top of the page.
const CONNECT_SETTINGS_PATH = "/settings?section=connectedAccounts";

function resolveTileIcon(label = "") {
  const key = String(label || "").toLowerCase();
  if (key.includes("spotify")) return Music2;
  if (key.includes("xbox") || key.includes("playstation") || key.includes("steam")) return Gamepad2;
  if (key.includes("youtube")) return Tv;
  if (key.includes("twitch")) return Twitch;
  if (key.includes("github")) return Github;
  if (key.includes("discord")) return DiscordIcon;
  return Link2;
}

/**
 * Discord's own label for each connection type. Showing "playstation" raw is
 * the kind of small carelessness that makes a profile feel unfinished.
 */
const CONNECTION_LABELS = {
  steam: "Steam",
  spotify: "Spotify",
  youtube: "YouTube",
  twitch: "Twitch",
  github: "GitHub",
  xbox: "Xbox",
  playstation: "PlayStation",
  reddit: "Reddit",
  tiktok: "TikTok",
  instagram: "Instagram",
  battlenet: "Battle.net",
  epicgames: "Epic Games",
  riotgames: "Riot Games",
  leagueoflegends: "League of Legends",
  crunchyroll: "Crunchyroll",
  bluesky: "Bluesky",
  mastodon: "Mastodon",
  domain: "Website",
};

function connectionLabel(type) {
  const key = String(type || "").toLowerCase();
  return CONNECTION_LABELS[key] || (key ? key[0].toUpperCase() + key.slice(1) : "Account");
}

/**
 * "Member since Mar 2016" (beside the Discord mark). Month + year only — a precise timestamp
 * reads as surveillance, and the year is the part people are proud of.
 */
function formatMemberSince(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { month: "short", year: "numeric" });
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

/**
 * The Discord block: identity hero, then the verified accounts it vouches for.
 *
 * Discord does not expose presence over OAuth (only a bot sharing a server
 * with the person could see it), so nothing here pretends to be live: the
 * status is the connection itself. What it can honestly show is who the
 * account is, how long it has existed, and which other accounts Discord has
 * verified and the person has already chosen to display publicly.
 *
 * Release 2.2.18 (owner item 7): one row, as Discord's own Connections list
 * lays it out: the Discord picture (or Discord's mark until there is one),
 * the display name over @username, and the connection status on the far right.
 */
function DiscordConnectorBlock({ card }) {
  const identity = card.identity || {};
  const memberSince = formatMemberSince(identity.accountCreatedAt);
  const connections = Array.isArray(card.connections) ? card.connections : [];
  // Release 2.2.19 (owner item 16): a picture that cannot be loaded is Discord's mark, as when there is none, not
  // the generic "unavailable" picture. In the app a refused picture arrives as that picture (data-media-state error).
  const [failedAvatar, setFailedAvatar] = useState(null);
  const showAvatar = Boolean(identity.avatar) && failedAvatar !== identity.avatar;

  return (
    <div className="profile-connector-identity">
      <div className="profile-connector-top-row is-discord">
        {showAvatar ? (
          <ProtectedImage
            src={identity.avatar}
            alt=""
            className="profile-connector-thumb"
            loading="lazy"
            referrerPolicy="no-referrer"
            onLoad={(event) => { if (event.currentTarget.dataset.mediaState === "error") setFailedAvatar(identity.avatar); }}
            onError={() => setFailedAvatar(identity.avatar)}
          />
        ) : (
          <div className="profile-connector-thumb-fallback"><DiscordIcon size={24} /></div>
        )}

        <div className="profile-connector-top-copy">
          <strong>{identity.displayName || identity.username || "Discord"}</strong>
          {identity.username ? <p>@{identity.username}</p> : null}
          {/* The Discord mark already says whose account it is; the shorter line keeps the row to one line. */}
          {memberSince ? <small>Member since {memberSince}</small> : null}
        </div>

        {/* Release 2.2.19 (owner item 16): a green dot beside "Connected" (the owner's choice over the check). The word
            stays, so the dot reads as the connection's state, not as "online", which Discord never tells us. */}
        <span className="profile-connector-state-pill is-connected">
          <span className="profile-connector-state-dot" aria-hidden="true" /><span className="profile-connector-state-word">Connected</span>
        </span>
      </div>

      {connections.length > 0 ? (
        <div className="profile-connector-connections">
          {connections.map((conn, index) => {
            const Icon = resolveTileIcon(conn.type);
            return (
              <div className="profile-connector-connection-row" key={`conn-${conn.type}-${conn.name || index}`}>
                <Icon size={13} />
                <strong>{connectionLabel(conn.type)}</strong>
                {conn.name ? <span>{conn.name}</span> : null}
                <small>verified</small>
              </div>
            );
          })}
        </div>
      ) : null}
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
  discordCard,
  isDiscordLinked,
  comingSoonTiles,
  actionBusy,
  onDisconnectDiscord,
  onDisconnectSpotify,
  onRefresh,
}) {
  // Spotify counts as "something" even with no listening history yet —
  // otherwise a person who just linked it drops into the empty state and is
  // told to connect Discord, as though the link had not worked.
  const hasAnything = Boolean(discordCard) || rows.length > 0 || (isSelf && isSpotifyLinked);

  // Viewing someone else. The server already decided what this viewer may see
  // by gating on connector_activity_visibility — if nothing came back, either
  // they keep it private or there is nothing to show. Either way we say so
  // once, plainly, rather than implying a permission problem.
  // Release 2.2.19 (owner item 16): only once their activity has been read, and not when that read failed (the
  // card then says so below, with Retry), so a slow or failed read never claims they keep things private.
  if (!isSelf && !hasAnything && !loading && !error) {
    return (
      <article className="main-profile-activity-card profile-activity-card profile-connector-card is-private">
      <div className="profile-activity-card-content">
          <div className="profile-activity-private">
          <Lock size={14} />
          <p>This person keeps their connections private.</p>
        </div>
      </div>
    </article>
    );
  }

  const topRow = rows[0] || null;
  const recentRows = rows.slice(1, 3);
  const unlockedTiles = (comingSoonTiles || []).filter((tile) => tile.unlocked);
  const pendingTiles = (comingSoonTiles || []).filter((tile) => !tile.unlocked);

  return (
    <article className="main-profile-activity-card profile-activity-card profile-connector-card">
      <div className="profile-activity-card-content">

      {loading && !hasAnything ? <ConnectorSkeletonRows /> : null}

      {!loading && error && !hasAnything ? (
        <div className="profile-activity-error">
          <p>{error || "Could not load connections."}</p>
          {typeof onRefresh === "function" ? (
            <button type="button" onClick={onRefresh}>Retry</button>
          ) : null}
        </div>
      ) : null}

      {hasAnything ? (
        <div className="profile-connector-activity-content">
          {discordCard ? <DiscordConnectorBlock card={discordCard} /> : null}

          {topRow ? (
            <div className="profile-connector-top-row">
              {topRow.mediaThumbUrl ? (
                <ProtectedImage src={topRow.mediaThumbUrl} alt="" className="profile-connector-thumb" loading="lazy" />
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

          {isSelf && isSpotifyLinked && rows.length === 0 ? (
            <p className="profile-connector-note">
              Spotify connected{spotifyConnector?.externalUsername ? ` as ${spotifyConnector.externalUsername}` : ""}.
              Play something and it will show up here.
            </p>
          ) : null}

          {isSelf && unlockedTiles.length > 0 ? (
            <>
              <span className="profile-connector-section-label">Unlocked from Discord</span>
              <div className="profile-connector-coming-soon-list">
                {unlockedTiles.map((tile) => {
                  const Icon = resolveTileIcon(tile.label);
                  return (
                    <div key={tile.key} className="connector-tile is-unlocked">
                      <Icon size={14} />
                      <div>
                        <strong>{tile.label}</strong>
                        <small>{tile.description}</small>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}

          {isSelf && pendingTiles.length > 0 ? (
            <>
              <span className="profile-connector-section-label">Coming soon</span>
              <div className="profile-connector-coming-soon-list">
                {pendingTiles.map((tile) => {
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
            </>
          ) : null}

          {isSelf && !isDiscordLinked ? (
<Link
              to={CONNECT_SETTINGS_PATH}
              className="profile-connector-connect-btn"
            >
              <DiscordIcon size={15} />
              <span>Connect Discord</span>
            </Link>
          ) : null}

          {isSelf ? (
            <div className="profile-connector-actions">
              {isDiscordLinked ? (
                <button
                  type="button"
                  className="profile-connector-disconnect-btn"
                  onClick={onDisconnectDiscord}
                  disabled={actionBusy === "disconnect-discord"}
                  // Says exactly what happens. Removing the card does NOT
                  // remove Discord sign-in, and people need to know that
                  // before they press it.
                  title="Removes Discord from your profile. You can still sign in with Discord."
                >
                  {actionBusy === "disconnect-discord" ? <Loader2 size={14} className="spin" /> : null}
                  <span>
                    {actionBusy === "disconnect-discord" ? "Removing..." : "Remove Discord from profile"}
                  </span>
                </button>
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
        </div>
      ) : null}

      {!loading && !hasAnything && !error && isSelf ? (
        <div className="profile-connector-empty-state">
          <p>Link an account to show it on your profile.</p>

          <Link to={CONNECT_SETTINGS_PATH} className="profile-connector-connect-btn">
            <DiscordIcon size={15} />
            <span>Connect Discord</span>
          </Link>

          {pendingTiles.length > 0 ? (
            <div className="profile-connector-coming-soon-list">
              {pendingTiles.map((tile) => {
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
          ) : null}

          {systemUpdating ? <small>Connector system updating.</small> : null}
        </div>
      ) : null}
    </div>
    </article>
  );
}
