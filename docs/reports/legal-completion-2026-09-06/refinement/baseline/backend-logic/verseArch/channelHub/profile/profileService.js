// Channel Hub member profile — the read service.
//
// One projection request per explicit open. No cache, no polling, no
// heartbeat, no background refresh. The service performs the authority checks,
// fetches the bounded rows, and hands them to the pure projection builder.
//
// Authority is derived here from membership and Verse ownership. NOTHING the
// client sends contributes to it: a spoofed role, relationship, editableFields
// list or action id in the request is simply not read.

import { resolveChannelHubRuntimeIdentity } from "../../verseService.js";
import { logger } from "../../../shared/logger.js";
import { channelHubProfileModel } from "./profileModel.js";
import {
  assertProjectionWithinBounds,
  buildMemberProfileProjection,
} from "./profileProjection.js";
import { profileResourceAuthority } from "./profileResourceAuthority.js";

function fail(code, error, errorCode = null) {
  return { ok: false, code, error, ...(errorCode ? { errorCode } : {}) };
}

/**
 * Resolve the acting viewer's access to the Verse. Mirrors verseService's
 * `_userCanReadVerse` contract (owner OR active member) without importing a
 * private helper.
 */
async function resolveViewerAccess({ model, verse, viewerUserId }) {
  if (Number(verse.owner_user_id) === Number(viewerUserId)) {
    return { ok: true, isOwner: true, role: "owner", membership: null };
  }
  const membership = await model.getActiveMembershipForUser({
    verseId: verse.verse_id,
    userId: viewerUserId,
  });
  if (!membership) return { ok: false, code: 403, error: "Not a member of this verse" };
  return { ok: true, isOwner: false, role: membership.role || "member", membership };
}

/**
 * GET the viewer-safe projection for one (verseId, subaccountId) target.
 *
 * @returns {{ok:true, projection:object} | {ok:false, code:number, error:string}}
 */
export async function getChannelHubMemberProfile(
  { verseId, viewerUserId, subaccountId },
  { model = channelHubProfileModel, resourceAuthority = profileResourceAuthority } = {},
) {
  const numericVerseId = Number(verseId);
  const numericSubaccountId = Number(subaccountId);
  if (!Number.isSafeInteger(numericVerseId) || numericVerseId <= 0) {
    return fail(400, "Invalid verse id");
  }
  if (!Number.isSafeInteger(numericSubaccountId) || numericSubaccountId <= 0) {
    return fail(400, "Invalid subaccount id");
  }
  if (!viewerUserId) return fail(401, "Unauthorized");

  const verse = await model.getVerse({ verseId: numericVerseId });
  if (!verse) return fail(404, "Verse not found");

  const access = await resolveViewerAccess({ model, verse, viewerUserId });
  if (!access.ok) return fail(access.code, access.error);

  // The recipe identity is the policy authority. A Verse that is not a Channel
  // Hub has no Channel Hub profile surface.
  let identity;
  try {
    identity = await resolveChannelHubRuntimeIdentity(numericVerseId);
  } catch (err) {
    logger.warn({ err, verseId: numericVerseId, where: "getChannelHubMemberProfile.identity" },
      "Channel Hub profile policy unavailable");
    return fail(503, "Profile policy unavailable", "CHANNEL_HUB_POLICY_UNAVAILABLE");
  }
  if (!identity.known) {
    return fail(503, "Profile policy unavailable", "CHANNEL_HUB_POLICY_UNAVAILABLE");
  }
  if (!identity.isChannelHub) {
    return fail(409, "Channel Hub recipe identity unavailable", "CHANNEL_HUB_RECIPE_REQUIRED");
  }

  // Verse-scoped by the query itself: a subaccount belonging to another Verse
  // is not found here, so cross-Verse targeting fails at the database, not at
  // a comparison the caller could influence.
  const subaccount = await model.getSubaccount({
    verseId: numericVerseId,
    subaccountId: numericSubaccountId,
  });
  if (!subaccount) return fail(404, "Profile not found for this verse");

  const [targetMembership, profileModerationState] = await Promise.all([
    model.getMembershipBySubaccount({
      verseId: numericVerseId,
      subaccountId: numericSubaccountId,
    }),
    model.getProfileModerationState({ subaccountId: numericSubaccountId }),
  ]);

  // Presence is only read for a target that is actually still a member, and
  // only ever collapses to "active" or nothing.
  let presenceState = null;
  if (targetMembership && String(targetMembership.status || "").toLowerCase() === "active") {
    try {
      presenceState = await model.getPresenceState({ subaccountId: numericSubaccountId });
    } catch (err) {
      // Presence is decoration. Losing it renders no affordance; it never
      // fails the profile.
      logger.warn({ err, where: "getChannelHubMemberProfile.presence" }, "Presence lookup failed");
      presenceState = null;
    }
  }

  let resolvedMedia = {};
  try {
    resolvedMedia = await resourceAuthority.resolveProjection({
      verseId: numericVerseId,
      viewerUserId,
      document: subaccount.profiledata,
    });
  } catch (err) {
    logger.warn({ err, where: "getChannelHubMemberProfile.media" }, "Profile media resolution failed closed");
    resolvedMedia = {};
  }

  const projection = buildMemberProfileProjection({
    verse,
    verseId: numericVerseId,
    subaccount,
    targetMembership,
    policy: identity.policy,
    viewerUserId,
    viewerAccess: access,
    presenceState,
    resolvedMedia,
    profileModerationState,
    // Production has no canonical durable member-mute state. Unknown is
    // deliberately fail-safe: the projection omits mute/unmute descriptors.
    targetMuteState: "unknown",
  });

  const bounds = assertProjectionWithinBounds(projection);
  if (!bounds.ok) {
    logger.error({ where: "getChannelHubMemberProfile.bounds", reason: bounds.reason, verseId: numericVerseId },
      "Profile projection failed its own bounds check");
    return fail(500, "Failed to load profile");
  }

  return { ok: true, projection };
}
