/**
 * THE PUBLICATION GATE, FOR AN EDIT.
 *
 * `screenForPublication` runs before a post is first written. Nothing ran it
 * when a post was changed afterwards, so an approved post could be edited into
 * anything — new text, a replacement picture, a link to someone else's bytes —
 * and stay public, because every later hook either runs after the commit or
 * defers to the decision recorded for the OLD content. A person's approval was
 * the worst case: the worker skips anything a person has decided, so media
 * added after a moderator restored a post was never screened at all.
 *
 * This applies the create-time gate to the edited content, before the write:
 *
 *   UNCHANGED  the screened content (text, recipe prose and attachments) is the
 *              same — a pin, a cover, a visibility change re-posting what it
 *              was rendered with. The existing gate block is carried forward
 *              untouched, so the decision already made still governs it.
 *   REFUSED    the edit is not written. Same floor and same vague reason as a
 *              create.
 *   HELD       the edit is written with a new `metadata.moderationGate`; the
 *              database trigger `rora_post_publication_edit_hold_v1` hides the
 *              post in the same transaction (TRACK_B_2026-10-03_publication_
 *              gate_edits.sql). An approval of the previous revision does not
 *              carry over to this one.
 *   APPROVED   the edit is written without a block. A post that is already
 *              hidden stays hidden: an edit never releases anything.
 *
 * WHAT COUNTS AS A CHANGE. Body and public recipe prose are compared exactly.
 * Attachments are compared as a set of object identities, not URL spellings: the update path turns a
 * re-posted gateway URL back into the stored Storage URL, so a pin toggle
 * re-spells every URL without changing a byte, and treating that as an edit
 * would hide every approved picture post whenever its owner pinned it.
 * Reordering is not a change either. Adding, replacing or removing an
 * attachment is, and so is changing an item's declared kind.
 *
 * A post that is already held for the gate is re-screened even when only the
 * spelling changed, because the worker releases a hold only for the exact
 * revision it was bound to; re-binding it costs nothing visible (the post is
 * hidden either way) and keeps the hold releasable.
 *
 * POLICY CHOICE, recorded in the Phase 8B follow-up report: a text-only edit of
 * an approved picture post is held until the whole post is re-screened, as a
 * new post with that text and those pictures would be. That is the
 * conservative reading of "changed content receives the required checks".
 */

import { verseTextPolicy } from "../textSafety/textPolicy.js";
import { recipePublicationText } from "./recipePublicationText.js";
import { GATE_OUTCOMES, gateBlockFor, holdStageOf, screenForPublication, sourceRevisionFor } from "./publicationGate.js";
import * as policyService from "./policyService.js";
import * as repository from "./repository.js";
import { resolveOwnMediaUrl, resolveTrustedStorageUrl } from "../../mediaArch/mediaReference.js";
import { logger } from "../../shared/logger.js";

export const EDIT_DECISIONS = Object.freeze({
  UNCHANGED: "unchanged",
  REFUSED: "refused",
  HELD: "held",
  APPROVED: "approved",
});

/** The attachment list in every shape a post stores it: Verse arrays, Main `{ visualMedia }`, a single item. */
export function mediaItemsOf(media) {
  let value = media;
  if (typeof value === "string") {
    try { value = JSON.parse(value); } catch { value = value.trim() ? [value] : []; }
  }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    value = Array.isArray(value.visualMedia) ? value.visualMedia : [value];
  }
  return Array.isArray(value) ? value : [];
}

function versionOf(search) {
  try { return new URLSearchParams(search || "").get("v") || ""; } catch { return ""; }
}

function urlIdentity(raw) {
  const url = String(raw || "").trim();
  if (!url) return "none";
  const own = resolveOwnMediaUrl(url);
  if (own) return `object:${own.bucket}/${own.objectKey}?v=${versionOf(own.search)}`;
  const stored = resolveTrustedStorageUrl(url);
  if (stored) return `object:${stored.bucket}/${stored.objectKey}?v=${versionOf(stored.search)}`;
  const owned = /\/media\/owned\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?=$|[/?#])/i.exec(url);
  if (owned) return `owned:${owned[1].toLowerCase()}`;
  return `url:${url}`;
}

/**
 * One attachment's identity: the object its key names AND the object its URL
 * names, plus its declared kind. Both halves are kept so an item cannot keep an
 * old key while pointing its URL somewhere new.
 */
function mediaIdentity(entry) {
  const item = typeof entry === "string" ? { url: entry } : (entry && typeof entry === "object" ? entry : {});
  const key = item.storageObjectKey || item.storage_object_key || item.storagePath || item.objectKey || null;
  const bucket = item.storageBucket || item.storage_bucket || String(process.env.SUPABASE_MEDIA_BUCKET || "rora-media");
  const kind = String(item.kind || item.type || "").toLowerCase().split("/")[0];
  return JSON.stringify([key ? `object:${bucket}/${key}` : null, urlIdentity(item.url || item.image || item.src), kind]);
}

function sameAttachmentSet(previous, next) {
  if (previous.length !== next.length) return false;
  const left = previous.map(mediaIdentity).sort();
  const right = next.map(mediaIdentity).sort();
  return left.every((value, index) => value === right[index]);
}

/** A hold the gate placed and nobody has decided yet — the only hold an edit may re-bind. */
export function isPendingPublicationHold(state) {
  return Boolean(
    state
    && state.visibility_state === "soft_hidden"
    && state.decision_state === "pending_review"
    && !state.actioned_by
    && state.metadata
    && typeof state.metadata.publicationGate === "object"
    && state.metadata.publicationGate !== null,
  );
}

async function readPostState(postId) {
  if (postId == null) return null;
  try {
    return await repository.getSubjectState("post", String(postId));
  } catch (err) {
    // Unreadable state only skips the re-binding of a respelled hold; the hold
    // itself stays, so this fails closed.
    logger.warn({ err, postId, context: "screenPostEdit.state" }, "Moderation state unavailable for an edit");
    return null;
  }
}

/**
 * Screen an edit before it is written.
 *
 * @param {object} args
 * @param {{text?: string, media?: unknown, metadata?: object}|null} args.previous
 *   The stored post. `null` (unreadable) screens the edit as a change.
 * @param {{text?: string, media?: unknown}} args.next  The content about to be stored.
 * @param {number|string|null} args.postId  Read for the moderation state only when needed.
 * @returns {Promise<{decision: string, gate: object|null, moderationGate?: object|null,
 *   review: {status: string, reason: string}|null, safeReason?: string}>}
 */
export async function screenPostEdit({
  previous = null,
  next = {},
  postId = null,
  surface = "post_edit",
  policy = policyService,
  readState = readPostState,
  // Passed through to the create-time gate: the submitter (stage lookups
  // match only their objects), server-staged objects for new uploads, and
  // the resolver seam for tests.
  ownerUserId = null,
  mediaObjects = null,
  resolveMedia = undefined,
  // The text rule of the post's own Verse (textSafety/textPolicy.js); resolved
  // from `postId` when not given. A Main post is public.
  textPolicy = undefined,
  resolveTextPolicy = verseTextPolicy,
} = {}) {
  const nextText = String(next?.text ?? "");
  const nextMedia = mediaItemsOf(next?.media);
  const previousText = String(previous?.text ?? "");
  const previousMedia = mediaItemsOf(previous?.media);

  const nextMetadata = next?.metadata ?? previous?.metadata;
  const changed = !previous || previousText !== nextText || !sameAttachmentSet(previousMedia, nextMedia)
    || JSON.stringify(recipePublicationText(previous?.metadata)) !== JSON.stringify(recipePublicationText(nextMetadata));
  if (!changed) {
    const respelled = sourceRevisionFor({ text: previousText, mediaUrls: previousMedia, metadata: previous?.metadata })
      !== sourceRevisionFor({ text: nextText, mediaUrls: nextMedia, metadata: nextMetadata });
    if (!respelled || !isPendingPublicationHold(await readState(postId))) {
      return { decision: EDIT_DECISIONS.UNCHANGED, gate: null, review: null };
    }
  }

  const rule = textPolicy ?? (postId != null ? await resolveTextPolicy({ postId }) : undefined);
  const gate = await screenForPublication({
    text: nextText, mediaUrls: nextMedia, metadata: nextMetadata, surface, policy, ownerUserId, mediaObjects,
    ...(rule ? { textPolicy: rule } : {}),
    ...(resolveMedia ? { resolveMedia } : {}),
  });
  if (gate.outcome === GATE_OUTCOMES.REJECTED) {
    return { decision: EDIT_DECISIONS.REFUSED, gate, safeReason: gate.safeReason, review: null };
  }
  const block = gateBlockFor(gate);
  const held = block?.hold === true;
  return {
    decision: held ? EDIT_DECISIONS.HELD : EDIT_DECISIONS.APPROVED,
    gate,
    moderationGate: block,
    review: held ? { status: "in_review", reason: block.holdReason, stage: holdStageOf(block) } : null,
  };
}

/**
 * The metadata to store for a screened edit.
 *
 * UNCHANGED carries the stored block exactly, so the trigger sees no change and
 * the worker's equality check on a pending hold still holds. Otherwise the new
 * block replaces the old one, and an approved edit stores none.
 */
export function metadataWithEditGate(metadata, editGate, previousMetadata) {
  const out = { ...(metadata && typeof metadata === "object" ? metadata : {}) };
  if (editGate?.decision === EDIT_DECISIONS.UNCHANGED) {
    const carried = previousMetadata && typeof previousMetadata === "object" ? previousMetadata.moderationGate : undefined;
    if (carried === undefined) delete out.moderationGate;
    else out.moderationGate = carried;
    return out;
  }
  if (editGate?.moderationGate) out.moderationGate = editGate.moderationGate;
  else delete out.moderationGate;
  return out;
}
