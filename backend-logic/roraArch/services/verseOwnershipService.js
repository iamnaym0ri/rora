/**
 * Verse ownership transfer.
 *
 * Rora had no way to hand a Verse to someone else. That was survivable until
 * account deletion existed — now it is the ONLY way out for an owner who wants
 * to leave a Verse that other people are still using, so it is a precondition
 * of deletion rather than a convenience.
 *
 * The transfer is deliberately consent-gated. The recipient gets one inbox
 * offer and ownership remains unchanged until they accept it.
 */
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import * as transferModel from "../models/verseOwnershipTransferModel.js";
import { emitInboxChanged } from "../../realtimeArch/realtimeEmit.js";

function requireUserId(req, res) {
  const userId = Number(req.session?.user?.id ?? req.user?.id);
  if (!Number.isFinite(userId) || userId <= 0) {
    res.status(401).json({ message: "Unauthorized" });
    return null;
  }
  return userId;
}

// The `verses` table has NO `name` column — the display name lives in
// `compiled_payload.name`. Selecting `name` raises 42703, and this codebase has
// already been bitten once by that error being swallowed as "recoverable".
function verseDisplayName(row) {
  return row?.compiled_payload?.name || row?.slug || `Verse ${row?.verse_id}`;
}

async function loadOwnedVerse(userId, verseId) {
  const { data, error } = await supabase
    .from("verses")
    .select("verse_id, slug, compiled_payload, status, owner_user_id")
    .eq("verse_id", verseId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return { verse: null, reason: "not_found" };
  if (Number(data.owner_user_id) !== Number(userId)) return { verse: null, reason: "not_owner" };
  return { verse: data, reason: null };
}

/**
 * Who could take this Verse on.
 */
export async function listTransferCandidates(req, res) {
  const userId = requireUserId(req, res);
  if (!userId) return undefined;

  const verseId = Number(req.params?.verseId);
  if (!Number.isInteger(verseId) || verseId <= 0) {
    return res.status(400).json({ message: "A verse id is required." });
  }

  try {
    const { verse, reason } = await loadOwnedVerse(userId, verseId);
    if (!verse) {
      return res.status(reason === "not_owner" ? 403 : 404).json({
        message: reason === "not_owner" ? "You do not own that Verse." : "Verse not found.",
        code: reason,
      });
    }

    const { data: friendRows, error: friendError } = await supabase
      .from("friends")
      .select("friend_id")
      .eq("user_id", userId);
    if (friendError) throw friendError;

    const friendIds = [...new Set((friendRows || [])
      .map((row) => Number(row.friend_id))
      .filter((friendId) => Number.isInteger(friendId) && friendId > 0 && friendId !== userId))];
    if (friendIds.length === 0) {
      return res.status(200).json({ verseId, candidates: [], message: "You do not have any friends available for this handover." });
    }

    const { data: users, error: userError } = await supabase
      .from("rora")
      .select("id, username, name")
      .in("id", friendIds);
    if (userError) throw userError;

    const candidates = (users || [])
      .map((user) => ({
        userId: Number(user.id),
        username: user.username || null,
        displayName: user.name || user.username || null,
        relationship: "friend",
      }))
      .sort((a, b) => String(a.displayName || a.username || "").localeCompare(String(b.displayName || b.username || "")));

    return res.status(200).json({
      verseId,
      verseName: verseDisplayName(verse),
      candidates,
    });
  } catch (error) {
    logger.error({ err: error, userId, verseId, context: "listTransferCandidates" }, "Failed to list heirs");
    return res.status(500).json({ message: "Could not load who can take this Verse." });
  }
}

function transferErrorResponse(error, res) {
  const message = String(error?.message || "");
  const code = String(error?.code || "").toUpperCase();
  if (code === "42883" || code === "PGRST202") {
    return res.status(503).json({
      message: "Ownership handover is being prepared. Apply the ownership-transfer migration and try again.",
      code: "ownership_transfer_schema_pending",
    });
  }
  if (code === "22023") return res.status(400).json({ message });
  if (code === "42501") return res.status(403).json({ message });
  if (code === "P0002") return res.status(404).json({ message });
  if (code === "P0001") return res.status(409).json({ message });
  return null;
}

async function createOwnershipTransferOffer(req, res, requestedVerseIds) {
  const userId = requireUserId(req, res);
  if (!userId) return undefined;

  const heirUserId = Number(req.body?.heirUserId);
  const verseIds = [...new Set((requestedVerseIds || []).map(Number))]
    .filter((verseId) => Number.isInteger(verseId) && verseId > 0);
  if (verseIds.length === 0 || !Number.isInteger(heirUserId) || heirUserId <= 0) {
    return res.status(400).json({ message: "At least one Verse and a new owner are required." });
  }
  if (heirUserId === userId) {
    return res.status(400).json({ message: "You already own these Verses.", code: "already_owner" });
  }

  try {
    const { data: friendship, error: friendshipError } = await supabase
      .from("friends")
      .select("friend_id")
      .eq("user_id", userId)
      .eq("friend_id", heirUserId)
      .maybeSingle();
    if (friendshipError) throw friendshipError;
    if (!friendship) {
      return res.status(403).json({
        message: "Ownership can only be handed over to one of your friends.",
        code: "recipient_not_friend",
      });
    }

    const transfer = await transferModel.requestOwnershipTransfer({
      ownerUserId: userId,
      recipientUserId: heirUserId,
      verseIds,
    });
    emitInboxChanged(heirUserId);
    logger.info(
      { userId, heirUserId, verseIds, transferRequestId: transfer?.transferRequestId, context: "requestVerseOwnershipTransfer" },
      "Verse ownership offer created",
    );
    return res.status(202).json({
      message: verseIds.length === 1
        ? "Ownership offer sent. The Verse stays yours until your friend accepts."
        : `One ownership offer for ${verseIds.length} Verses was sent. Nothing changes until it is accepted.`,
      transfer,
    });
  } catch (error) {
    const handled = transferErrorResponse(error, res);
    if (handled) return handled;
    logger.error({ err: error, userId, heirUserId, verseIds, context: "requestVerseOwnershipTransfer" }, "Transfer offer failed");
    return res.status(500).json({ message: "Could not send the ownership offer." });
  }
}

/** Existing single-Verse route, now consent-gated instead of immediate. */
export async function transferVerseOwnership(req, res) {
  return createOwnershipTransferOffer(req, res, [req.params?.verseId]);
}

/** Batch route used by Settings for an All handover. */
export async function requestVerseOwnershipTransfers(req, res) {
  return createOwnershipTransferOffer(req, res, req.body?.verseIds);
}

/** Called only by the authenticated inbox action authority. */
export async function decideVerseOwnershipTransfer({ transferRequestId, recipientUserId, action }) {
  if (action === "accept") {
    const result = await transferModel.acceptOwnershipTransfer({ transferRequestId, recipientUserId });
    emitInboxChanged(result?.previousOwnerUserId);
    return result;
  }
  if (action === "reject") {
    const result = await transferModel.rejectOwnershipTransfer({ transferRequestId, recipientUserId });
    emitInboxChanged(result?.ownerUserId);
    return result;
  }
  throw Object.assign(new Error("Unknown ownership transfer decision."), { code: "22023" });
}

/**
 * Every Verse this user owns, with the member count that decides whether it
 * blocks deletion. Shared by the deletion service.
 */
export async function loadOwnedVerseSummaries(userId) {
  const { data: verses, error } = await supabase
    .from("verses")
    .select("verse_id, slug, compiled_payload, status")
    .eq("owner_user_id", userId)
    .eq("is_predefined", false)
    .neq("status", "discarded");
  if (error) throw error;
  if ((verses || []).length === 0) return [];

  const ids = verses.map((v) => Number(v.verse_id));
  const { data: members, error: memberError } = await supabase
    .from("verse_memberships")
    .select("verse_id, user_id, status")
    .in("verse_id", ids)
    .eq("status", "active");
  if (memberError) throw memberError;

  const othersByVerse = new Map();
  for (const member of members || []) {
    if (Number(member.user_id) === Number(userId)) continue;
    const key = Number(member.verse_id);
    othersByVerse.set(key, (othersByVerse.get(key) || 0) + 1);
  }

  return verses.map((verse) => ({
    verseId: Number(verse.verse_id),
    name: verseDisplayName(verse),
    slug: verse.slug,
    status: verse.status,
    activeMemberCount: othersByVerse.get(Number(verse.verse_id)) || 0,
  }));
}
