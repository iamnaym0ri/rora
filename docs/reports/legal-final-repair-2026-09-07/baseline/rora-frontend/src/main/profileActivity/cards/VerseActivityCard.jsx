import { getVerseMeta, normalizeVerseKey } from "../../utils/verseVisuals.js";
import {
  formatRelativeTimeShort,
  formatVerseLabel,
  isRelativeTimeShortLabel,
} from "../lib/activityFormatters.js";

function asObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value;
}

function resolveTimestamp(value) {
  if (!value) return 0;
  const date = new Date(value);
  const stamp = date.getTime();
  return Number.isFinite(stamp) ? stamp : 0;
}

function hasStructuredVerseActivity(activity = {}) {
  const verseActivity = asObject(activity?.verseActivity);
  if (!verseActivity) return false;
  return (
    Object.prototype.hasOwnProperty.call(verseActivity, "activeNow")
    || Object.prototype.hasOwnProperty.call(verseActivity, "todayTimeline")
    || Object.prototype.hasOwnProperty.call(verseActivity, "countsByVerse")
    || Object.prototype.hasOwnProperty.call(verseActivity, "lastEventAt")
  );
}

// Phase 6 — the backend aggregate is now instance-native: self-verse rows carry
// an `instanceKey` (v:<verseId> / legacy:aesthetic_club) + a `displayName` so two
// self-verses sharing `aesthetic_club` no longer merge into one bucket. We keep
// `verseKey` for predefined meta lookup but render self-verses by `displayName`.
function normalizeActiveNowRows(rows = []) {
  return (Array.isArray(rows) ? rows : [])
    .map((row) => {
      const next = asObject(row) || {};
      return {
        verseKey: normalizeVerseKey(next.verseKey || next.verse_key || ""),
        instanceKey: String(next.instanceKey || "").trim(),
        displayName: String(next.displayName || "").trim(),
        isSelfVerse: next.isSelfVerse === true,
        isPredefined: next.isPredefined === true,
        verseId: Number(next.verseId) || null,
        slug: String(next.slug || "").trim() || null,
        recipeKey: String(next.recipeKey || "").trim() || null,
        defaultSurface: String(next.defaultSurface || "").trim() || null,
        navTarget: asObject(next.navTarget),
        lastActiveAt: String(next.lastActiveAt || next.last_active_at || next.createdAt || next.created_at || ""),
      };
    })
    .filter((row) => row.verseKey || row.instanceKey)
    .sort((a, b) => resolveTimestamp(b.lastActiveAt) - resolveTimestamp(a.lastActiveAt))
    .slice(0, 2);
}

function normalizeTimelineRows(rows = []) {
  return (Array.isArray(rows) ? rows : [])
    .map((row) => {
      const next = asObject(row) || {};
      return {
        verseKey: normalizeVerseKey(next.verseKey || next.verse_key || ""),
        instanceKey: String(next.instanceKey || "").trim(),
        displayName: String(next.displayName || "").trim(),
        isSelfVerse: next.isSelfVerse === true,
        isPredefined: next.isPredefined === true,
        verseId: Number(next.verseId) || null,
        slug: String(next.slug || "").trim() || null,
        recipeKey: String(next.recipeKey || "").trim() || null,
        defaultSurface: String(next.defaultSurface || "").trim() || null,
        navTarget: asObject(next.navTarget),
        surface: String(next.surface || "").trim() || null,
        eventType: String(next.eventType || next.event_type || "").trim().toLowerCase(),
        createdAt: String(next.createdAt || next.created_at || ""),
      };
    })
    .filter((row) => row.verseKey || row.instanceKey)
    .sort((a, b) => resolveTimestamp(b.createdAt) - resolveTimestamp(a.createdAt))
    .slice(0, 4);
}

// Prefer the instance-native `countsByInstance` array (rich rows). Fall back to
// the legacy `countsByVerse` object map for older payloads.
function normalizeCountRows(verseActivity = {}) {
  const activity = asObject(verseActivity) || {};
  const instanceRows = Array.isArray(activity.countsByInstance) ? activity.countsByInstance : null;
  if (instanceRows && instanceRows.length > 0) {
    return instanceRows
      .map((row) => {
        const next = asObject(row) || {};
        return {
          verseKey: normalizeVerseKey(next.verseKey || ""),
          instanceKey: String(next.instanceKey || "").trim(),
          displayName: String(next.displayName || "").trim(),
          isSelfVerse: next.isSelfVerse === true,
          isPredefined: next.isPredefined === true,
          verseId: Number(next.verseId) || null,
          slug: String(next.slug || "").trim() || null,
          recipeKey: String(next.recipeKey || "").trim() || null,
          defaultSurface: String(next.defaultSurface || "").trim() || null,
          count: Number(next.count) || 0,
        };
      })
      .filter((row) => (row.verseKey || row.instanceKey) && row.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
  }
  const input = asObject(activity.countsByVerse) || {};
  return Object.entries(input)
    .map(([verseKey, count]) => ({
      verseKey: normalizeVerseKey(verseKey),
      instanceKey: "",
      displayName: "",
      isSelfVerse: false,
      count: Number(count) || 0,
    }))
    .filter((row) => row.verseKey && row.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);
}

function resolveLegacyRows(activity = {}) {
  const primary = Array.isArray(activity?.verseActivity?.recentActivity)
    ? activity.verseActivity.recentActivity
    : [];
  if (primary.length > 0) return primary;

  return Array.isArray(activity?.verseActivityLegacy?.recentActivity)
    ? activity.verseActivityLegacy.recentActivity
    : [];
}

function formatEventVerb(eventType = "") {
  const key = String(eventType || "").trim().toLowerCase();
  if (key === "enter_verse") return "Entered";
  if (key === "dwell_ping") return "Stayed in";
  if (key === "visit") return "Visited";
  if (key === "action") return "Interacted in";
  return "Updated";
}

function resolveVerseName(verseKey, metaMap) {
  const key = normalizeVerseKey(verseKey);
  if (!key) return "Verse";
  const meta = getVerseMeta(key, metaMap);
  return meta?.displayName || formatVerseLabel(key);
}

// Phase 6 — self-verses share the `aesthetic_club` template key, so their meta
// lookup would collide. Render self-verses by the backend-provided instance
// display name (slug-based); predefined verses keep the meta-map display name.
function resolveRowName(row, metaMap) {
  const next = asObject(row) || {};
  if (next.isSelfVerse && next.displayName) return next.displayName;
  if (next.verseKey) return resolveVerseName(next.verseKey, metaMap);
  return next.displayName || "Verse";
}

export default function VerseActivityCard({ activity, metaMap, onVerseNavigate }) {
  const structured = hasStructuredVerseActivity(activity);

  if (structured) {
    const verseActivity = asObject(activity?.verseActivity) || {};
    const activeNow = normalizeActiveNowRows(verseActivity.activeNow);
    const timeline = normalizeTimelineRows(verseActivity.todayTimeline);
    const countsByVerse = normalizeCountRows(verseActivity);
    const lastSeen = formatRelativeTimeShort(verseActivity.lastEventAt);
    const session = asObject(verseActivity.sessionPresence) || {};
    const sessionVerse = asObject(session.verse);
    const sessionRows = sessionVerse
      ? normalizeActiveNowRows([{ ...sessionVerse, lastActiveAt: session.lastActiveAt }])
      : activeNow;
    const currentVerse = sessionRows[0] || null;
    const sessionState = String(session.state || (activeNow.length > 0 ? "active" : "recent")).toLowerCase();
    const hasLiveNow = sessionState === "active" && !!currentVerse;
    const lastSeenLine = lastSeen
      ? (lastSeen === "yesterday"
        ? "Last seen yesterday"
        : isRelativeTimeShortLabel(lastSeen)
          ? `Last seen ${lastSeen} ago`
          : `Last seen ${lastSeen}`)
      : "";

    return (
      <article className="main-profile-activity-card profile-activity-card profile-verse-card">
        <h4>Verse activity</h4>

        <div className="profile-verse-section">
          <small>{hasLiveNow ? "Active now" : sessionState === "away" ? "Away" : "Recent session"}</small>
          {!currentVerse ? (
            <p className="profile-verse-empty-inline">No verses active right now.</p>
          ) : (
            <div className="profile-verse-active-list">
              <button
                type="button"
                className={`profile-verse-active-row is-${sessionState}`}
                onClick={() => onVerseNavigate?.(currentVerse.verseKey, currentVerse)}
              >
                <span className="profile-verse-live-dot" />
                <span className="profile-verse-active-copy">
                  <strong>
                    {hasLiveNow
                      ? `Active in ${resolveRowName(currentVerse, metaMap)}`
                      : sessionState === "away"
                        ? `Away from ${resolveRowName(currentVerse, metaMap)}`
                        : `Last in ${resolveRowName(currentVerse, metaMap)}`}
                  </strong>{" "}
                  <small>
                    {[
                      currentVerse.recipeKey ? formatVerseLabel(currentVerse.recipeKey) : "",
                      currentVerse.defaultSurface ? `#${formatVerseLabel(currentVerse.defaultSurface)}` : "",
                      session.lastActiveAt ? (hasLiveNow ? "now" : `${formatRelativeTimeShort(session.lastActiveAt)} ago`) : "",
                    ].filter(Boolean).join(" · ")}
                  </small>
                </span>
              </button>
            </div>
          )}
        </div>

        <div className="profile-verse-section">
          <small>Today timeline</small>
          {timeline.length === 0 ? (
            <p className="profile-verse-empty-inline">No recent verse activity</p>
          ) : (
            <div className="profile-verse-timeline-list">
              {timeline.map((row, index) => (
                <button
                  type="button"
                  key={`verse-timeline-${row.instanceKey || row.verseKey}-${row.createdAt}-${index}`}
                  className="profile-verse-timeline-row"
                  onClick={() => onVerseNavigate?.(row.verseKey, row)}
                >
                  <span>{formatEventVerb(row.eventType)} {resolveRowName(row, metaMap)}</span>
                  <small>{formatRelativeTimeShort(row.createdAt)}</small>
                </button>
              ))}
            </div>
          )}
        </div>

        {countsByVerse.length > 0 ? (
          <div className="profile-verse-counts">
            {countsByVerse.map((row) => (
              <span key={`verse-count-${row.instanceKey || row.verseKey}`}>
                {resolveRowName(row, metaMap)}: {row.count}
              </span>
            ))}
          </div>
        ) : null}

        {lastSeenLine ? (
          <small className="profile-verse-last-seen">{lastSeenLine}</small>
        ) : null}
      </article>
    );
  }

  const rows = resolveLegacyRows(activity).slice(0, 2);

  return (
    <article className="main-profile-activity-card profile-activity-card profile-verse-card">
      <h4>Verse activity</h4>
      {rows.length === 0 ? (
        <p>No verse activity yet.</p>
      ) : rows.map((row, index) => {
        const verseKey = normalizeVerseKey(row?.verseKey);
        const meta = getVerseMeta(verseKey, metaMap);
        const key = row?.verseKey || `verse-row-${index}`;
        return (
          <p key={`va-${key}`}>
            {meta.displayName}: {Number(row?.eventCount || 0)} signals
          </p>
        );
      })}
    </article>
  );
}
