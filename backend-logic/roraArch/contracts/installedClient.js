/**
 * What the installed client says it is — and what that is allowed to change.
 *
 * ─── The one rule ──────────────────────────────────────────────────────────
 *
 * A client-declared capability guides COMPATIBILITY and never AUTHORIZATION.
 * Nothing in this file may widen what an account can read or write. A header is
 * supplied by the caller, so treating it as permission would let any caller
 * grant themselves anything. Session, account and Verse authority are decided
 * exactly as they were before this existed, and they are decided independently.
 *
 * What it legitimately answers is narrower and real: a shipped app binary
 * cannot be updated on demand, so the server has to be able to tell that this
 * build does not know how to render a recipe that exists, and say so, rather
 * than letting it silently mangle the payload.
 *
 * ─── Shape ─────────────────────────────────────────────────────────────────
 *
 *   X-Rora-Client: platform=ios; app=1.4.0+212; contract=1; caps=reader,showcase
 *
 * Unknown keys are ignored, so the grammar can grow without breaking an older
 * server. A missing header is an ordinary web browser or an older build: both
 * are fully supported and must behave exactly as they did before. That is why
 * every field is optional and why `UNKNOWN_CLIENT` is a real value rather than
 * null — callers should never have to null-check their way to the old
 * behaviour.
 */

/** Bounds. A header is attacker-controlled; none of this may be unbounded. */
const MAX_HEADER = 512;
const MAX_CAPABILITIES = 40;
const MAX_TOKEN = 64;
const PLATFORMS = Object.freeze(["ios", "android", "web"]);
const SAFE_TOKEN = /^[a-z0-9][a-z0-9._-]*$/;
const VERSION = /^(\d{1,4})(?:\.(\d{1,4}))?(?:\.(\d{1,4}))?(?:\+([a-z0-9.-]{1,32}))?$/i;

/** The current mobile contract revision the server speaks. */
export const MOBILE_CONTRACT_REVISION = 1;

/**
 * A client that told us nothing. Web browsers and pre-contract builds land
 * here, and they are fully supported: `capabilities` is null, meaning "no
 * declaration", which is NOT the same as an empty set.
 */
export const UNKNOWN_CLIENT = Object.freeze({
  declared: false,
  platform: null,
  appVersion: null,
  build: null,
  contractRevision: null,
  capabilities: null,
});

export const CLIENT_HEADER = "x-rora-client";

/**
 * Parse the header into a bounded descriptor. Never throws.
 *
 * Anything malformed degrades to UNKNOWN_CLIENT rather than to an error: a
 * client that garbles its own metadata is still entitled to the ordinary,
 * fully-supported behaviour.
 */
export function parseInstalledClient(headerValue) {
  const raw = typeof headerValue === "string" ? headerValue.trim() : "";
  if (!raw || raw.length > MAX_HEADER) return UNKNOWN_CLIENT;

  const fields = new Map();
  for (const part of raw.split(";")) {
    const index = part.indexOf("=");
    if (index <= 0) continue;
    const key = part.slice(0, index).trim().toLowerCase();
    const value = part.slice(index + 1).trim();
    if (!key || value.length > MAX_HEADER) continue;
    // An empty `caps=` is a real declaration — "this build renders nothing" —
    // and must stay distinct from a header that never mentioned capabilities.
    // Every other key with no value is noise.
    if (!value && key !== "caps") continue;
    if (!fields.has(key)) fields.set(key, value); // First wins; no override by repetition.
  }
  if (!fields.size) return UNKNOWN_CLIENT;

  const platform = String(fields.get("platform") || "").toLowerCase();
  const version = VERSION.exec(String(fields.get("app") || "")) || null;
  const contract = Number.parseInt(fields.get("contract") || "", 10);

  const capabilities = fields.has("caps")
    ? new Set(
        String(fields.get("caps"))
          .split(",")
          .map((entry) => entry.trim().toLowerCase())
          .filter((entry) => entry && entry.length <= MAX_TOKEN && SAFE_TOKEN.test(entry))
          .slice(0, MAX_CAPABILITIES),
      )
    : null;

  const descriptor = {
    declared: true,
    platform: PLATFORMS.includes(platform) ? platform : null,
    appVersion: version ? `${Number(version[1])}.${Number(version[2] || 0)}.${Number(version[3] || 0)}` : null,
    build: version?.[4] || null,
    contractRevision: Number.isInteger(contract) && contract >= 0 && contract <= 9999 ? contract : null,
    capabilities,
  };
  return Object.freeze(descriptor);
}

/** Express middleware. Attaches `req.installedClient`; authorizes nothing. */
export function installedClientMiddleware(req, _res, next) {
  req.installedClient = parseInstalledClient(req.get?.(CLIENT_HEADER));
  next();
}

/**
 * Can this build render this recipe?
 *
 * Only a client that actually declared a capability list can be found wanting.
 * No declaration means the old behaviour, which is "render it" — the web client
 * ships with the server and an older app predates the contract entirely.
 */
export function supportsRecipe(client, recipeKey) {
  const key = String(recipeKey || "").trim().toLowerCase();
  if (!key) return true;
  const declared = client?.capabilities;
  if (!declared) return true;
  return declared.has(key) || declared.has(recipeFamily(key));
}

/** `editorial_journal.reader` → `editorial_journal`. */
function recipeFamily(key) {
  const dot = key.indexOf(".");
  return dot > 0 ? key.slice(0, dot) : key;
}

export const RECIPE_STATE = Object.freeze({
  SUPPORTED: "supported",
  UPDATE_REQUIRED: "update_required",
});

/**
 * The compatibility verdict for one persisted recipe instance.
 *
 * The identity and the payload are returned untouched in both cases. An
 * unsupported recipe is NOT coerced into a known one and NOT rewritten: it is
 * labelled, its recipe-specific mutations are withheld, and the client is told
 * to update. Silently reinterpreting a payload it does not understand is how a
 * stale build destroys someone's Verse.
 */
export function recipeCompatibility(client, recipeKey) {
  const supported = supportsRecipe(client, recipeKey);
  return Object.freeze({
    recipeKey: recipeKey ?? null,
    state: supported ? RECIPE_STATE.SUPPORTED : RECIPE_STATE.UPDATE_REQUIRED,
    supported,
    // Reads stay available so someone can still navigate away from it.
    mutationsAllowed: supported,
  });
}
