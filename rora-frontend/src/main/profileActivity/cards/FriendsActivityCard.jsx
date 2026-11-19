import ProtectedImage from "../../../components/media/ProtectedImage.jsx";
import NativeVerseTitle from '../../feed/NativeVerseTitle.jsx';
import { verseDisplayPacket } from '../../utils/verseDisplay.js';
import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import {
  formatFriendActionLine,
  formatRelativeTimeShort,
  formatVerseLabel,
} from "../lib/activityFormatters.js";
import { DEFAULT_PFP_URL } from "../../utils/profileDefaults.js";

function normalizeHandle(value = "") {
  return String(value || "").replace(/^@/, "").trim();
}

function resolveVerseKey(row = {}) {
  const payload = row?.payload && typeof row.payload === "object" ? row.payload : {};
  const key = String(payload.verseKey || payload.verse_key || "").trim().toLowerCase();
  if (!key) return "";

  const eventType = String(row.eventType || "").trim().toLowerCase();
  if (!["friend_entered_verse", "friend_joined_verse", "friend_created_verse"].includes(eventType)) return "";
  return key;
}

// Instance-aware extraction for friend verse-events. Newer events
// (emitEnteredVerse / emitJoinedVerse) embed verseId + slug + defaultSurface
// so the activity chip can route to the exact instance instead of falling
// back to the shared template_key URL. Older rows lack these — callers
// should treat the result as best-effort.
function resolveVerseInstance(row = {}) {
  const payload = row?.payload && typeof row.payload === "object" ? row.payload : {};
  const slug = String(payload.slug || "").trim();
  const verseIdRaw = payload.verseId ?? payload.verse_id;
  const verseId = Number(verseIdRaw);
  return {
    slug: slug || null,
    verseId: Number.isFinite(verseId) && verseId > 0 ? verseId : null,
    defaultSurface: String(payload.defaultSurface || "").trim() || null,
    isPredefined: payload.isPredefined === true,
    verseName: String(payload.verseName || payload.verse_name || "").trim() || null,
    recipeKey: String(payload.recipeKey || payload.recipe_key || "").trim() || null,
  };
}

// The row dot reads verse activity, like the deck tab: green = online and in a
// verse in the last five minutes, amber = online or idle otherwise, grey = offline.
const FRIEND_IN_VERSE_WINDOW_MS = 5 * 60 * 1000;
function resolveActivityDot(row = {}, now = Date.now()) {
  const status = String(row?.presenceStatus || "offline").trim().toLowerCase();
  if (status === "offline" || status === "hidden") return "quiet";
  const stamp = new Date(row?.occurredAt || "").getTime();
  if (status === "active" && Number.isFinite(stamp) && now - stamp <= FRIEND_IN_VERSE_WINDOW_MS) return "live";
  return "recent";
}

function resolvePresenceLabel(row = {}) {
  const status = String(row?.presenceStatus || "offline").trim().toLowerCase();
  if (status === "active") return "Online now";
  if (status === "idle" || status === "inactive") return "Away";
  if (status === "dnd") return "Do not disturb";
  if (status === "hidden") return "Status hidden";

  const relative = formatRelativeTimeShort(row?.presenceLastActiveAt);
  if (!relative) return "Offline";
  if (relative === "yesterday") return "Last active yesterday";
  if (/^\d+[smhdw]$/.test(relative)) return `Last active ${relative} ago`;
  return `Last active ${relative}`;
}

function ActivitySkeletonRows() {
  return (
    <div className="profile-friends-skeleton-list">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={`friends-skeleton-${index}`} className="profile-activity-skeleton-line" />
      ))}
    </div>
  );
}

export default function FriendsActivityCard({
  rows = [],
  loading = false,
  error = "",
  hasFriends = true,
  onRetry,
  onVerseNavigate,
  onVersePreviewNavigate,
  onProfileNavigate,
}) {
  const [expanded, setExpanded] = useState(false);

  const visibleRows = useMemo(
    () => (expanded ? rows : rows.slice(0, 4)),
    [expanded, rows]
  );

  const canExpand = rows.length > 4;

  return (
    <article className="main-profile-activity-card profile-activity-card profile-friends-card">
      <div className="profile-activity-card-content">

      {loading ? <ActivitySkeletonRows /> : null}

      {!loading && error ? (
        <div className="profile-activity-error">
          <p>Couldn't load friends activity.</p>
          {typeof onRetry === "function" ? (
            <button type="button" onClick={onRetry}>Retry</button>
          ) : null}
        </div>
      ) : null}

      {!loading && !error && rows.length === 0 ? (
        <div className="profile-friends-empty-state">
          <p>{hasFriends ? "Your friends haven't been active recently." : "No friends yet."}</p>
        </div>
      ) : null}

      {!loading && !error && rows.length > 0 ? (
        <div className="profile-friends-activity-list">
          {visibleRows.map((row, index) => {
            const username = normalizeHandle(row?.username || "Unknown");
            const displayName = String(row?.displayName || username || "Unknown").trim();
            const avatar = String(
              row?.avatar ||
              row?.profilePicture ||
              row?.profile_picture ||
              row?.pfp ||
              ""
            ).trim();
            const resolvedAvatar = avatar || DEFAULT_PFP_URL;
            const verseKey = resolveVerseKey(row);
            const verseInstance = verseKey ? resolveVerseInstance(row) : null;
            const eventType = String(row?.eventType || "").trim().toLowerCase();
            const isCreatedVerse = eventType === "friend_created_verse";
            const canDeepLink = !!verseKey && !!verseInstance?.slug;
            const handleRowClick = canDeepLink
              ? () => {
                  if (isCreatedVerse) onVersePreviewNavigate?.(verseInstance);
                  else onVerseNavigate?.(verseKey, verseInstance);
                }
              : undefined;
            const verseLabel = verseInstance?.verseName || formatVerseLabel(verseKey);
            const recipeLabel = verseInstance?.recipeKey
              ? formatVerseLabel(verseInstance.recipeKey)
              : "";
            const activityDot = resolveActivityDot(row);

            return (
              <div
                key={`friend-activity-${row?.id || index}`}
                className={`profile-friends-activity-row${canDeepLink ? " is-linked" : ""}`}
                onClick={handleRowClick}
                role={canDeepLink ? "button" : undefined}
                tabIndex={canDeepLink ? 0 : undefined}
                onKeyDown={canDeepLink ? (e) => { if (e.key === "Enter") handleRowClick(); } : undefined}
              >
                <div className="profile-friends-avatar-shell">
                  <ProtectedImage src={resolvedAvatar} alt={displayName} className="profile-friends-avatar" />
                </div>

                <div className="profile-friends-activity-copy">
                  <div className="profile-friends-activity-head">
                    <button
                      type="button"
                      className="profile-friends-profile-link"
                      onClick={(event) => {
                        event.stopPropagation();
                        onProfileNavigate?.(row?.actorUserId, username);
                      }}
                    >
                      <strong className="profile-friends-mention">@{username || "unknown"}</strong>
                      <span>{displayName}</span>
                    </button>
                    <small>{formatRelativeTimeShort(row?.occurredAt)}</small>
                  </div>

                  <p>{formatFriendActionLine(row)}</p>

                  <div className="profile-friends-activity-meta">
                    <span className={`profile-friends-presence is-${activityDot}`} aria-hidden="true" />
                    <small>{resolvePresenceLabel(row)}</small>
                    {recipeLabel ? <small>{recipeLabel}</small> : null}
                    {verseInstance?.defaultSurface ? <small>#{formatVerseLabel(verseInstance.defaultSurface)}</small> : null}
                  </div>

                  {/* Release 2.2.19k (owner, 19 Nov: K3): the chip names the Verse and nothing else. A friend's new
                      Verse still opens its preview (no word "Preview" in front of the name; it broke the chip onto
                      two lines); screen readers still hear where it goes. */}
                  {verseKey ? (
                    <button
                      type="button"
                      className="profile-activity-verse-chip"
                      aria-label={isCreatedVerse ? `Preview ${verseLabel}` : undefined}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isCreatedVerse) onVersePreviewNavigate?.(verseInstance);
                        else onVerseNavigate?.(verseKey, verseInstance);
                      }}
                    >
                      <NativeVerseTitle packet={verseDisplayPacket({...verseInstance,verseKey})}>{verseLabel}</NativeVerseTitle>
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}

          {canExpand ? (
            <button
              type="button"
              className="profile-friends-view-more"
              onClick={() => setExpanded((prev) => !prev)}
            >
              {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              <span>{expanded ? "Show less" : "View more"}</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
    </article>
  );
}
