// =====================================================================
// Outreach drafts — the pure contract (Track A / A2a)
// =====================================================================
//
// An outreach draft is a Verse the operator builds for a community they have
// found but not yet contacted. The community sees it through ONE secret
// preview link, signed out, for thirty days. Everything in this file is pure:
// no database, no network, no environment reads except where a function takes
// `env` as an argument. The service and routes compose it.
//
// THE PREVIEW TOKEN follows `roraArch/contracts/inviteToken.js` exactly —
// 32 random bytes, base64url, stored as a domain-separated SHA-256 plus a
// six-character display tail — with its OWN domain label, so an invite token
// can never be looked up as a preview token or the reverse. The raw token is
// also sealed under the protected-data key (bound to the draft's reserved
// slug) so the operator panel can copy the link again; the sealed copy is
// readable only by the backend holding RORA_DATA_KEY_*.

import { randomBytes, randomInt } from "node:crypto";

import { decryptField, encryptField, lookupHash } from "../../shared/protectedData.js";

// ------------------------------------------------------------ vocabulary ---

export const DRAFT_STATUS = Object.freeze({
  ACTIVE: "active",
  EXPIRED: "expired",
  DISCARDED: "discarded",
  // Reserved for A2b. Nothing in A2a writes it; the guard and the transition
  // helper already treat it as terminal and as "no longer a draft".
  CLAIMED: "claimed",
});

export const TERMINAL_DRAFT_STATUSES = Object.freeze([
  DRAFT_STATUS.EXPIRED,
  DRAFT_STATUS.DISCARDED,
  DRAFT_STATUS.CLAIMED,
]);

// Why a draft ended. Mirrors the migration's check constraint.
export const DRAFT_ENDED_REASON = Object.freeze({
  EXPIRED: "expired",
  OPERATOR_DISCARDED: "operator_discarded",
  // Generation failed before or during Verse creation; the resolver already
  // discarded any Verse it made.
  CREATION_FAILED: "creation_failed",
  // The Verse was created but could not be bound to its record, so it was
  // closed through the lifecycle authority.
  RECORD_FAILED: "record_failed",
  // A reservation the request never finished (the process died mid-way),
  // reconciled by the expiry job.
  CREATION_INCOMPLETE: "creation_incomplete",
  CLAIMED: "claimed",
});

export const DRAFT_TTL_DAYS = 30;

/**
 * NAME RETENTION (Track A / A2c, R3). A community's public name is the one
 * fact about a prospect this table holds. Ninety days after a draft ends, it
 * is replaced by a marker: the row, its id and its timestamps stay, so the
 * lifecycle record survives, but the community stops being named.
 *
 * A marker rather than an empty string because the applied A2a migration
 * checks `char_length(btrim(community_public_name)) between 1 and 40`, and
 * loosening a live constraint is not an additive migration.
 */
export const NAME_RETENTION_DAYS = 90;
export const REDACTED_COMMUNITY_NAME = "(removed)";

export function isRedactedCommunityName(name) {
  return String(name ?? "") === REDACTED_COMMUNITY_NAME;
}

// The three live recipes, and the label each preview names itself by.
export const OUTREACH_RECIPES = Object.freeze({
  "editorial_journal.reader": "Reader",
  "gallery_showcase.showcase_wall": "Showcase",
  "chat_community.channel_hub": "Channel Hub",
});

export function isOutreachRecipe(recipeKey) {
  return Object.prototype.hasOwnProperty.call(OUTREACH_RECIPES, String(recipeKey || ""));
}

// Same bounds as the generate route's human inputs (planSchema IDENTITY_BOUNDS
// and DESCRIPTION_INPUT_MAX), restated as numbers so this file stays pure.
export const COMMUNITY_NAME_MAX = 40;
export const DRAFT_DESCRIPTION_MAX = 1000;

// ------------------------------------------------------------- the token ---

// Separate from the invite domain (`verse_invite`) on purpose.
export const PREVIEW_TOKEN_LOOKUP_LABEL = "verse_outreach_preview";
const PREVIEW_TOKEN_SEAL_PURPOSE = "outreach_preview_token";

// 32 bytes base64url, unpadded, is always 43 characters.
const PREVIEW_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function generatePreviewToken() {
  return randomBytes(32).toString("base64url");
}

export function isWellFormedPreviewToken(token) {
  return typeof token === "string" && PREVIEW_TOKEN_PATTERN.test(token);
}

export function previewTokenHash(token) {
  const value = String(token || "").trim();
  return value ? lookupHash(value, PREVIEW_TOKEN_LOOKUP_LABEL) : null;
}

export function previewTokenTail(token) {
  const value = String(token || "");
  return value ? value.slice(-6) : null;
}

function sealContext(verseSlug) {
  return `verse_outreach_draft:${String(verseSlug)}`;
}

export function sealPreviewToken({ token, verseSlug }) {
  return encryptField({
    purpose: PREVIEW_TOKEN_SEAL_PURPOSE,
    context: sealContext(verseSlug),
    plaintext: String(token),
  });
}

export function revealPreviewToken({ sealed, verseSlug }) {
  return decryptField({
    purpose: PREVIEW_TOKEN_SEAL_PURPOSE,
    context: sealContext(verseSlug),
    ciphertext: String(sealed),
  });
}

/** The columns to insert for a freshly minted token. Never the raw token. */
export function previewTokenColumns({ token, verseSlug }) {
  return {
    preview_token_hash: previewTokenHash(token),
    preview_token_tail: previewTokenTail(token),
    preview_token_sealed: sealPreviewToken({ token, verseSlug }),
  };
}

// The canonical recipient URL path. The origin is the production web domain
// (recorded for Track B's deep links in the coordination log).
export function previewPath(token) {
  return `/p/${token}`;
}

// ------------------------------------------------------- the neutral slug ---

// `d-` plus eight lowercase letters. Never derived from the community's name:
// the address a recipient might see or share says nothing about who it is for.
// Consonants only (20^8 ≈ 2.6e10 addresses), so a generated address cannot
// spell a word and needs no identity moderation of its own.
export const DRAFT_SLUG_PATTERN = /^d-[a-z]{8}$/;
const SLUG_ALPHABET = "bcdfghjklmnpqrstvwxz";

export function generateDraftSlug() {
  let tail = "";
  for (let i = 0; i < 8; i += 1) tail += SLUG_ALPHABET[randomInt(SLUG_ALPHABET.length)];
  return `d-${tail}`;
}

// ------------------------------------------------------- operator inputs ---

/**
 * Validate the draft-mode body of `POST /verses/generate`.
 *
 * Draft mode takes exactly three human inputs: the community's PUBLIC name, the
 * recipe the operator picked, and a STRUCTURAL description (how the community
 * works, not its content). Privacy and the address are not inputs: every draft
 * is `invite_only` and gets a neutral generated slug.
 *
 * Returns `{ error: [status, code, message] }` or
 * `{ communityName, recipeKey, description }`.
 */
export function readDraftIdentity(body) {
  if (!body || typeof body !== "object") {
    return { error: [400, "invalid_request", "A request body is required."] };
  }
  const communityName = typeof body.name === "string" ? body.name.trim() : "";
  if (!communityName) {
    return { error: [400, "name_required", "Give the community's public name."] };
  }
  if (communityName.length > COMMUNITY_NAME_MAX) {
    return { error: [400, "name_required", `Keep the name under ${COMMUNITY_NAME_MAX} characters.`] };
  }
  const recipeKey = typeof body.recipeHint === "string" ? body.recipeHint.trim() : "";
  if (!isOutreachRecipe(recipeKey)) {
    return { error: [400, "recipe_required", "Pick the recipe this draft is built on."] };
  }
  const description = typeof body.description === "string" ? body.description.trim() : "";
  if (!description) {
    return { error: [400, "description_required", "Describe how the community works."] };
  }
  if (description.length > DRAFT_DESCRIPTION_MAX) {
    return {
      error: [400, "description_too_long",
        `Keep the description under ${DRAFT_DESCRIPTION_MAX} characters.`],
    };
  }
  return { communityName, recipeKey, description };
}

/** Did a multipart request carry any file at all? Draft mode accepts none. */
export function requestCarriesFiles(files) {
  if (!files) return false;
  if (Array.isArray(files)) return files.length > 0;
  return Object.values(files).some((entry) => Array.isArray(entry) ? entry.length > 0 : Boolean(entry));
}

// --------------------------------------------------------- read-time rule ---

/**
 * Can this draft's preview be read right now?
 *
 * Status AND expiry, both at read time. A draft past `expires_at` is dead even
 * while its row still says `active`, so a late or failed expiry job can never
 * extend access. An unbound reservation (no Verse yet) is not readable either.
 */
export function isDraftPreviewReadable(draft, now = Date.now()) {
  if (!draft || draft.status !== DRAFT_STATUS.ACTIVE) return false;
  if (!(Number(draft.verse_id) > 0)) return false;
  const expiresAt = Date.parse(draft.expires_at);
  return Number.isFinite(expiresAt) && expiresAt > now;
}

/**
 * The status the operator panel shows: an `active` row whose expiry has
 * passed reads as `expired` even before the job has moved it.
 */
export function effectiveDraftStatus(draft, now = Date.now()) {
  if (!draft) return null;
  if (draft.status !== DRAFT_STATUS.ACTIVE) return draft.status;
  const expiresAt = Date.parse(draft.expires_at);
  return Number.isFinite(expiresAt) && expiresAt <= now ? DRAFT_STATUS.EXPIRED : DRAFT_STATUS.ACTIVE;
}
