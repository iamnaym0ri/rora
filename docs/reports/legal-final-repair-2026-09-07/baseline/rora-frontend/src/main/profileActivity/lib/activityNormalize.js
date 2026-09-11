function toNumberOrNull(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function asObject(value) {
  if (!value) return {};
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  if (typeof value === "object" && !Array.isArray(value)) return value;
  return {};
}

function cleanText(value = "") {
  const next = String(value || "").trim();
  return next;
}

function eventTypeToAction(eventType = "") {
  const key = String(eventType || "").trim().toLowerCase();
  if (key === "friend_entered_verse") return "entered a verse";
  if (key === "friend_joined_verse") return "joined a verse";
  if (key === "friend_created_verse") return "created a new Verse";
  if (key === "friend_posted_main_content") return "posted on Main";
  if (key === "friend_updated_profile") return "updated profile";
  return "activity update";
}

function eventTypeToDetail(eventType = "", payload = {}) {
  const key = String(eventType || "").trim().toLowerCase();
  if (key === "friend_entered_verse") {
    const verseName = cleanText(payload.verseName || payload.verse_name || payload.verseKey || payload.verse_key);
    return verseName ? `Entered ${verseName}` : "Entered a verse";
  }
  if (key === "friend_joined_verse") {
    const verseName = cleanText(payload.verseName || payload.verse_name || payload.verseKey || payload.verse_key);
    return verseName ? `Joined ${verseName}` : "Joined a verse";
  }
  if (key === "friend_created_verse") {
    const verseName = cleanText(payload.verseName || payload.verse_name);
    return verseName ? `Published ${verseName}` : "Published a new Verse";
  }
  if (key === "friend_posted_main_content") {
    const postType = cleanText(payload.postType || payload.post_type).toLowerCase();
    return postType === "tweet" ? "Shared a tweet" : "Shared a post";
  }
  if (key === "friend_updated_profile") {
    const fields = Array.isArray(payload.changedFields)
      ? payload.changedFields
      : (Array.isArray(payload.changed_fields) ? payload.changed_fields : []);
    const cleaned = fields.map((field) => cleanText(field)).filter(Boolean);
    return cleaned.length > 0 ? `Updated ${cleaned.join(", ")}` : "Updated profile";
  }
  return "";
}

function buildFriendCompositeKey(row = {}) {
  const stamp = cleanText(row.occurredAt || row.created_at || row.createdAt);
  const actor = String(row.actorUserId ?? row.actor_user_id ?? "").trim();
  const type = cleanText(row.eventType || row.event_type);
  const payload = asObject(row.payload);
  const verse = cleanText(payload.verseKey || payload.verse_key);
  return `${stamp}|${actor}|${type}|${verse}`;
}

export function makeFriendActivityKey(row = {}) {
  if (row.id != null) return `id:${String(row.id)}`;
  return `fallback:${buildFriendCompositeKey(row)}`;
}

export function normalizeFriendActivityRow(input = {}) {
  const payload = asObject(input.payload);
  const payloadActor = asObject(payload.actor);
  const eventType = cleanText(input.eventType || input.event_type);

  const username = cleanText(
    payloadActor.username ||
    payloadActor.handle ||
    input.username ||
    input.actorUsername ||
    payload.username ||
    payload.actorUsername ||
    ""
  );
  const displayName = cleanText(
    payloadActor.displayName ||
    payloadActor.display_name ||
    payloadActor.name ||
    input.displayName ||
    input.display_name ||
    payload.displayName ||
    payload.actorDisplayName ||
    username ||
    "Unknown"
  );

  const occurredAt = cleanText(
    input.occurredAt ||
    input.created_at ||
    input.createdAt ||
    input.timestamp ||
    ""
  );

  const action = cleanText(payload.action || input.action) || eventTypeToAction(eventType);
  const detail = cleanText(payload.detail || input.detail) || eventTypeToDetail(eventType, payload);

  const row = {
    id: input.id ?? null,
    actorUserId: toNumberOrNull(
      input.actorUserId ??
      input.actor_user_id ??
      payload.actorUserId ??
      payload.actor_user_id ??
      payloadActor.userId ??
      payloadActor.user_id ??
      payloadActor.id
    ),
    username: username || "Unknown",
    displayName,
    avatar: cleanText(
      payloadActor.pfp ||
      payloadActor.pfp_url ||
      payloadActor.pfpUrl ||
      payloadActor.profilePicture ||
      payloadActor.profile_picture ||
      payloadActor.profile_pic ||
      payloadActor.profilePic ||
      payloadActor.profile_image ||
      payloadActor.profileImage ||
      payloadActor.avatar ||
      payloadActor.image ||
      payloadActor.picture ||
      input.avatar ||
      input.profilePicture ||
      input.profile_picture ||
      input.profile_pic ||
      input.profilePic ||
      input.profile_image ||
      input.profileImage ||
      input.picture ||
      input.pfp ||
      input.pfp_url ||
      input.pfpUrl ||
      payload.avatar ||
      payload.profilePicture ||
      payload.profile_picture ||
      payload.profile_pic ||
      payload.profilePic ||
      payload.profile_image ||
      payload.profileImage ||
      payload.pfp ||
      payload.pfp_url ||
      payload.pfpUrl ||
      ""
    ),
    eventType: eventType || "activity",
    action,
    detail,
    payload,
    occurredAt: occurredAt || null,
    presenceStatus: cleanText(input.presenceStatus || input.presence_status) || "offline",
    presenceLastActiveAt: cleanText(input.presenceLastActiveAt || input.presence_last_active_at) || null,
  };

  return row;
}

export function dedupeFriendActivityRows(rows = [], limit = 25) {
  const seen = new Set();
  const output = [];

  for (const item of rows || []) {
    const normalized = normalizeFriendActivityRow(item);
    const key = makeFriendActivityKey(normalized);
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(normalized);
    if (output.length >= limit) break;
  }

  return output;
}

export function normalizeFriendActivityRows(rows = [], limit = 25) {
  return dedupeFriendActivityRows(rows, limit);
}

function resolveArtist(detail = {}, fallback = "") {
  if (Array.isArray(detail.artists)) {
    const names = detail.artists
      .map((entry) => {
        if (typeof entry === "string") return cleanText(entry);
        if (entry && typeof entry === "object") return cleanText(entry.name || entry.title);
        return "";
      })
      .filter(Boolean);
    if (names.length > 0) return names.join(", ");
  }

  const direct = cleanText(detail.artist || detail.artist_name || detail.artistName || fallback);
  return direct;
}

function resolveTrackTitle(detail = {}, fallback = "") {
  return cleanText(
    detail.track_name ||
    detail.trackName ||
    detail.title ||
    detail.song ||
    detail.item?.name ||
    fallback
  );
}

function resolveThumb(detail = {}, input = {}) {
  return cleanText(
    detail.album_art ||
    detail.albumArt ||
    detail.image ||
    detail.thumb ||
    detail.thumbnail ||
    detail.cover ||
    input.album_art ||
    input.albumArt ||
    input.image ||
    ""
  );
}

function resolveSummary(input = {}, detail = {}, trackTitle = "", artist = "") {
  const explicit = cleanText(input.summary || input.activity_summary || input.message);
  if (explicit) return explicit;

  if (trackTitle && artist) return `${trackTitle} · ${artist}`;
  if (trackTitle) return trackTitle;

  const activityType = cleanText(input.activityType || input.activity_type || detail.activityType || detail.type);
  return activityType || "Activity update";
}

function buildConnectorCompositeKey(row = {}) {
  const stamp = cleanText(row.occurredAt || row.created_at || row.createdAt);
  const connector = cleanText(row.connectorType || row.connector_type || row.connectorKey || row.connector_key);
  const summary = cleanText(row.summary || row.activity_type || row.activityType);
  return `${stamp}|${connector}|${summary}`;
}

export function makeConnectorActivityKey(row = {}) {
  if (row.id != null) return `id:${String(row.id)}`;
  return `fallback:${buildConnectorCompositeKey(row)}`;
}

export function normalizeConnectorActivityRow(input = {}) {
  const detail = asObject(input.detail);

  const connectorType = cleanText(input.connectorType || input.connector_type || input.connectorKey || input.connector_key || "custom");
  const connectorKey = cleanText(input.connectorKey || input.connector_key || connectorType);

  const isPlaying = (
    input.isPlaying === true ||
    input.is_playing === true ||
    detail.isPlaying === true ||
    detail.is_playing === true ||
    String(input.activityType || input.activity_type || "").toLowerCase() === "now_playing"
  );

  const trackTitle = resolveTrackTitle(detail, cleanText(input.trackTitle || input.track_name));
  const artist = resolveArtist(detail, cleanText(input.artist || input.artist_name));

  return {
    id: input.id ?? null,
    connectorType: connectorType || "custom",
    connectorKey: connectorKey || connectorType || "custom",
    summary: resolveSummary(input, detail, trackTitle, artist),
    detail,
    occurredAt: cleanText(input.occurredAt || input.occurred_at || input.created_at || input.createdAt) || null,
    mediaThumbUrl: resolveThumb(detail, input) || "",
    isPlaying,
    trackTitle,
    artist,
  };
}

export function dedupeConnectorActivityRows(rows = [], limit = 10) {
  const seen = new Set();
  const output = [];

  for (const item of rows || []) {
    const normalized = normalizeConnectorActivityRow(item);
    const key = makeConnectorActivityKey(normalized);
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(normalized);
    if (output.length >= limit) break;
  }

  return output;
}

export function normalizeConnectorActivityRows(rows = [], limit = 10) {
  return dedupeConnectorActivityRows(rows, limit);
}
