import { CHANNEL_HUB_CONTEXT_LIMITS } from "./contextLimits.js";
import {
  CHANNEL_HUB_CONTEXT_ERROR_CODES,
  contextError,
} from "./contextErrors.js";

export const CHANNEL_HUB_CONTEXT_CURSOR_VERSION = 1;
const CURSOR_KINDS = new Set(["people", "material", "references"]);

function invalidCursor() {
  throw contextError(
    CHANNEL_HUB_CONTEXT_ERROR_CODES.INVALID_CURSOR,
    400,
    "Invalid context cursor",
  );
}

function validToken(value, max) {
  return typeof value === "string"
    && value.length > 0
    && value.length <= max
    && /^[A-Za-z0-9:._|-]+$/.test(value);
}

export function encodeChannelHubContextCursor({ kind, verseId, scope, anchor }) {
  if (!CURSOR_KINDS.has(kind)) invalidCursor();
  if (!Number.isSafeInteger(verseId) || verseId <= 0) invalidCursor();
  if (!validToken(scope, 96)) invalidCursor();
  if (!validToken(anchor, CHANNEL_HUB_CONTEXT_LIMITS.MAX_CURSOR_ANCHOR_LENGTH)) invalidCursor();
  const encoded = Buffer.from(JSON.stringify({
    v: CHANNEL_HUB_CONTEXT_CURSOR_VERSION,
    kind,
    verseId,
    scope,
    anchor,
  }), "utf8").toString("base64url");
  if (encoded.length > CHANNEL_HUB_CONTEXT_LIMITS.MAX_CURSOR_LENGTH) invalidCursor();
  return encoded;
}

export function decodeChannelHubContextCursor(value, { kind, verseId, scope }) {
  if (value == null) return null;
  if (
    typeof value !== "string"
    || value.length > CHANNEL_HUB_CONTEXT_LIMITS.MAX_CURSOR_LENGTH
    || !/^[A-Za-z0-9_-]+$/.test(value)
  ) invalidCursor();

  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
  } catch {
    invalidCursor();
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) invalidCursor();
  if (Object.keys(parsed).sort().join(",") !== "anchor,kind,scope,v,verseId") invalidCursor();
  if (
    parsed.v !== CHANNEL_HUB_CONTEXT_CURSOR_VERSION
    || parsed.kind !== kind
    || parsed.verseId !== verseId
    || parsed.scope !== scope
    || !validToken(parsed.anchor, CHANNEL_HUB_CONTEXT_LIMITS.MAX_CURSOR_ANCHOR_LENGTH)
  ) invalidCursor();
  if (encodeChannelHubContextCursor(parsed) !== value) invalidCursor();
  return parsed;
}
