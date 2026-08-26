/**
 * Verse ownership transfer.
 *
 * Rora had no way to hand a Verse to someone else. That was survivable until
 * account deletion existed — now it is the ONLY way out for an owner who wants
 * to leave a Verse that other people are still using, so it is a precondition
 * of deletion rather than a convenience.
 *
 * The transfer is deliberately not silent. The new owner is told, because
 * inheriting a community is a responsibility they did not ask for a moment ago.
 */
import { supabase } from "../../shared/db.js";
import { rankHeirCandidates } from "../contracts/accountDeletion.js";
import { logger } from "../../shared/logger.js";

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

    const { data: members, error } = await supabase
      .from("verse_memberships")
      .select("user_id, role, joined_at, status")
      .eq("verse_id", verseId)
      .neq("status", "inactive");
    if (error) throw error;

    const candidates = rankHeirCandidates(
      (members || []).map((m) => ({ userId: m.user_id, role: m.role, joinedAt: m.joined_at })),
      userId,
    );
    if (candidates.length === 0) {
      return res.status(200).json({ verseId, candidates: [], message: "This Verse has no other members." });
    }

    // Names come from a second read rather than a join, because
    // `verse_memberships` carries no display fields.
    const { data: users } = await supabase
      .from("rora")
      .select("id, username, name")
      .in("id", candidates.map((c) => c.userId));
    const byId = new Map((users || []).map((u) => [Number(u.id), u]));

    return res.status(200).json({
      verseId,
      verseName: verseDisplayName(verse),
      candidates: candidates.map((c) => ({
        ...c,
        username: byId.get(c.userId)?.username || null,
        displayName: byId.get(c.userId)?.name || byId.get(c.userId)?.username || null,
      })),
    });
  } catch (error) {
    logger.error({ err: error, userId, verseId, context: "listTransferCandidates" }, "Failed to list heirs");
    return res.status(500).json({ message: "Could not load who can take this Verse." });
  }
}

/**
 * Hand the Verse over.
 *
 * The new owner must already be an active member — handing a community to
 * someone who has never been in it is not a transfer, it is an abandonment
 * with extra steps.
 */
export async function transferVerseOwnership(req, res) {
  const userId = requireUserId(req, res);
  if (!userId) return undefined;

  const verseId = Number(req.params?.verseId);
  const heirUserId = Number(req.body?.heirUserId);
  if (!Number.isInteger(verseId) || verseId <= 0 || !Number.isInteger(heirUserId) || heirUserId <= 0) {
    return res.status(400).json({ message: "A verse id and a new owner are required." });
  }
  if (heirUserId === userId) {
    return res.status(400).json({ message: "You already own this Verse.", code: "already_owner" });
  }

  try {
    const { verse, reason } = await loadOwnedVerse(userId, verseId);
    if (!verse) {
      return res.status(reason === "not_owner" ? 403 : 404).json({
        message: reason === "not_owner" ? "You do not own that Verse." : "Verse not found.",
        code: reason,
      });
    }

    const { data: membership, error: memberError } = await supabase
      .from("verse_memberships")
      .select("user_id, status")
      .eq("verse_id", verseId)
      .eq("user_id", heirUserId)
      .neq("status", "inactive")
      .maybeSingle();
    if (memberError) throw memberError;
    if (!membership) {
      return res.status(400).json({
        message: "The new owner must already be a member of this Verse.",
        code: "heir_not_a_member",
      });
    }

    // A Verse published to a profile asserts "this is mine". Two database
    // triggers enforce that: changing `verses.owner_user_id` fires
    // `sync_profile_verse_publication`, which tries to UPDATE the publication's
    // owner, and `validate_profile_verse_publication` then refuses it with
    // "Profile publication identity is immutable" (P0001).
    //
    // Dropping the publication first is the correct resolution, not a
    // workaround: the departing owner should not keep a Verse they no longer
    // own published on their profile, and the sync trigger then re-inserts a
    // fresh publication owned by the heir. Publishing it is theirs to undo.
    const { error: unpublishError } = await supabase
      .from("profile_verse_publications")
      .delete()
      .eq("verse_id", verseId);
    if (unpublishError) throw unpublishError;

    const { error: updateError } = await supabase
      .from("verses")
      .update({ owner_user_id: heirUserId })
      .eq("verse_id", verseId)
      .eq("owner_user_id", userId); // guards against a concurrent transfer
    if (updateError) throw updateError;

    // Roles are a DB-closed vocabulary (`owner|mod|member`), so the heir is
    // promoted through it rather than given a new word.
    await supabase
      .from("verse_memberships")
      .update({ role: "owner" })
      .eq("verse_id", verseId)
      .eq("user_id", heirUserId);
    await supabase
      .from("verse_memberships")
      .update({ role: "member" })
      .eq("verse_id", verseId)
      .eq("user_id", userId);

    // Tell them. Inheriting a community unannounced is how a Verse goes
    // unmoderated for a week.
    try {
      const { emitPlatformNotice } = await import("./inboxService.js");
      await emitPlatformNotice({
        recipientId: heirUserId,
        title: "You now own a Verse",
        body: `${verseDisplayName(verse)} was transferred to you.`,
        targetType: "verse",
        targetId: verseId,
        navTarget: { route: "verse", id: verseId },
        idempotencyKey: `verse_transfer_${verseId}_${heirUserId}`,
      });
    } catch (noticeError) {
      logger.warn(
        { err: noticeError, verseId, heirUserId, context: "transferVerseOwnership" },
        "Ownership transferred but the new owner could not be notified",
      );
    }

    logger.info({ userId, heirUserId, verseId, context: "transferVerseOwnership" }, "Verse ownership transferred");
    return res.status(200).json({
      message: "Ownership transferred. It is no longer published on your profile.",
      verseId,
      previousOwnerUserId: userId,
      ownerUserId: heirUserId,
    });
  } catch (error) {
    logger.error({ err: error, userId, verseId, context: "transferVerseOwnership" }, "Transfer failed");
    return res.status(500).json({ message: "Could not transfer this Verse." });
  }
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
    .neq("status", "discarded");
  if (error) throw error;
  if ((verses || []).length === 0) return [];

  const ids = verses.map((v) => Number(v.verse_id));
  const { data: members, error: memberError } = await supabase
    .from("verse_memberships")
    .select("verse_id, user_id, status")
    .in("verse_id", ids)
    .neq("status", "inactive");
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
