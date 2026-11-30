import { assertPersistedRecipeCompatibility } from "../../shared/recipeCompatibilityGate.js";
// Channel Hub member profile — the authoritative save.
//
// ONE canonical writer. The flow is fixed and every step is a gate:
//
//   authenticate → bind actor → self subaccount (server-derived)
//     → re-derive CURRENT editability (a loaded descriptor is never trusted)
//     → strict content validation      (reject, never repair)
//     → picture descriptor policy      (Resource Core identity only)
//     → structured paint + analytic contrast   (shared authority)
//     → Resource Core descriptor validation
//     → transactional replay/CAS/audit/Resource binding RPC
//     → public-safe result + a refreshed projection
//
// The narrow database extension is one service-role-only function. Revision
// and bounded replay receipts remain recipe-owned keys inside the existing
// profile document; no table, column, index, or permission vocabulary is
// introduced, and legacy Channel Hub patch routes are explicitly retired.

import { logger } from "../../../shared/logger.js";
import { textVerdict } from "../../../middlewares/textScreeningGate.js";
import { screenText } from "../../../moderationArch/textSafety/textScreening.js";
import { publicTextLevel } from "../../../moderationArch/textSafety/publicTextLevels.js";
import { verseTextPolicy, TEXT_POLICIES } from "../../../moderationArch/textSafety/textPolicy.js";
import { resolveChannelHubRuntimeIdentity } from "../../verseService.js";
import { MEDIA_AVAILABILITY, PROFILE_DOCUMENT_KEYS, PROFILE_RELATIONSHIP } from "./profileContract.js";
import { computeProfileMutationFingerprint } from "./profileFingerprint.js";
import { channelHubProfileModel } from "./profileModel.js";
import { describeProfilePatchError, parseProfilePatch } from "./profilePatchSchema.js";
import { resolveEditableFields, resolveProfileRichness } from "./profilePolicy.js";
import { assertProjectionWithinBounds, buildMemberProfileProjection } from "./profileProjection.js";
import { profileResourceAuthority } from "./profileResourceAuthority.js";

function fail(code, error, extra = {}) {
  return { ok: false, code, error, ...extra };
}

function isObj(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * PS-SAFE-API-011: every member-visible text a normalized patch would store
 * (EDITABLE_FIELD_PATHS: the display name, the bio and the music note,
 * artists and genres; pictures and paint carry no text).
 */
export function profilePatchTexts(value) {
  const out = [];
  if (typeof value?.["identity.displayName"] === "string") out.push(value["identity.displayName"]);
  if (typeof value?.["content.bio"] === "string") out.push(value["content.bio"]);
  const music = value?.["content.music"];
  if (isObj(music)) {
    if (typeof music.note === "string") out.push(music.note);
    for (const list of [music.favoriteArtists, music.favoriteGenres]) {
      if (Array.isArray(list)) for (const item of list) if (typeof item === "string") out.push(item);
    }
  }
  return out;
}

function readDocument(subaccount) {
  const raw = subaccount?.profiledata;
  if (isObj(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return isObj(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

/**
 * Apply the validated patch to the stored document.
 *
 * The next document is built WHOLE rather than as a sparse merge patch, because
 * the underlying writer deep-merges and `deepMerge` treats `null` as "no
 * change" — so a sparse `{pfp: null}` removal would silently be a no-op. Every
 * removal here is therefore expressed as an explicit empty value.
 */
function applyPatch(document, patch) {
  const next = { ...document };
  const changed = [];
  let mediaChanged = false;

  for (const [field, value] of Object.entries(patch)) {
    switch (field) {
      case "identity.displayName":
        if (next.displayName !== value) changed.push("displayName");
        next.displayName = value;
        // The member rail and several legacy readers consume `name`; keeping
        // the mirror in sync is existing behaviour, preserved deliberately.
        next.name = value;
        break;

      case "content.bio":
        if ((next.bio || "") !== value) changed.push("bio");
        next.bio = value;
        break;

      case "content.music": {
        const before = JSON.stringify(next[PROFILE_DOCUMENT_KEYS.MUSIC] ?? null);
        const after = JSON.stringify(value ?? null);
        if (before !== after) changed.push("music");
        if (value === null) next[PROFILE_DOCUMENT_KEYS.MUSIC] = null;
        else next[PROFILE_DOCUMENT_KEYS.MUSIC] = value;
        break;
      }

      case "identity.avatar":
      case "identity.banner": {
        const key = field === "identity.avatar" ? "pfp" : "banner";
        const focalKey = field === "identity.avatar" ? "pfpFocalPoint" : "bannerFocalPoint";
        const nextValue = value.availability === MEDIA_AVAILABILITY.ABSENT ? null : {
          resourceId: value.resourceId,
          renditionKey: value.renditionKey,
          ...(value.focalPoint ? { focalPoint: value.focalPoint } : {}),
        };
        if (JSON.stringify(next[key] ?? null) !== JSON.stringify(nextValue)) { changed.push(key); mediaChanged = true; }
        next[key] = nextValue;
        // New descriptors own their focal point. Clear the historical sibling
        // key so two sources can never disagree after replacement/removal.
        next[focalKey] = null;
        break;
      }

      case "appearance.profileBackgroundPaint": {
        const before = JSON.stringify(next[PROFILE_DOCUMENT_KEYS.CANVAS] ?? null);
        const after = JSON.stringify(value ?? null);
        if (before !== after) changed.push("canvas");
        next[PROFILE_DOCUMENT_KEYS.CANVAS] = value;
        break;
      }

      default:
        break;
    }
  }

  return { next, changed, mediaChanged };
}

function auditEventType({ changed, mediaChanged }) {
  const nonMedia = changed.filter((f) => f !== "pfp" && f !== "banner");
  if (nonMedia.length) return "channel_hub_account.updated";
  if (mediaChanged) return "channel_hub_account.media_updated";
  return "channel_hub_account.updated";
}

/**
 * Save the acting member's OWN profile.
 *
 * The target is never taken from the request: it is derived from the
 * authenticated actor's active membership in this Verse. An owner or moderator
 * calling this endpoint therefore edits their own profile or nothing at all —
 * there is no shape of request that can address another member.
 */
export async function resolveChannelHubProfileActor({ verseId, actorUserId }, model = channelHubProfileModel) {
  const numericVerseId = Number(verseId);
  if (!Number.isSafeInteger(numericVerseId) || numericVerseId <= 0) return fail(400, "Invalid verse id");
  if (!actorUserId) return fail(401, "Unauthorized");

  const verse = await model.getVerse({ verseId: numericVerseId });
  if (!verse) return fail(404, "Verse not found");

  // Actor must hold an ACTIVE membership. Verse ownership alone is not a
  // profile: an owner with no membership row has nothing to edit here.
  const membership = await model.getActiveMembershipForUser({
    verseId: numericVerseId,
    userId: actorUserId,
  });
  if (!membership || !membership.subaccount_id) {
    return fail(403, "No active membership for this verse");
  }

  const subaccount = await model.getSubaccount({
    verseId: numericVerseId,
    subaccountId: membership.subaccount_id,
  });
  if (!subaccount) return fail(404, "Profile not found for this verse");

  // Belt and braces: the subaccount the membership points at must belong to
  // the actor. A mismatch is a data fault, not something to write through.
  if (Number(subaccount.user_id) !== Number(actorUserId)) {
    logger.error(
      { where: "saveChannelHubMemberProfile.identity", verseId: numericVerseId },
      "Membership subaccount does not belong to the actor",
    );
    return fail(403, "Not permitted");
  }

  return { ok: true, numericVerseId, verse, membership, subaccount };
}

export async function saveChannelHubMemberProfile(
  { verseId, actorUserId, patch, expectedRevision, idempotencyKey, traceId = null },
  { model = channelHubProfileModel, resourceAuthority = profileResourceAuthority, screen = screenText, textPolicy = verseTextPolicy } = {},
) {
  const actor = await resolveChannelHubProfileActor({ verseId, actorUserId }, model);
  if (!actor.ok) return actor;
  const { numericVerseId, verse, membership, subaccount } = actor;

  let identity;
  try {
    identity = await resolveChannelHubRuntimeIdentity(numericVerseId);
  } catch (err) {
    logger.warn({ err, verseId: numericVerseId, where: "saveChannelHubMemberProfile.identity" },
      "Channel Hub profile policy unavailable");
    return fail(503, "Profile policy unavailable");
  }
  if (!identity.known) return fail(503, "Profile policy unavailable");
  if (!identity.isChannelHub) return fail(409, "Channel Hub recipe identity unavailable");

  // Editability is RE-DERIVED here. Whatever the client was told when it opened
  // the profile is irrelevant: if authority changed in between, this is where
  // the save learns about it.
  const richness = resolveProfileRichness(identity.policy);
  const editableFields = resolveEditableFields({
    relationship: PROFILE_RELATIONSHIP.SELF,
    policy: identity.policy,
    richness,
    membershipState: String(membership.status || "").toLowerCase() === "active" ? "active" : "restricted",
  });
  if (editableFields.length === 0) {
    return fail(403, "Editing is not permitted", { errorCode: "AUTHORITY_LOST" });
  }

  await assertPersistedRecipeCompatibility(numericVerseId);
  const parsed = parseProfilePatch(patch, { editableFields });
  if (!parsed.ok) {
    const described = describeProfilePatchError(parsed.error);
    return fail(400, described.message, { validation: described });
  }

  const document = readDocument(subaccount);
  const control = isObj(document[PROFILE_DOCUMENT_KEYS.CONTROL]) ? document[PROFILE_DOCUMENT_KEYS.CONTROL] : {};
  const currentRevision = Number.isSafeInteger(Number(control.revision)) && Number(control.revision) >= 0
    ? Number(control.revision)
    : 0;

  const { next, changed, mediaChanged } = applyPatch(document, parsed.value);
  const fingerprint = computeProfileMutationFingerprint({ expectedRevision, patch: parsed.value });
  const retainedReceipt = Array.isArray(control.writeReceipts)
    ? control.writeReceipts.find((entry) => isObj(entry) && entry.key === idempotencyKey)
    : null;

  if (changed.length === 0 && !retainedReceipt) {
    if (expectedRevision !== currentRevision) {
      return fail(409, "This profile changed somewhere else.", {
        errorCode: "REVISION_CONFLICT",
        currentRevision,
      });
    }
    // Nothing actually differs. Not an error, and emphatically not a write.
    const projection = await projectAfterWrite({
      model, verse, verseId: numericVerseId, subaccount, membership,
      policy: identity.policy, actorUserId, resourceAuthority,
    });
    return { ok: true, replayed: false, noop: true, revision: currentRevision, changedFields: [], projection };
  }

  const mutationFields = changed.length > 0
    ? changed
    : (Array.isArray(retainedReceipt?.changedFields) && retainedReceipt.changedFields.length
      ? retainedReceipt.changedFields
      : ["profile"]);

  // A retained key is sent straight to the DB authority: replay/mismatch must
  // be decided before current Resource state or staleness, because a later
  // replacement may legitimately have archived the original image.
  if (!retainedReceipt) {
    // PS-SAFE-API-011: a NEW mutation's text is screened after membership,
    // field authority and normalization, before anything is written. A
    // retained key goes to the DB authority unscreened (replay or mismatch),
    // as on every reliable route.
    // Owner decision, 25 Nov 2026: a profile in an invite-only Verse is not screened (textPolicy.js).
    const verdict = (await textPolicy({ verseId: numericVerseId })) === TEXT_POLICIES.NONE ? null
      : textVerdict(profilePatchTexts(parsed.value), "verse_profile", { screen, userId: actorUserId,
        // #2840: density never applies to the display name.
        levels: (values) => publicTextLevel(values, { names: new Set([parsed.value?.["identity.displayName"]].filter((v) => typeof v === "string")) }) });
    if (verdict) {
      return fail(verdict.status, verdict.body.error, {
        errorCode: verdict.body.code,
        // A refuse-only surface (android #1326): hold-tier text is refused here, never held.
        textScreening: { surface: verdict.body.surface, ...(verdict.body.guidelinesPath ? { guidelinesPath: verdict.body.guidelinesPath } : {}),
          ...(verdict.refusal ? { refusal: verdict.refusal } : {}), // #2836 levels 2 and 3
          ...(verdict.decision === "hold" ? { reason: "hold_refuse_only_surface" } : {}) },
      });
    }

    let resourceResult;
    try {
      resourceResult = await resourceAuthority.validateMutation({
        verseId: numericVerseId,
        actorUserId,
        patch: parsed.value,
      });
    } catch (err) {
      logger.warn({ err, where: "saveChannelHubMemberProfile.resource", verseId: numericVerseId },
        "Profile Resource authority unavailable");
      return fail(503, "Profile media is temporarily unavailable.");
    }
    if (!resourceResult?.ok) {
      return fail(resourceResult?.httpStatus || 400, "That picture couldn't be used.", {
        validation: { reason: "invalid_resource", field: null, message: "That picture couldn't be used." },
      });
    }
  }

  let mutation;
  try {
    mutation = await model.mutateProfileDocument({
      verseId: numericVerseId,
      userId: actorUserId,
      subaccountId: subaccount.id,
      nextDocument: next,
      expectedRevision,
      idempotencyKey,
      fingerprint,
      changedFields: mutationFields,
      auditEventType: auditEventType({ changed: mutationFields, mediaChanged }),
    });
  } catch (err) {
    logger.error({ err, where: "saveChannelHubMemberProfile.write", verseId: numericVerseId },
      "Channel Hub profile write failed");
    return fail(500, "Couldn't save your profile.");
  }

  if (mutation?.outcome === "revision_conflict") {
    return fail(409, "This profile changed somewhere else.", {
      errorCode: "REVISION_CONFLICT",
      currentRevision: Number(mutation.current_revision),
    });
  }
  if (mutation?.outcome === "idempotency_mismatch") {
    return fail(409, "This save key was already used for different changes.", {
      errorCode: "IDEMPOTENCY_KEY_REUSED",
      currentRevision: Number(mutation.current_revision),
    });
  }
  if (mutation?.outcome === "resource_rejected") {
    return fail(400, "That picture couldn't be used.", {
      validation: { reason: "invalid_resource", field: null, message: "That picture couldn't be used." },
    });
  }
  if (mutation?.outcome === "not_found") return fail(404, "Profile not found for this verse");
  if (mutation?.outcome !== "accepted" || !isObj(mutation.profiledata)) {
    logger.error({ where: "saveChannelHubMemberProfile.rpc", outcome: mutation?.outcome, verseId: numericVerseId },
      "Channel Hub profile mutation returned an invalid result");
    return fail(500, "Couldn't save your profile.");
  }

  const updated = { ...subaccount, profiledata: mutation.profiledata };

  const projection = await projectAfterWrite({
    model, verse, verseId: numericVerseId, subaccount: updated, membership,
    policy: identity.policy, actorUserId, resourceAuthority,
  });

  return {
    ok: true,
    replayed: mutation.replayed === true,
    revision: Number(mutation.revision),
    changedFields: Array.isArray(mutation.changed_fields) ? mutation.changed_fields : changed,
    projection,
  };
}

/** The accepted save answers with the refreshed projection, so the client needs
 *  no second read to show the saved truth. */
async function projectAfterWrite({ model, verse, verseId, subaccount, membership, policy, actorUserId, resourceAuthority }) {
  let presenceState = null;
  try {
    presenceState = await model.getPresenceState({ subaccountId: subaccount.id });
  } catch {
    presenceState = null;
  }
  let resolvedMedia = {};
  try {
    resolvedMedia = await resourceAuthority.resolveProjection({
      verseId,
      viewerUserId: actorUserId,
      document: subaccount.profiledata,
    });
  } catch {
    resolvedMedia = {};
  }
  const projection = buildMemberProfileProjection({
    verse,
    verseId,
    subaccount,
    targetMembership: membership,
    policy,
    viewerUserId: actorUserId,
    viewerAccess: { ok: true, isOwner: Number(verse.owner_user_id) === Number(actorUserId), role: membership.role },
    presenceState,
    resolvedMedia,
  });
  const bounds = assertProjectionWithinBounds(projection);
  return bounds.ok ? projection : null;
}

export const __testables = { applyPatch, readDocument, auditEventType };
