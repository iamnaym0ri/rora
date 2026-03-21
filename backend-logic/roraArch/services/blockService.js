import * as blockModel from "../models/blockModel.js";
import * as identityModel from "../models/identityModel.js";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

/**
 * GET /settings/blocks — return the user's block list with basic user info.
 */
export async function getBlocks(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  try {
    const blocks = await blockModel.getBlockList(userId);
    const userIds = blocks.map((b) => Number(b.blocked_user_id)).filter(Number.isFinite);

    let userMap = {};
    if (userIds.length > 0) {
      const users = await identityModel.findUsersByIds(userIds).catch(() => []);
      for (const u of users || []) {
        userMap[Number(u.id)] = { id: u.id, username: u.username, name: u.name };
      }
    }

    const list = blocks.map((b) => ({
      id: b.id,
      blockedUserId: b.blocked_user_id,
      user: userMap[Number(b.blocked_user_id)] || null,
      createdAt: b.created_at,
    }));

    return res.status(200).json({ message: "Block list fetched", blocks: list });
  } catch (error) {
    logger.error({ err: error, context: 'getBlocks' }, 'Failed to fetch block list');
    return res.status(500).json({ message: "Failed to fetch block list" });
  }
}

/**
 * POST /settings/blocks — block a user.
 */
export async function addBlock(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const targetUserId = Number(req.body?.targetUserId);
  if (!Number.isFinite(targetUserId) || targetUserId <= 0) {
    return res.status(400).json({ message: "targetUserId is required" });
  }
  if (targetUserId === userId) {
    return res.status(400).json({ message: "Cannot block yourself" });
  }

  try {
    // Verify target exists
    const targetUser = await identityModel.findUserByIdentifier(targetUserId);
    if (!targetUser) {
      return res.status(404).json({ message: "User not found" });
    }

    await blockModel.blockUser(userId, targetUserId);

    // Remove friend relationship if exists (both directions, direct table delete)
    try {
      await supabase
        .from("friends")
        .delete()
        .or(`and(user_id.eq.${userId},friend_id.eq.${targetUserId}),and(user_id.eq.${targetUserId},friend_id.eq.${userId})`);
    } catch {
      // Ignore — may not be friends
    }

    const blocks = await blockModel.getBlockList(userId);
    return res.status(200).json({
      message: "User blocked",
      blockedUserId: targetUserId,
      blockCount: blocks.length,
    });
  } catch (error) {
    logger.error({ err: error, context: 'addBlock' }, 'Failed to block user');
    return res.status(500).json({ message: "Failed to block user" });
  }
}

/**
 * DELETE /settings/blocks/:targetUserId — unblock a user.
 */
export async function removeBlock(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const targetUserId = Number(req.params?.targetUserId);
  if (!Number.isFinite(targetUserId) || targetUserId <= 0) {
    return res.status(400).json({ message: "targetUserId is required" });
  }

  try {
    await blockModel.unblockUser(userId, targetUserId);
    const blocks = await blockModel.getBlockList(userId);
    return res.status(200).json({
      message: "User unblocked",
      unblockedUserId: targetUserId,
      blockCount: blocks.length,
    });
  } catch (error) {
    logger.error({ err: error, context: 'removeBlock' }, 'Failed to unblock user');
    return res.status(500).json({ message: "Failed to unblock user" });
  }
}
