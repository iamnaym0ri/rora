import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import * as joinRequestModel from "../models/verseJoinRequestModel.js";
import * as identityModel from "../models/identityModel.js";
import * as blockModel from "../models/blockModel.js";
import { emitVerseJoinRequested } from "./inboxService.js";
import { refuseIfContained } from "../../verseSupportArch/verseContainmentGate.js";
import { ACCESS_CLASS, blockStatesFor } from "../../verseSupportArch/verseAccessRegistry.js";
import { outreachDraftGuard } from "../../verseArch/outreach/outreachDraftGuardInstance.js";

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
 */

function positiveInt(value) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

async function loadRequestableVerse(verseId) {
  const { data, error } = await supabase
    .from("verses")
    .select("verse_id, owner_user_id, slug, visibility, status, is_predefined, compiled_payload")
    .eq("verse_id", verseId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

function verseDisplayName(verse) {
  return String(verse?.compiled_payload?.name || verse?.slug || "this Verse").trim();
}

/**
 * POST /rora/main/verses/:verseId/join-request
 * Body: { message?: string }
 */
export async function createJoinRequest(req, res) {
  try {
    const requesterId = positiveInt(req.user?.id ?? req.session?.user?.id);
    const verseId = positiveInt(req.params.verseId);
    if (!requesterId || !verseId) return res.status(404).json({ error: "Verse not found" });

    // CLOSURE PHASE — platform containment, class `join`.
    //
    // Requesting to join is an ADMISSION path: approval mints an invitation, so
    // a request that succeeds under containment queues up a membership the
    // containment exists to prevent. It blocks at both states alongside
    // `joinVerse`, and it is checked BEFORE the Verse is loaded so a contained
    // Verse does not disclose its own existence through the 404-vs-400 split
    // below.
    if (await refuseIfContained(res, verseId, { blockAt: blockStatesFor(ACCESS_CLASS.JOIN) })) {
      return undefined;
    }

    const verse = await loadRequestableVerse(verseId);
    if (!verse || verse.status !== "active" || verse.is_predefined === true) {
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
        return res.status(403).json({ error: "You cannot request to join this Verse." });
      }
    } catch (blockErr) {
      logger.warn(
        { err: blockErr, context: "verseJoinRequest.block", verseId, requesterId },
        "Block check unavailable; denying join request"
      );
      return res.status(403).json({ error: "Unable to verify permissions right now." });
    }

    const { data: membership, error: membershipError } = await supabase
      .from("verse_memberships")
      .select("id")
      .eq("verse_id", verseId)
      .eq("user_id", requesterId)
      .eq("status", "active")
      .maybeSingle();
    if (membershipError) throw membershipError;
    if (membership) {
      return res.status(409).json({ error: "You are already a member of this Verse.", code: "ALREADY_MEMBER" });
    }

    const existing = await joinRequestModel.findPendingRequest(verseId, requesterId);
    if (existing) {
      return res.status(200).json({ request: shapeRequest(existing), alreadyPending: true });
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
        if (pending) return res.status(200).json({ request: shapeRequest(pending), alreadyPending: true });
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

    return res.status(201).json({ request: shapeRequest(created) });
  } catch (err) {
    logger.error({ err, context: "verseJoinRequest.create" }, "Failed to create Verse join request");
    return res.status(500).json({ error: "Failed to send join request" });
  }
}

/**
 * GET /rora/main/verses/:verseId/join-request
 * The requester's own standing with this Verse, for the preview CTA.
 */
export async function getMyJoinRequest(req, res) {
  try {
    const requesterId = positiveInt(req.user?.id ?? req.session?.user?.id);
    const verseId = positiveInt(req.params.verseId);
    if (!requesterId || !verseId) return res.status(404).json({ error: "Verse not found" });

    const pending = await joinRequestModel.findPendingRequest(verseId, requesterId);
    return res.json({ request: pending ? shapeRequest(pending) : null });
  } catch (err) {
    logger.error({ err, context: "verseJoinRequest.mine" }, "Failed to read Verse join request");
    return res.status(500).json({ error: "Failed to read join request" });
  }
}

/** DELETE /rora/main/verses/:verseId/join-request — withdraw a pending ask. */
export async function cancelJoinRequest(req, res) {
  try {
    const requesterId = positiveInt(req.user?.id ?? req.session?.user?.id);
    const verseId = positiveInt(req.params.verseId);
    if (!requesterId || !verseId) return res.status(404).json({ error: "Verse not found" });

    const pending = await joinRequestModel.findPendingRequest(verseId, requesterId);
    if (!pending) return res.status(404).json({ error: "No pending request found" });

    const cancelled = await joinRequestModel.cancelRequest(pending.id, requesterId);
    if (!cancelled) return res.status(409).json({ error: "This request was already decided." });

    // Withdraw the owner's actionable card too. Leaving it would let an owner
    // approve a request the requester has already taken back — the same class
    // of stale-card bug a cancelled friend request still has.
    await dismissJoinRequestEvent(pending.id);

    return res.json({ cancelled: true });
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

function shapeRequest(row) {
  return {
    id: Number(row.id),
    verseId: Number(row.verse_id),
    requesterUserId: Number(row.requester_user_id),
    status: row.status,
    message: row.message || null,
    createdAt: row.created_at,
    decidedAt: row.decided_at || null,
  };
}
