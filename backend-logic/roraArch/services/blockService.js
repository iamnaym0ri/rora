import {removeBlockedCallParticipants} from './blockedCallCleanup.js';
import * as blockModel from "../models/blockModel.js";
import * as identityModel from "../models/identityModel.js";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { invalidateSnapshotCache } from "./recommendationService.js";

const { BLOCK, RESTRICT } = blockModel.RELATION_KINDS;

function normalizeKind(raw, fallback = BLOCK) {
  const value = String(raw || "").trim().toLowerCase();
  return value === RESTRICT ? RESTRICT : value === BLOCK ? BLOCK : fallback;
}

function readTargetUserId(source) {
  const id = Number(source);
  return Number.isFinite(id) && id > 0 ? id : null;
}

async function shapeRelationList(userId) {
  const rows = await blockModel.getBlockList(userId);
  const userIds = rows.map((r) => Number(r.blocked_user_id)).filter(Number.isFinite);

  const userMap = {};
  if (userIds.length > 0) {
    const users = await identityModel.findUsersByIds(userIds).catch(() => []);
    for (const u of users || []) {
      userMap[Number(u.id)] = { id: u.id, username: u.username, name: u.name };
    }
  }

  return rows.map((r) => ({
    id: r.id,
    blockedUserId: r.blocked_user_id,
    kind: r.kind || BLOCK,
    user: userMap[Number(r.blocked_user_id)] || null,
    createdAt: r.created_at,
  }));
}

/**
 * GET /settings/blocks — the user's blocks AND restrictions with basic info.
 *
 * `blocks` keeps its original meaning (blocks only) so the existing settings
 * surface is unchanged; `relations` carries both and is what newer callers
 * read.
 */
export async function getBlocks(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  try {
    const relations = await shapeRelationList(userId);
    return res.status(200).json({
      message: "Block list fetched",
      blocks: relations.filter((row) => row.kind === BLOCK),
      restricted: relations.filter((row) => row.kind === RESTRICT),
      relations,
    });
  } catch (error) {
    logger.error({ err: error, context: 'getBlocks' }, 'Failed to fetch block list');
    return res.status(500).json({ message: "Failed to fetch block list" });
  }
}

/**
 * POST /settings/blocks — block or restrict a user.
 *
 * `kind: "restrict"` records the silent relation instead. A block additionally
 * severs the friendship; a restrict deliberately does not, because the whole
 * point is that the other side notices nothing.
 */
export async function addBlock(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const targetUserId = readTargetUserId(req.body?.targetUserId);
  if (!targetUserId) {
    return res.status(400).json({ message: "targetUserId is required" });
  }
  if (targetUserId === userId) {
    return res.status(400).json({ message: "Cannot block yourself" });
  }

  const kind = normalizeKind(req.body?.kind);

  try {
    const targetUser = await identityModel.findUserByIdentifier(targetUserId);
    if (!targetUser) {
      return res.status(404).json({ message: "User not found" });
    }

    await blockModel.setRelation(userId, targetUserId, kind);

    if (kind === BLOCK) {
      // Remove friend relationship if exists (both directions, direct table delete)
      try {
        await supabase
          .from("friends")
          .delete()
          .or(`and(user_id.eq.${userId},friend_id.eq.${targetUserId}),and(user_id.eq.${targetUserId},friend_id.eq.${userId})`);
      } catch {
        // Ignore — may not be friends
      }
      // Both sides' cached candidate/social sets may contain the other user.
      invalidateSnapshotCache(userId);
      invalidateSnapshotCache(targetUserId);
      await removeBlockedCallParticipants().catch(error => logger.warn({code:error.code || "call_cleanup_pending"}, "Block saved; call removal will retry"));
    }

    const relations = await shapeRelationList(userId);
    return res.status(200).json({
      message: kind === RESTRICT ? "User restricted" : "User blocked",
      kind,
      blockedUserId: targetUserId,
      blockCount: relations.filter((row) => row.kind === BLOCK).length,
      restrictCount: relations.filter((row) => row.kind === RESTRICT).length,
    });
  } catch (error) {
    logger.error({ err: error, context: 'addBlock', kind }, 'Failed to record block relation');
    return res.status(500).json({ message: kind === RESTRICT ? "Failed to restrict user" : "Failed to block user" });
  }
}

/**
 * DELETE /settings/blocks/:targetUserId — clear the relation.
 * `?kind=` narrows it; omitted clears whichever relation exists.
 */
export async function removeBlock(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const targetUserId = readTargetUserId(req.params?.targetUserId);
  if (!targetUserId) {
    return res.status(400).json({ message: "targetUserId is required" });
  }

  const rawKind = String(req.query?.kind || "").trim().toLowerCase();
  const kind = rawKind === BLOCK || rawKind === RESTRICT ? rawKind : null;

  try {
    const priorRelation = kind === null
      ? await blockModel.getRelationBetween(userId, targetUserId)
      : null;
    await blockModel.unblockUser(userId, targetUserId, { kind });
    if (kind === BLOCK || (kind === null && priorRelation?.outgoing === BLOCK)) {
      invalidateSnapshotCache(userId);
      invalidateSnapshotCache(targetUserId);
    }
    const relations = await shapeRelationList(userId);
    return res.status(200).json({
      message: kind === RESTRICT ? "User un-restricted" : "User unblocked",
      unblockedUserId: targetUserId,
      blockCount: relations.filter((row) => row.kind === BLOCK).length,
      restrictCount: relations.filter((row) => row.kind === RESTRICT).length,
    });
  } catch (error) {
    logger.error({ err: error, context: 'removeBlock' }, 'Failed to unblock user');
    return res.status(500).json({ message: "Failed to unblock user" });
  }
}

/**
 * GET /settings/blocks/relation/:targetUserId — what relation, if any, this
 * user holds toward the target.
 *
 * The global block/restrict modal opens from anywhere in the product and has
 * to know whether it is offering "Block" or "Unblock" before it renders. It
 * reports a block placed ON the viewer, but never a restriction placed on
 * them — a restriction the target can see is not a restriction.
 */
export async function getRelation(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const targetUserId = readTargetUserId(req.params?.targetUserId);
  if (!targetUserId) return res.status(400).json({ message: "targetUserId is required" });
  if (targetUserId === userId) {
    return res.status(200).json({ relation: null, blockedByTarget: false, self: true });
  }

  try {
    const { outgoing, incomingBlocked } = await blockModel.getRelationBetween(userId, targetUserId);
    return res.status(200).json({
      relation: outgoing,
      blocked: outgoing === BLOCK,
      restricted: outgoing === RESTRICT,
      blockedByTarget: incomingBlocked,
    });
  } catch (error) {
    logger.error({ err: error, context: 'getRelation' }, 'Failed to read block relation');
    return res.status(500).json({ message: "Failed to read relation" });
  }
}
