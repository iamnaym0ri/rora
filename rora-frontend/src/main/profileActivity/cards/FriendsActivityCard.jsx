import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, RefreshCw } from "lucide-react";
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
  if (eventType !== "friend_entered_verse" && eventType !== "friend_joined_verse") return "";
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
  };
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

function resolvePostId(row = {}) {
  const payload = row?.payload && typeof row.payload === "object" ? row.payload : {};
  const eventType = String(row.eventType || "").trim().toLowerCase();
  if (eventType !== "friend_posted_main_content") return null;
  const postId = String(payload.postId || payload.post_id || "").trim();
  return postId || null;
}

function resolvePostType(row = {}) {
  const payload = row?.payload && typeof row.payload === "object" ? row.payload : {};
  return String(payload.postType || payload.post_type || "post").trim().toLowerCase();
}

export default function FriendsActivityCard({
  rows = [],
  loading = false,
  error = "",
  hasFriends = true,
  onRetry,
  onVerseNavigate,
  onPostNavigate,
}) {
  const [expanded, setExpanded] = useState(false);

  const visibleRows = useMemo(
    () => (expanded ? rows : rows.slice(0, 4)),
    [expanded, rows]
  );

  const canExpand = rows.length > 4;

  return (
    <article className="main-profile-activity-card profile-activity-card profile-friends-card">
      <div className="profile-activity-card-head">
        <h4>Friends activity</h4>
        {typeof onRetry === "function" ? (
          <button
            type="button"
            className="profile-activity-refresh-btn is-icon"
            onClick={onRetry}
            aria-label="Refresh friends activity"
            title="Refresh friends activity"
          >
            <RefreshCw size={13} />
          </button>
        ) : null}
      </div>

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
            const postId = resolvePostId(row);
            const postType = resolvePostType(row);
            const canDeepLink = !!postId && !!row?.actorUserId && typeof onPostNavigate === "function";

            const handleRowClick = canDeepLink
              ? () => onPostNavigate(row.actorUserId, postId, postType)
              : undefined;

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
                  <img src={resolvedAvatar} alt={displayName} className="profile-friends-avatar" />
                </div>

                <div className="profile-friends-activity-copy">
                  <div className="profile-friends-activity-head">
                    <strong className="profile-friends-mention">@{username || "unknown"}</strong>
                    <span>{displayName}</span>
                    <small>{formatRelativeTimeShort(row?.occurredAt)}</small>
                  </div>

                  <p>{formatFriendActionLine(row)}</p>

                  {verseKey ? (
                    <button
                      type="button"
                      className="profile-activity-verse-chip"
                      onClick={(e) => { e.stopPropagation(); onVerseNavigate?.(verseKey, verseInstance); }}
                    >
                      {formatVerseLabel(verseKey)}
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
    </article>
  );
}
