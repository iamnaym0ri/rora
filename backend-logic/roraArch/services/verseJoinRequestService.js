import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import * as joinRequestModel from "../models/verseJoinRequestModel.js";
import * as identityModel from "../models/identityModel.js";
import * as blockModel from "../models/blockModel.js";
import { emitVerseJoinRequested } from "./inboxService.js";
import { refuseIfContained } from "../../verseSupportArch/verseContainmentGate.js";
import { ACCESS_CLASS, blockStatesFor } from "../../verseSupportArch/verseAccessRegistry.js";
import { outreachDraftGuard } from "../../verseArch/outreach/outreachDraftGuardInstance.js";
import { hasExistingFirstGenerationAccess, isFirstGenerationVerse } from "../../verseArch/shared/firstGenerationAdmission.js";
import { getVerseMetadata } from "../contracts/verseMetadataRegistry.js";

/**
 * Request-to-join for invite-only self-Verses.
 *
 * Before this, an invite-only Verse was a dead end for anyone without a token:
 * the preview CTA rendered `invite_required` with nothing behind it, and the
 * entry gate answered 403 VERSE_INVITE_ONLY. A request gives the ask a home
 * and lands in the owner's Requests bucket as an actionable inbox row; the
 * decision itself is handled by inboxService.handleInboxAction.
 *
 * Public and unlisted Verses are deliberately NOT requestable — they can be
 * joined directly, so a request there would be a worse path to the same place.
 *
 * MAIN-B5 round 3 (C5-3.04, owner answers B1-B5):
 *   - Accept makes the requester a member at once (inboxService), no invitation.
 *   - Decline is SILENT: the requester is never told. For a cool-down of about a
 *     day their request keeps reading as sent, and asking again in that window
 *     changes nothing and reaches nobody. After it, they can ask again.
 *   - Cancel withdraws the ask and takes the owner's card out of their inbox.
 *   - First-generation Verses are locked (no request), Rora's unfinished Verses
 *     are in development, and the preview reads the one `joinState` below.
 */

export const JOIN_REQUEST_DECLINE_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export const JOIN_STATE = Object.freeze({
  MEMBER: "member",
  JOINABLE: "joinable",
  REQUESTABLE: "requestable",
  REQUESTED: "requested",
  LOCKED: "locked",
  IN_DEVELOPMENT: "in_development",
});

function positiveInt(value) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

async function loadRequestableVerse(verseId) {
  const { data, error } = await supabase
    .from("verses")
    .select("verse_id, owner_user_id, slug, template_key, visibility, status, is_predefined, compiled_payload")
    .eq("verse_id", verseId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** A decline still inside its cool-down, or null. `now` is injectable for tests. */
export function declineInCooldown(declined, now = Date.now()) {
  const decidedAt = Date.parse(declined?.decided_at || "");
  return Number.isFinite(decidedAt) && now - decidedAt < JOIN_REQUEST_DECLINE_COOLDOWN_MS ? declined : null;
}

/**
 * What the requester sees of their own ask: a pending row as it is, or a
 * silent decline inside its cool-down AS a pending row (unless they withdrew
 * it). Never the word "declined", and never the decider.
 */
async function requesterView(verseId, requesterId) {
  const pending = await joinRequestModel.findPendingRequest(verseId, requesterId);
  if (pending) return { request: pending, masked: false };
  // The owner's Accept is in progress (iMac review #496 R1): still "requested"
  // until the membership exists, then the member check above answers first.
  const accepting = await joinRequestModel.findAcceptanceInProgress(verseId, requesterId);
  if (accepting) return { request: accepting, masked: true };
  const declined = declineInCooldown(await joinRequestModel.findLatestDeclined(verseId, requesterId));
  if (declined) return { request: declined, masked: true, withdrawn: Boolean(declined.metadata?.requester_withdrew_at) };
  return { request: null, masked: false };
}

/**
 * Rora's own Verses that are not finished yet (Tech, Anime, Car) are "in
 * development" for everyone, members included. Aesthetic (`beta`) is complete.
 */
async function verseInDevelopment(verse) {
  if (verse?.is_predefined !== true) return false;
  const key = String(verse.template_key || verse.slug || "").trim().toLowerCase();
  const meta = await getVerseMetadata(key === "aesthetic" ? "aesthetics" : key);
  return !meta || !["active", "beta"].includes(String(meta.status || "").toLowerCase());
}

async function membershipStatus(verseId, userId) {
  const { data, error } = await supabase
    .from("verse_memberships")
    .select("status")
    .eq("verse_id", verseId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return String(data?.status || "").toLowerCase() || null;
}

/**
 * The preview button's state for this viewer (owner answers B1-B5, E1):
 *   member          → Enter (greyed when `inDevelopment`)
 *   joinable        → Join (public)
 *   requestable     → Request to join (invite-only)
 *   requested       → Request sent
 *   locked          → greyed Join, "This verse is locked" (first generation, or banned)
 *   in_development  → greyed Join, "This verse is in development. Coming soon."
 */
export async function joinStateFor(verse, viewerId) {
  const inDevelopment = await verseInDevelopment(verse);
  const firstGeneration = await isFirstGenerationVerse(verse);
  const isOwner = Number(verse.owner_user_id) === Number(viewerId);
  const member = isOwner || await hasExistingFirstGenerationAccess(verse, viewerId);
  const base = { inDevelopment, firstGeneration };
  if (member) return { ...base, joinState: JOIN_STATE.MEMBER, request: null };
  if (inDevelopment) return { ...base, joinState: JOIN_STATE.IN_DEVELOPMENT, request: null };
  if (firstGeneration || await membershipStatus(verse.verse_id, viewerId) === "banned") {
    return { ...base, joinState: JOIN_STATE.LOCKED, request: null };
  }
  if (verse.visibility !== "invite_only") return { ...base, joinState: JOIN_STATE.JOINABLE, request: null };
  const view = await requesterView(verse.verse_id, viewerId);
  if (view.request && !view.withdrawn) {
    return { ...base, joinState: JOIN_STATE.REQUESTED, request: shapeRequest(view.request, { masked: view.masked }) };
  }
  return { ...base, joinState: JOIN_STATE.REQUESTABLE, request: null };
}

/**
 * The Verse as the requester may know it, or null when it must answer 404:
 * gone, inactive, contained (preview class), an outreach draft, or a block
 * between the viewer and its owner (a blocked user cannot see the card).
 */
async function visibleVerseFor(res, verseId, viewerId, { blockAt }) {
  if (await refuseIfContained(res, verseId, { blockAt })) return { refused: true };
  const verse = await loadRequestableVerse(verseId);
  if (!verse || verse.status !== "active") return { verse: null };
  if (await outreachDraftGuard.hidesVerse({ verseId, slug: verse.slug, ownerId: verse.owner_user_id })) return { verse: null };
  const ownerUserId = Number(verse.owner_user_id);
  if (ownerUserId > 0 && ownerUserId !== viewerId && await blockModel.isBlocked(ownerUserId, viewerId)) {
    return { verse, blocked: true };
  }
  return { verse };
}

function verseDisplayName(verse) {
  return String(verse?.compiled_payload?.name || verse?.slug || "this Verse").trim();
}

/**
 * POST /rora/main/verses/:verseId/join-request
 * Body: { message?: string }
 *
 * One ask per person and Verse (the pending-unique index), idempotent: an open
 * ask, or a silent decline still in its cool-down, answers 200 with the same
 * request and creates nothing, so a retry or a second tap never reaches the
 * owner twice (U4).
 */
export async function createJoinRequest(req, res) {
  try {
    const requesterId = positiveInt(req.user?.id ?? req.session?.user?.id);
    const verseId = positiveInt(req.params.verseId);
    if (!requesterId || !verseId) return res.status(404).json({ error: "Verse not found" });

    // CLOSURE PHASE — platform containment, class `join`.
    //
    // Requesting to join is an ADMISSION path: an accepted request makes a
    // member at once, so a request that succeeds under containment queues up a
    // membership the containment exists to prevent. It blocks at both states
    // alongside `joinVerse`, and it is checked BEFORE the Verse is loaded so a
    // contained Verse does not disclose its own existence through the
    // 404-vs-400 split below.
    if (await refuseIfContained(res, verseId, { blockAt: blockStatesFor(ACCESS_CLASS.JOIN) })) {
      return undefined;
    }

    const verse = await loadRequestableVerse(verseId);
    if (!verse || verse.status !== "active") {
      return res.status(404).json({ error: "Verse not found" });
    }
    // Track A / A2a (R3) — LOAD-BEARING: an outreach draft is invite_only,
    // which is exactly what makes a Verse requestable here. A draft is not a
    // community anyone can ask to join, and it must not reach the operator's
    // inbox, so it answers as if it did not exist.
    if (await outreachDraftGuard.hidesVerse({ verseId, slug: verse.slug, ownerId: verse.owner_user_id })) {
      return res.status(404).json({ error: "Verse not found" });
    }

    const ownerUserId = Number(verse.owner_user_id);
    if (ownerUserId === requesterId) {
      return res.status(400).json({ error: "You already own this Verse." });
    }
    // Rora's own Verses: Tech, Anime and Car are in development; Aesthetic is
    // public and joined directly (owner answer E1, B5-3.04.2).
    if (verse.is_predefined === true) {
      if (await verseInDevelopment(verse)) {
        return res.status(403).json({ error: "This verse is in development. Coming soon.", code: "VERSE_IN_DEVELOPMENT" });
      }
      return res.status(400).json({ error: "This Verse can be joined directly.", code: "VERSE_NOT_REQUESTABLE" });
    }
    // First generation (B4): admission is by invitation only. Accepting a
    // request would otherwise be a way around it (owner answer B4).
    if (await isFirstGenerationVerse(verse)) {
      return res.status(403).json({ error: "This verse is locked", code: "VERSE_LOCKED" });
    }
    if (verse.visibility !== "invite_only") {
      return res.status(400).json({
        error: "This Verse can be joined directly.",
        code: "VERSE_NOT_REQUESTABLE",
      });
    }

    // A blocked user must not be able to reach the owner's inbox at all —
    // the request row itself is the message, so the gate belongs here rather
    // than only on the notification.
    try {
      if (await blockModel.isBlocked(ownerUserId, requesterId)) {
        return res.status(403).json({ error: "You cannot request to join this Verse.", code: "join_request_refused" });
      }
    } catch (blockErr) {
      logger.warn(
        { err: blockErr, context: "verseJoinRequest.block", verseId, requesterId },
        "Block check unavailable; denying join request"
      );
      return res.status(403).json({ error: "Unable to verify permissions right now." });
    }

    const standing = await membershipStatus(verseId, requesterId);
    if (standing === "active") {
      return res.status(409).json({ error: "You are already a member of this Verse.", code: "ALREADY_MEMBER" });
    }
    // A member the owner banned does not get back in by asking.
    if (standing === "banned") {
      return res.status(403).json({ error: "This verse is locked", code: "VERSE_LOCKED" });
    }

    const view = await requesterView(verseId, requesterId);
    if (view.request) {
      // Asking again inside the cool-down is silent too: the same "sent" state,
      // no new row, nothing in the owner's inbox.
      if (view.masked && view.withdrawn) await joinRequestModel.setDeclinedWithdrawn(view.request, false);
      return res.status(200).json({
        request: shapeRequest(view.request, { masked: view.masked }),
        alreadyPending: true,
        joinState: JOIN_STATE.REQUESTED,
      });
    }

    const message = String(req.body?.message || "").trim().slice(0, 300) || null;
    let created;
    try {
      created = await joinRequestModel.createJoinRequest({
        verseId,
        requesterUserId: requesterId,
        message,
        metadata: { source: "verse_preview" },
      });
    } catch (insertErr) {
      // 23505 = the pending-unique index. Two taps on the button race here;
      // the loser reports the winner's row rather than an error.
      if (String(insertErr?.code) === "23505") {
        const pending = await joinRequestModel.findPendingRequest(verseId, requesterId);
        if (pending) {
          return res.status(200).json({ request: shapeRequest(pending), alreadyPending: true, joinState: JOIN_STATE.REQUESTED });
        }
      }
      throw insertErr;
    }

    const requester = req.user || req.session?.user || {};
    emitVerseJoinRequested({
      requesterId,
      requesterUsername: requester.username,
      requesterPfp: requester.pfp,
      requesterDisplayName: requester.name || requester.username,
      ownerUserId,
      verseId,
      verseSlug: verse.slug,
      verseName: verseDisplayName(verse),
      requestId: created.id,
      requestMessage: message,
    }).catch((err) => logger.error(
      { err, context: "verseJoinRequest.inbox", verseId, requestId: created.id },
      "emitVerseJoinRequested failed"
    ));

    logger.info(
      { context: "verseJoinRequest.create", verseId, requesterId, requestId: created.id },
      "Verse join request created"
    );

    return res.status(201).json({ request: shapeRequest(created), joinState: JOIN_STATE.REQUESTED });
  } catch (err) {
    logger.error({ err, context: "verseJoinRequest.create" }, "Failed to create Verse join request");
    return res.status(500).json({ error: "Failed to send join request" });
  }
}

/**
 * GET /rora/main/verses/:verseId/join-request
 * The requester's own standing with this Verse, for the preview button: the
 * request (pending, or a silent decline shown as pending) and `joinState`.
 * Status-first recovery for every request, cancel and accept reads this.
 */
export async function getMyJoinRequest(req, res) {
  try {
    const requesterId = positiveInt(req.user?.id ?? req.session?.user?.id);
    const verseId = positiveInt(req.params.verseId);
    if (!requesterId || !verseId) return res.status(404).json({ error: "Verse not found" });

    res.set?.("Cache-Control", "private, no-store");
    const found = await visibleVerseFor(res, verseId, requesterId, { blockAt: blockStatesFor(ACCESS_CLASS.PREVIEW) });
    if (found.refused) return undefined;
    if (!found.verse || found.blocked) return res.status(404).json({ error: "Verse not found" });

    const state = await joinStateFor(found.verse, requesterId);
    return res.json({
      request: state.request,
      joinState: state.joinState,
      inDevelopment: state.inDevelopment,
      firstGeneration: state.firstGeneration,
    });
  } catch (err) {
    logger.error({ err, context: "verseJoinRequest.mine" }, "Failed to read Verse join request");
    return res.status(500).json({ error: "Failed to read join request" });
  }
}

/**
 * DELETE /rora/main/verses/:verseId/join-request — withdraw the ask.
 *
 * Idempotent: withdrawing twice, or when nothing is open, answers 200. A
 * silent decline inside its cool-down is withdrawn too (as far as the
 * requester can tell), without touching the decline. If the owner accepted
 * first, the answer is 409 `join_request_decided` with `joinState: "member"`.
 */
export async function cancelJoinRequest(req, res) {
  try {
    const requesterId = positiveInt(req.user?.id ?? req.session?.user?.id);
    const verseId = positiveInt(req.params.verseId);
    if (!requesterId || !verseId) return res.status(404).json({ error: "Verse not found" });

    const accepted = () => res.status(409).json({
      error: "Your request was already accepted.", code: "join_request_decided", joinState: JOIN_STATE.MEMBER,
    });
    // The owner is accepting right now: the acceptance holds the request, so a
    // cancel cannot win half-way. Read the status again in a moment.
    const accepting = () => res.status(409).json({
      error: "Your request is being accepted.", code: "join_request_accept_in_progress", joinState: JOIN_STATE.REQUESTED,
    });

    const pending = await joinRequestModel.findPendingRequest(verseId, requesterId);
    if (pending) {
      const cancelled = await joinRequestModel.cancelRequest(pending.id, requesterId);
      if (cancelled) {
        // Withdraw the owner's actionable card too. Leaving it would let an
        // owner accept a request the requester has already taken back.
        await dismissJoinRequestEvent(pending.id);
        return res.json({ cancelled: true });
      }
      // Decided between the read and the write.
      const current = await joinRequestModel.getRequestById(pending.id);
      if (joinRequestModel.acceptanceInProgress(current)) return accepting();
      if (current?.status === "approved") return accepted();
      if (current?.status === "declined") {
        await joinRequestModel.setDeclinedWithdrawn(current, true);
        return res.json({ cancelled: true });
      }
      return res.json({ cancelled: true, alreadyCancelled: true });
    }

    if (await joinRequestModel.findAcceptanceInProgress(verseId, requesterId)) return accepting();

    const declined = declineInCooldown(await joinRequestModel.findLatestDeclined(verseId, requesterId));
    if (declined) {
      if (!declined.metadata?.requester_withdrew_at) await joinRequestModel.setDeclinedWithdrawn(declined, true);
      return res.json({ cancelled: true });
    }

    if (await membershipStatus(verseId, requesterId) === "active") return accepted();
    return res.json({ cancelled: true, alreadyCancelled: true });
  } catch (err) {
    logger.error({ err, context: "verseJoinRequest.cancel" }, "Failed to cancel Verse join request");
    return res.status(500).json({ error: "Failed to cancel join request" });
  }
}

/** GET /rora/main/verses/:verseId/join-requests — owner view of the queue. */
export async function listJoinRequests(req, res) {
  try {
    const viewerId = positiveInt(req.user?.id ?? req.session?.user?.id);
    const verseId = positiveInt(req.params.verseId);
    if (!viewerId || !verseId) return res.status(404).json({ error: "Verse not found" });

    const verse = await loadRequestableVerse(verseId);
    if (!verse || Number(verse.owner_user_id) !== viewerId) {
      return res.status(404).json({ error: "Verse not found" });
    }

    const rows = await joinRequestModel.listPendingForVerse(verseId);
    const requesterIds = [...new Set(rows.map((row) => Number(row.requester_user_id)))];
    const requesters = requesterIds.length > 0
      ? await identityModel.findUsersByIds(requesterIds)
      : [];
    const byId = new Map((requesters || []).map((row) => [Number(row.id), row]));

    return res.json({
      requests: rows.map((row) => {
        const requester = byId.get(Number(row.requester_user_id)) || {};
        return {
          ...shapeRequest(row),
          requester: {
            userId: Number(row.requester_user_id),
            username: requester.username || null,
            displayName: requester.name || requester.username || null,
            profilePicture: requester.pfp || null,
          },
        };
      }),
    });
  } catch (err) {
    logger.error({ err, context: "verseJoinRequest.list" }, "Failed to list Verse join requests");
    return res.status(500).json({ error: "Failed to list join requests" });
  }
}

/**
 * Dismiss the owner's actionable inbox card for a request that is no longer
 * answerable. Keyed by the same idempotency key the emitter wrote.
 */
async function dismissJoinRequestEvent(requestId) {
  try {
    const { data, error } = await supabase
      .from("inbox_events")
      .update({ status: "dismissed" })
      .eq("idempotency_key", `verse_join_req_${requestId}`)
      .eq("status", "actionable")
      .select("id");
    if (error) throw error;
    return (data || []).length;
  } catch (err) {
    logger.warn({ err, context: "verseJoinRequest.dismissEvent", requestId }, "Failed to dismiss join request event");
    return 0;
  }
}

/**
 * The request as its requester may see it. `masked` is a silent decline inside
 * its cool-down: it reads as pending, with no decision time (owner answer B2).
 */
function shapeRequest(row, { masked = false } = {}) {
  return {
    id: Number(row.id),
    verseId: Number(row.verse_id),
    requesterUserId: Number(row.requester_user_id),
    status: masked ? "pending" : row.status,
    message: row.message || null,
    createdAt: row.created_at,
    decidedAt: masked ? null : row.decided_at || null,
  };
}
