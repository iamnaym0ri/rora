import { CHANNEL_HUB_WALL_LIMITS } from "./wallSummaryLimits.js";
import {
  CHANNEL_HUB_WALL_ERROR_CODES,
  wallSummaryError,
} from "./wallSummaryErrors.js";

export const CHANNEL_HUB_WALL_CURSOR_VERSION = 1;

function invalidCursor() {
  throw wallSummaryError(
    CHANNEL_HUB_WALL_ERROR_CODES.INVALID_CURSOR,
    400,
    "Invalid wall summary cursor",
  );
}

function positiveSafeInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function canonicalIsoTimestamp(value) {
  if (typeof value !== "string" || value.length > 40) return null;
  const millis = Date.parse(value);
  if (!Number.isFinite(millis)) return null;
  const iso = new Date(millis).toISOString();
  return iso === value ? iso : null;
}

export function encodeChannelHubWallCursor({ verseId, activityAt, channelId }) {
  if (!positiveSafeInteger(verseId) || !positiveSafeInteger(channelId)) invalidCursor();
  const timestamp = canonicalIsoTimestamp(activityAt);
  if (!timestamp) invalidCursor();
  const encoded = Buffer.from(JSON.stringify({
    v: CHANNEL_HUB_WALL_CURSOR_VERSION,
    verseId,
    activityAt: timestamp,
    channelId,
  }), "utf8").toString("base64url");
  if (encoded.length > CHANNEL_HUB_WALL_LIMITS.MAX_CURSOR_LENGTH) invalidCursor();
  return encoded;
}

export function decodeChannelHubWallCursor(value, { verseId } = {}) {
  if (value == null) return null;
  if (
    typeof value !== "string"
    || value.length > CHANNEL_HUB_WALL_LIMITS.MAX_CURSOR_LENGTH
    || !/^[A-Za-z0-9_-]+$/.test(value)
  ) invalidCursor();

  let parsed;
  try {
    const decoded = Buffer.from(value, "base64url").toString("utf8");
    parsed = JSON.parse(decoded);
  } catch {
    invalidCursor();
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) invalidCursor();
  const keys = Object.keys(parsed).sort();
  if (keys.join(",") !== "activityAt,channelId,v,verseId") invalidCursor();
  if (parsed.v !== CHANNEL_HUB_WALL_CURSOR_VERSION) invalidCursor();
  if (!positiveSafeInteger(parsed.verseId) || !positiveSafeInteger(parsed.channelId)) invalidCursor();
  const timestamp = canonicalIsoTimestamp(parsed.activityAt);
  if (!timestamp) invalidCursor();
  if (verseId != null && Number(parsed.verseId) !== Number(verseId)) invalidCursor();

  // Buffer decoding is permissive; a canonical re-encode closes alternate or
  // partially decoded representations before the cursor reaches ordering code.
  const canonical = encodeChannelHubWallCursor({
    verseId: parsed.verseId,
    activityAt: timestamp,
    channelId: parsed.channelId,
  });
  if (canonical !== value) invalidCursor();
  return {
    version: parsed.v,
    verseId: parsed.verseId,
    activityAt: timestamp,
    channelId: parsed.channelId,
  };
}

export function compareWallActivity(left, right) {
  const time = String(right.activityAt).localeCompare(String(left.activityAt));
  if (time !== 0) return time;
  return Number(right.id) - Number(left.id);
}

export function isAfterWallCursor(channel, cursor) {
  if (!cursor) return true;
  if (channel.activityAt < cursor.activityAt) return true;
  if (channel.activityAt > cursor.activityAt) return false;
  return Number(channel.id) < Number(cursor.channelId);
}
