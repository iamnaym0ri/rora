import * as messagingModel from "../models/messagingModel.js";
import * as identityModel from "../models/identityModel.js";
import * as socialModel from "../models/socialModel.js";
import * as verseHubModel from "../models/verseHubModel.js";
import * as blockModel from "../models/blockModel.js";
import { checkDirectMessagePolicy } from "../contracts/directMessagePolicy.js";
import * as messageSignalModel from "../models/messageSignalModel.js";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { uploadToBucket } from "../../shared/mediaUpload.js";
import { deleteResourceObject } from "../../shared/resourceStorage.js";
import { parseAndValidateGif } from "./gifProxyService.js";
import { moderateMainDm, filterMainMessages } from "../../moderationArch/moderationHooks.js";
import { logger } from "../../shared/logger.js";
import { supabase } from "../../shared/db.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function sanitizeText(value) {
  return String(value || "").trim();
}

function parseMetaField(value) {
  if (!value) return {};
  if (typeof value === "object" && !Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    } catch {
      return {};
    }
  }
  return {};
}

function sanitizePathChunk(raw, fallback = "asset") {
  const clean = String(raw || "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  return clean || fallback;
}

function safeFolderPath(raw, fallback = "main") {
  const chunks = String(raw || "")
    .split(/[\\/]+/)
    .map((part) => sanitizePathChunk(part, ""))
    .filter(Boolean);
  return chunks.length ? chunks.join("/") : fallback;
}

function extensionFromMime(mime) {
  const type = String(mime || "").toLowerCase().trim();
  const map = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "image/svg+xml": ".svg",
    "video/mp4": ".mp4",
    "video/webm": ".webm",
    "audio/mpeg": ".mp3",
    "audio/wav": ".wav",
    "audio/ogg": ".ogg",
    "application/pdf": ".pdf",
    "application/zip": ".zip",
    "application/x-zip-compressed": ".zip",
    "application/x-rar-compressed": ".rar",
    "application/msword": ".doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
    "application/vnd.ms-excel": ".xls",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
    "application/vnd.ms-powerpoint": ".ppt",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx",
    "text/plain": ".txt",
    "application/json": ".json",
  };
  if (map[type]) return map[type];
  if (type.startsWith("image/")) return `.${type.slice(6)}`;
  if (type.startsWith("video/")) return `.${type.slice(6)}`;
  if (type.startsWith("audio/")) return `.${type.slice(6)}`;
  return "";
}

function parseHttpOrigin(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return parsed.origin;
  } catch {
    return "";
  }
}

function publicOriginFromReq(req) {
  const configuredOrigin = parseHttpOrigin(
    process.env.BACKEND_PUBLIC_ORIGIN
    || process.env.BACKEND_PUBLIC_URL
    || process.env.INTERNAL_API_URL
  );
  if (configuredOrigin) return configuredOrigin;

  const isProduction = String(process.env.NODE_ENV || "").trim().toLowerCase() === "production";
  if (!isProduction) {
    const forwarded = String(req?.headers?.["x-forwarded-proto"] || "").split(",")[0].trim();
    const proto = forwarded || req?.protocol || "http";
    const host = req?.get?.("host") || "localhost:5000";
    return `${proto}://${host}`;
  }

  const port = Number(process.env.PORT) || 5000;
  return `http://localhost:${port}`;
}

function attachmentNameFromUrl(url, fallback = "attachment") {
  const raw = String(url || "").trim();
  if (!raw) return fallback;
  const last = raw.split("/").pop() || "";
  const clean = last.split("?")[0] || "";
  if (!clean) return fallback;
  try {
    return decodeURIComponent(clean);
  } catch {
    return clean;
  }
}

async function uploadMainAttachmentWithFallback({ req, file, folder }) {
  if (!file) return null;
  const folderSafe = safeFolderPath(folder, "main/messages");

  try {
    const uploaded = await uploadToBucket({ file, folder: folderSafe });
    return {
      name: file.originalname || "attachment",
      type: file.mimetype || "application/octet-stream",
      size: Number(file.size) || null,
      url: uploaded?.publicUrl || null,
      storageProvider: "supabase",
      storageBucket: process.env.SUPABASE_MEDIA_BUCKET || "rora-media",
      storageObjectKey: uploaded?.objectKey || null,
    };
  } catch (bucketErr) {
    logger.warn({ err: bucketErr, context: "messaging.uploadAttachmentFallback" }, "Bucket upload failed, using local fallback");

    const localRoot = path.resolve(__dirname, "..", "..", "uploads", "main-messages", folderSafe);
    await fs.mkdir(localRoot, { recursive: true });

    const original = sanitizePathChunk(file.originalname || "attachment", "attachment");
    const extRaw = path.extname(original) || extensionFromMime(file?.mimetype);
    const ext = extRaw ? (extRaw.startsWith(".") ? extRaw : `.${extRaw}`) : "";
    const base = sanitizePathChunk(path.basename(original, path.extname(original)), "attachment").slice(0, 64);
    const filename = `${Date.now()}-${crypto.randomUUID()}-${base}${ext}`;
    const absPath = path.join(localRoot, filename);
    await fs.writeFile(absPath, file.buffer);

    const rel = path.posix.join("uploads", "main-messages", folderSafe, filename);
    return {
      name: file.originalname || attachmentNameFromUrl(filename),
      type: file.mimetype || "application/octet-stream",
      size: Number(file.size) || null,
      url: `${publicOriginFromReq(req)}/${rel}`,
      storageProvider: "local",
      storageObjectKey: rel,
    };
  }
}

function ownedMainMessagePrefix(threadId, userId) {
  return `main/messages/${sanitizePathChunk(threadId, "thread")}/${sanitizePathChunk(userId, "user")}/`;
}

async function deleteOwnedMainAttachment(attachment, { threadId, userId }) {
  if (!attachment || typeof attachment !== "object") return;
  const provider = sanitizeText(attachment.storageProvider).toLowerCase();
  const objectKey = sanitizeText(attachment.storageObjectKey);
  if (!provider || !objectKey) return; // Legacy/external media is deliberately never guessed from a URL.

  if (provider === "supabase") {
    const bucket = sanitizeText(attachment.storageBucket);
    const expectedBucket = process.env.SUPABASE_MEDIA_BUCKET || "rora-media";
    if (bucket !== expectedBucket || !objectKey.startsWith(ownedMainMessagePrefix(threadId, userId))) return;
    await deleteResourceObject({ bucket, objectKey });
    return;
  }

  if (provider === "local") {
    const expectedRelativePrefix = path.posix.join(
      "uploads",
      "main-messages",
      ownedMainMessagePrefix(threadId, userId)
    );
    if (!objectKey.startsWith(expectedRelativePrefix)) return;
    const uploadRoot = path.resolve(__dirname, "..", "..", "uploads", "main-messages");
    const absolute = path.resolve(__dirname, "..", "..", objectKey);
    if (!absolute.startsWith(`${uploadRoot}${path.sep}`)) return;
    try {
      await fs.unlink(absolute);
    } catch (error) {
      if (error?.code !== "ENOENT") {
        logger.warn(
          { err: error, context: "messaging.deleteAttachment", objectKey },
          "Local message attachment cleanup failed"
        );
      }
    }
  }
}

async function deleteOwnedMainAttachments(message, authority) {
  const attachments = Array.isArray(message?.attachments) && message.attachments.length
    ? message.attachments
    : (Array.isArray(message?.meta?.attachments) ? message.meta.attachments : []);
  await Promise.allSettled(
    attachments.map((attachment) => deleteOwnedMainAttachment(attachment, authority))
  );
}

async function cloneMainAttachmentForForward(attachment, { req, sourceThreadId, sourceUserId, targetThreadId, targetUserId }) {
  if (!attachment || typeof attachment !== "object") return attachment;
  const provider = sanitizeText(attachment.storageProvider).toLowerCase();
  const objectKey = sanitizeText(attachment.storageObjectKey);
  // External GIFs and historical URL-only attachments are references. The
  // deletion path deliberately never claims them, so retaining their URL is
  // both safe and durable relative to the source message.
  if (!provider || !objectKey) return { ...attachment };

  const expectedSourcePrefix = ownedMainMessagePrefix(sourceThreadId, sourceUserId);
  const destinationPrefix = ownedMainMessagePrefix(targetThreadId, targetUserId);
  const originalName = sanitizePathChunk(attachment.name || attachmentNameFromUrl(attachment.url), "attachment");
  const destinationName = `${crypto.randomUUID()}-${originalName}`;

  if (provider === "supabase") {
    const bucket = sanitizeText(attachment.storageBucket);
    const expectedBucket = process.env.SUPABASE_MEDIA_BUCKET || "rora-media";
    if (bucket !== expectedBucket || !objectKey.startsWith(expectedSourcePrefix)) return { ...attachment };
    const destinationKey = `${destinationPrefix}${destinationName}`;
    const { error } = await supabase.storage.from(bucket).copy(objectKey, destinationKey);
    if (error) throw error;
    const { data } = supabase.storage.from(bucket).getPublicUrl(destinationKey);
    return {
      ...attachment,
      url: data?.publicUrl || attachment.url || null,
      storageProvider: "supabase",
      storageBucket: bucket,
      storageObjectKey: destinationKey,
    };
  }

  if (provider === "local") {
    const expectedRelativePrefix = path.posix.join("uploads", "main-messages", expectedSourcePrefix);
    if (!objectKey.startsWith(expectedRelativePrefix)) return { ...attachment };
    const uploadRoot = path.resolve(__dirname, "..", "..", "uploads", "main-messages");
    const sourceAbsolute = path.resolve(__dirname, "..", "..", objectKey);
    if (!sourceAbsolute.startsWith(`${uploadRoot}${path.sep}`)) return { ...attachment };
    const destinationRelative = path.posix.join("uploads", "main-messages", destinationPrefix, destinationName);
    const destinationAbsolute = path.resolve(__dirname, "..", "..", destinationRelative);
    if (!destinationAbsolute.startsWith(`${uploadRoot}${path.sep}`)) return { ...attachment };
    await fs.mkdir(path.dirname(destinationAbsolute), { recursive: true });
    await fs.copyFile(sourceAbsolute, destinationAbsolute);
    return {
      ...attachment,
      url: `${publicOriginFromReq(req)}/${destinationRelative}`,
      storageProvider: "local",
      storageObjectKey: destinationRelative,
    };
  }

  return { ...attachment };
}

async function enrichThreadsWithUsers(userId, threads = []) {
  const userIds = new Set([Number(userId)]);
  for (const thread of threads) {
    for (const participant of thread.participants || []) {
      const id = Number(participant.userId);
      if (Number.isFinite(id)) userIds.add(id);
    }
    const senderId = Number(thread.lastMessage?.senderId);
    if (Number.isFinite(senderId)) userIds.add(senderId);
  }

  const users = await verseHubModel.getUsersByIds([...userIds]);
  const byId = new Map(users.map((user) => [Number(user.id), user]));

  return threads.map((thread) => {
    const other = (thread.participants || []).find(
      (p) => Number(p.userId) !== Number(userId)
    );
    const otherUser = other ? byId.get(Number(other.userId)) : null;

    const participantProfiles = (thread.participants || [])
      .map((participant) => byId.get(Number(participant.userId)))
      .filter(Boolean)
      .map((participant) => ({
        id: Number(participant.id),
        username: participant.username || null,
        name: participant.name || null,
        pfp: participant.pfp || null,
      }));

    return {
      ...thread,
      title:
        thread.title ||
        otherUser?.name ||
        otherUser?.username ||
        (thread.kind === "dm" ? "Direct Message" : "Conversation"),
      counterpart: otherUser
        ? {
            id: Number(otherUser.id),
            username: otherUser.username || null,
            name: otherUser.name || null,
            pfp: otherUser.pfp || null,
          }
        : null,
      participantProfiles,
    };
  });
}

async function validateFriendDestinations(userId, candidateIds = []) {
  const requested = Array.from(new Set(
    candidateIds.map((value) => Number(value)).filter((value) => Number.isInteger(value) && value > 0)
  ));
  if (!requested.length) return { allowed: false, reason: "Choose at least one friend" };

  const [friendRows, blockedRows] = await Promise.all([
    socialModel.myFriends(userId),
    blockModel.getBidirectionalBlockedIds(userId),
  ]);
  const friendIds = new Set((friendRows || []).map((row) => Number(row.friend_id)));
  const blockedIds = new Set((blockedRows || []).map(Number));
  const invalid = requested.filter((id) => !friendIds.has(id) || blockedIds.has(id));
  return invalid.length
    ? { allowed: false, reason: "Groups can only include available Rora friends" }
    : { allowed: true, ids: requested };
}

async function resolveTargetUser({ targetUserId, targetUsername }) {
  try {
    if (targetUserId != null) {
      const user = await identityModel.findUserByIdentifier(Number(targetUserId));
      return user || null;
    }

    const clean = sanitizeText(targetUsername);
    if (!clean) return null;
    const user = await identityModel.findUserByIdentifier(clean);
    return user || null;
  } catch {
    return null;
  }
}

export async function getContacts(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const query = sanitizeText(req.query.q).toLowerCase();

  try {
    const rows = await socialModel.myFriends(userId);
    const friendIds = Array.from(
      new Set(
        (rows || [])
          .map((row) => Number(row.friend_id))
          .filter((id) => Number.isFinite(id))
      )
    );

    // Filter out blocked users from contacts
    let filteredFriendIds = friendIds;
    try {
      const blockedIds = new Set(await blockModel.getBidirectionalBlockedIds(userId));
      filteredFriendIds = friendIds.filter((id) => !blockedIds.has(id));
    } catch (blockErr) {
      logger.warn({ err: blockErr, context: "messaging.getContacts" }, "Block visibility check failed");
      filteredFriendIds = [];
    }

    const users = await verseHubModel.getUsersByIds(filteredFriendIds);
    const contacts = (users || [])
      .filter((user) => {
        if (!query) return true;
        const hay = `${user.username || ""} ${user.name || ""}`.toLowerCase();
        return hay.includes(query);
      })
      .slice(0, 40)
      .map((user) => ({
        id: Number(user.id),
        username: user.username || null,
        name: user.name || null,
        pfp: user.pfp || null,
      }));

    return res.status(200).json({ message: "Contacts fetched", contacts });
  } catch (error) {
    logger.error({ err: error, context: "messaging.getContacts" }, "Failed to fetch contacts");
    return res.status(500).json({ message: "Failed to fetch contacts" });
  }
}

/**
 * GET /rora/main/messages/unread-summary
 *
 * One cheap poll for the Messages dock badge: how many unread DMs, and how
 * many unread Look Into messages, plus their total.
 *
 * DMs and Look Into deliberately do NOT write inbox rows — a conversation
 * belongs in the conversation, not in the notification list. The badge is how
 * they surface instead, and until now nothing served it: `countUnreadThreads`
 * existed in the model with no route, and the dock button had no badge at all.
 *
 * Look Into is best-effort: a failure there reports `lookInto: 0` rather than
 * failing the whole summary and blanking the DM count too.
 */
export async function getUnreadSummary(req, res) {
  try {
    const userId = req.user.id;

    // The two rails are independent, so they run CONCURRENTLY. Sequentially
    // this endpoint paid both round-trip chains end to end on every poll, on
    // every authenticated page.
    //
    // `allSettled`, not `all`: Look Into is best-effort. A failure there must
    // report `lookInto: 0` rather than reject the whole summary and blank the
    // DM count with it.
    const { countUnreadLookInto } = await import("./lookIntoService.js");
    const [directResult, lookIntoResult] = await Promise.allSettled([
      messagingModel.countUnreadThreads(userId),
      countUnreadLookInto(userId),
    ]);

    if (directResult.status === "rejected") throw directResult.reason;
    const direct = directResult.value;

    let lookInto = 0;
    if (lookIntoResult.status === "fulfilled") {
      lookInto = lookIntoResult.value;
    } else {
      logger.warn(
        { err: lookIntoResult.reason, context: "messaging.getUnreadSummary.lookInto", userId },
        "Look Into unread count unavailable"
      );
    }

    return res.status(200).json({
      direct,
      lookInto,
      total: Number(direct || 0) + Number(lookInto || 0),
    });
  } catch (error) {
    logger.error({ err: error, context: "messaging.getUnreadSummary" }, "Failed to fetch unread summary");
    return res.status(500).json({ message: "Failed to fetch unread summary" });
  }
}

export async function getThreads(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  try {
    const threads = await messagingModel.listThreadsForUser(userId);
    const enriched = await enrichThreadsWithUsers(userId, threads);

    // Filter moderated message previews from thread list
    const previews = enriched.map((t) => t.lastMessage).filter(Boolean);
    if (previews.length > 0) {
      const filtered = await filterMainMessages(previews, userId);
      const filteredIds = new Set(filtered.map((m) => m.id));
      for (const t of enriched) {
        if (t.lastMessage && !filteredIds.has(t.lastMessage.id)) {
          t.lastMessage = null;
        }
      }
    }

    const backendMode = await messagingModel.getBackendMode();
    return res.status(200).json({
      message: "Threads fetched",
      threads: enriched,
      backendMode,
    });
  } catch (error) {
    logger.error({ err: error, context: "messaging.getThreads" }, "Failed to fetch threads");
    return res.status(500).json({ message: "Failed to fetch threads" });
  }
}

export async function getThread(req, res) {
  const { threadId } = req.params;
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });
  if (!threadId) return res.status(400).json({ message: "Missing threadId" });

  const limit = Math.max(1, Math.min(Number(req.query.limit) || 80, 200));
  const before = sanitizeText(req.query.before) || null;
  const since = sanitizeText(req.query.since) || null;

  try {
    const payload = await messagingModel.getThreadForUser(userId, threadId, { limit, before, since });
    if (!payload) return res.status(404).json({ message: "Thread not found" });

    const [thread] = await enrichThreadsWithUsers(userId, [payload.thread]);
    const filtered = await filterMainMessages(payload.messages, userId);
    return res.status(200).json({
      message: "Thread fetched",
      thread,
      messages: filtered,
      pagination: payload.pagination || {
        hasMore: false,
        nextBefore: null,
        limit,
      },
    });
  } catch (error) {
    logger.error({ err: error, context: "messaging.getThread" }, "Failed to fetch thread");
    return res.status(500).json({ message: "Failed to fetch thread" });
  }
}

export async function createThread(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const kind = sanitizeText(req.body.kind || "dm").toLowerCase();
  const title = sanitizeText(req.body.title) || null;
  const targetUserId = req.body.targetUserId;
  const targetUsername = req.body.targetUsername;

  try {
    if (kind === "dm") {
      const target = await resolveTargetUser({ targetUserId, targetUsername });
      if (!target?.id) {
        return res.status(404).json({ message: "Target user not found" });
      }
      if (Number(target.id) === Number(userId)) {
        return res.status(400).json({ message: "Cannot create a DM with yourself" });
      }

      try {
        if (await blockModel.isBlocked(userId, Number(target.id))) {
          return res.status(403).json({ message: "Cannot message this user", code: "blocked_user" });
        }
      } catch (blockError) {
        logger.warn({ err: blockError, context: "messaging.createThread.block" }, "DM block validation failed");
        return res.status(403).json({ message: "Unable to verify messaging permissions right now" });
      }
      const dmPolicy = await checkDirectMessagePolicy(Number(target.id), userId);
      if (!dmPolicy.allowed) {
        return res.status(403).json({
          message: dmPolicy.reason,
          code: "dm_policy_blocked",
          policy: dmPolicy.policy,
        });
      }

      const thread = await messagingModel.findOrCreateDirectThread(userId, Number(target.id));
      const [enriched] = await enrichThreadsWithUsers(userId, [
        {
          id: thread.id,
          kind: thread.kind || "dm",
          title: thread.title || null,
          meta: thread.meta || {},
          participants: [
            { userId: Number(userId) },
            { userId: Number(target.id) },
          ],
          lastMessage: null,
          unreadCount: 0,
          createdAt: thread.created_at || thread.createdAt || null,
          updatedAt: thread.updated_at || thread.updatedAt || null,
        },
      ]);

      return res.status(200).json({
        message: "Direct thread ready",
        thread: enriched,
      });
    }

    const members = Array.from(
      new Set(
        [userId, ...(Array.isArray(req.body.participantUserIds) ? req.body.participantUserIds : [])]
          .map((x) => Number(x))
          .filter((x) => Number.isFinite(x))
      )
    );
    if (members.length < 3) {
      return res.status(400).json({ message: "Group threads require you and at least two friends" });
    }

    let destinationPolicy;
    try {
      destinationPolicy = await validateFriendDestinations(
        userId,
        members.filter((memberId) => Number(memberId) !== Number(userId))
      );
    } catch (policyError) {
      logger.warn({ err: policyError, context: "messaging.createThread.policy" }, "Group member validation failed");
      return res.status(403).json({ message: "Unable to verify group members right now" });
    }
    if (!destinationPolicy.allowed) {
      return res.status(403).json({ message: destinationPolicy.reason });
    }

    const thread = await messagingModel.createThreadWithParticipants({
      kind: "group",
      title: title || "Group Thread",
      meta: req.body.meta || {},
      participantUserIds: members,
    });

    const [enriched] = await enrichThreadsWithUsers(userId, [
      {
        id: thread.id,
        kind: thread.kind || "group",
        title: thread.title || null,
        meta: thread.meta || {},
        participants: members.map((id) => ({ userId: id })),
        lastMessage: null,
        unreadCount: 0,
        createdAt: thread.created_at || thread.createdAt || null,
        updatedAt: thread.updated_at || thread.updatedAt || null,
      },
    ]);

    return res.status(201).json({
      message: "Thread created",
      thread: enriched,
    });
  } catch (error) {
    logger.error({ err: error, context: "messaging.createThread" }, "Failed to create thread");
    return res.status(500).json({ message: "Failed to create thread" });
  }
}

export async function sendMessage(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const uploadedFiles = Array.isArray(req.files) ? req.files : [];
  const text = sanitizeText(req.body.text || req.body.body);
  const baseMeta = parseMetaField(req.body.meta);
  const replyToMessageId = sanitizeText(
    req.body.replyToMessageId || req.body.replyToId || baseMeta.replyToMessageId
  ) || null;
  const threadId = req.body.threadId;
  const targetUserId = req.body.targetUserId;
  const targetUsername = req.body.targetUsername;

  // Parse GIF metadata if present
  const { gif: gifAttachment, error: gifError } = parseAndValidateGif(req.body.gif);
  if (gifError) {
    return res.status(400).json(gifError);
  }

  if (!text && uploadedFiles.length === 0 && !gifAttachment) {
    return res.status(400).json({ message: "Message text, attachments, or gif are required" });
  }

  try {
    let resolvedThreadId = threadId;

    if (!resolvedThreadId) {
      const target = await resolveTargetUser({ targetUserId, targetUsername });
      if (!target?.id) {
        return res.status(404).json({ message: "Target user not found" });
      }
      if (Number(target.id) === Number(userId)) {
        return res.status(400).json({ message: "Cannot message yourself" });
      }

      // Block check: reject if block exists between sender and recipient
      try {
        const blocked = await blockModel.isBlocked(userId, Number(target.id));
        if (blocked) {
          return res.status(403).json({
            message: "Cannot send message to this user",
            code: "blocked_user",
          });
        }
      } catch (blockErr) {
        logger.warn({ err: blockErr, context: "messaging.sendMessage" }, "Block check failed");
        return res.status(403).json({
          message: "Unable to verify messaging permissions right now.",
          code: "block_check_unavailable",
        });
      }

      // Who may open a conversation with this person. Rora Main had no such
      // control until 2026-08-26 — blocks were the only gate, which only works
      // after an unwanted first message has arrived.
      const dmPolicy = await checkDirectMessagePolicy(Number(target.id), userId);
      if (!dmPolicy.allowed) {
        return res.status(403).json({
          message: dmPolicy.reason,
          code: "dm_policy_blocked",
          policy: dmPolicy.policy,
        });
      }

      const thread = await messagingModel.findOrCreateDirectThread(userId, Number(target.id));
      resolvedThreadId = thread.id;
    }

    const membership = await messagingModel.getThreadForUser(userId, resolvedThreadId, { limit: 1 });
    if (!membership) {
      return res.status(403).json({ message: "You are not a participant in this thread" });
    }
    if (membership.thread?.kind === "dm") {
      const counterpart = (membership.thread.participants || []).find(
        (participant) => Number(participant.userId) !== Number(userId)
      );
      if (counterpart?.userId) {
        try {
          if (await blockModel.isBlocked(userId, Number(counterpart.userId))) {
            return res.status(403).json({ message: "Cannot send message to this user", code: "blocked_user" });
          }
        } catch (blockError) {
          logger.warn({ err: blockError, context: "messaging.sendMessage.threadBlock" }, "Existing DM block validation failed");
          return res.status(403).json({
            message: "Unable to verify messaging permissions right now",
            code: "block_check_unavailable",
          });
        }
      }
    }

    let attachments = [];
    if (uploadedFiles.length > 0) {
      const folder = `main/messages/${sanitizePathChunk(resolvedThreadId, "thread")}/${sanitizePathChunk(userId, "user")}`;
      const uploaded = await Promise.all(
        uploadedFiles.map((file) => uploadMainAttachmentWithFallback({ req, file, folder }))
      );
      attachments = uploaded.filter(Boolean);
    }

    // Append GIF metadata (max 1 gif per message)
    if (gifAttachment) {
      attachments.push(gifAttachment);
    }

    const outgoingMeta = {
      ...baseMeta,
      ...(attachments.length ? { attachments } : {}),
      ...(replyToMessageId ? { replyToMessageId } : {}),
    };
    const outgoingBody = text || "[attachment]";

    const message = await messagingModel.addMessage({
      threadId: resolvedThreadId,
      senderUserId: userId,
      body: outgoingBody,
      meta: outgoingMeta,
    });

    // ── Write-time moderation for DM ──
    moderateMainDm({ ...message, sender_id: userId }).catch((err) => logger.error({ err, context: "moderationHook" }, "Moderation hook failed"));

    // Auto-mark sender as read (RPC uses DB server time to avoid clock skew)
    await messagingModel.markThreadRead({
      threadId: resolvedThreadId,
      userId,
    });

    // Ring the recipients' Messages badge. Fire-and-forget: the message is
    // already delivered, and the badge poll is the floor if this fails.
    messageSignalModel
      .directRecipients(resolvedThreadId, userId)
      .then((recipientUserIds) => messageSignalModel.signalUnread({
        recipientUserIds,
        source: messageSignalModel.SIGNAL_SOURCES.DIRECT,
        threadId: resolvedThreadId,
      }))
      .catch((err) => logger.error(
        { err, context: "messaging.sendMessage.signal", threadId: resolvedThreadId },
        "Unread signal fan-out failed"
      ));

    return res.status(201).json({
      message: "Message sent",
      threadId: resolvedThreadId,
      payload: {
        id: message.id,
        threadId: message.thread_id || message.threadId,
        senderId: Number(message.sender_id || message.senderId),
        body: message.body || "",
        meta: message.meta || outgoingMeta,
        attachments: message.attachments || (outgoingMeta.attachments || null),
        createdAt: message.created_at || message.createdAt || null,
        editedAt: message.edited_at || message.editedAt || null,
      },
    });
  } catch (error) {
    logger.error({ err: error, context: "messaging.sendMessage" }, "Failed to send message");
    return res.status(500).json({ message: "Failed to send message" });
  }
}

export async function forwardMessage(req, res) {
  const userId = Number(req.user?.id);
  const sourceThreadId = req.body.sourceThreadId;
  const messageId = req.body.messageId;
  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    const source = await messagingModel.findMessageForParticipant({
      userId,
      threadId: sourceThreadId,
      messageId,
    });
    if (!source) return res.status(404).json({ message: "Message not found" });

    let targetThreadId = req.body.targetThreadId || null;
    if (targetThreadId) {
      const membership = await messagingModel.getThreadForUser(userId, targetThreadId, { limit: 1 });
      if (!membership) return res.status(404).json({ message: "Conversation not found" });
      if (membership.thread?.kind !== "group") {
        return res.status(400).json({ message: "Use a friend destination for direct messages" });
      }
    } else {
      const targetUserId = Number(req.body.targetUserId);
      let policy;
      try {
        policy = await validateFriendDestinations(userId, [targetUserId]);
      } catch (policyError) {
        logger.warn({ err: policyError, context: "messaging.forwardMessage.policy" }, "Forward recipient validation failed");
        return res.status(403).json({ message: "Unable to verify this recipient right now" });
      }
      if (!policy.allowed) return res.status(403).json({ message: policy.reason });
      const targetThread = await messagingModel.findOrCreateDirectThread(userId, targetUserId);
      targetThreadId = targetThread.id;
    }

    const sourceMeta = source.meta && typeof source.meta === "object" && !Array.isArray(source.meta)
      ? { ...source.meta }
      : {};
    delete sourceMeta.replyToMessageId;
    delete sourceMeta.replyToId;
    delete sourceMeta.replyToName;
    delete sourceMeta.replyToSnippet;
    const sourceAttachments = Array.isArray(source.attachments) ? source.attachments : [];
    const attachments = [];
    try {
      for (const attachment of sourceAttachments) {
        attachments.push(await cloneMainAttachmentForForward(attachment, {
          req,
          sourceThreadId: source.threadId,
          sourceUserId: source.senderId,
          targetThreadId,
          targetUserId: userId,
        }));
      }
    } catch (cloneError) {
      await deleteOwnedMainAttachments({ attachments }, { threadId: targetThreadId, userId });
      throw cloneError;
    }
    const forwardedMeta = {
      ...sourceMeta,
      ...(attachments.length ? { attachments } : {}),
      forwarded: true,
      forwardedFrom: {
        messageId: String(source.id),
        threadId: String(source.threadId),
        senderUserId: Number(source.senderId) || null,
      },
    };

    let forwarded;
    try {
      forwarded = await messagingModel.addMessage({
        threadId: targetThreadId,
        senderUserId: userId,
        body: String(source.body || "").trim() || "[attachment]",
        meta: forwardedMeta,
      });
    } catch (writeError) {
      await deleteOwnedMainAttachments({ attachments }, { threadId: targetThreadId, userId });
      throw writeError;
    }
    await messagingModel.markThreadRead({ threadId: targetThreadId, userId });

    moderateMainDm({ ...forwarded, sender_id: userId }).catch((error) => logger.error(
      { err: error, context: "messaging.forwardMessage.moderation", messageId: forwarded.id },
      "Moderation hook failed after forwarding message"
    ));
    messageSignalModel
      .directRecipients(targetThreadId, userId)
      .then((recipientUserIds) => messageSignalModel.signalUnread({
        recipientUserIds,
        source: messageSignalModel.SIGNAL_SOURCES.DIRECT,
        threadId: targetThreadId,
      }))
      .catch((error) => logger.error(
        { err: error, context: "messaging.forwardMessage.signal", threadId: targetThreadId },
        "Forward unread signal fan-out failed"
      ));

    return res.status(201).json({
      message: "Message forwarded",
      threadId: targetThreadId,
      payload: {
        id: forwarded.id,
        threadId: forwarded.thread_id || forwarded.threadId,
        senderId: Number(forwarded.sender_id || forwarded.senderId),
        body: forwarded.body || "",
        meta: forwarded.meta || forwardedMeta,
        attachments: forwarded.attachments || attachments,
        createdAt: forwarded.created_at || forwarded.createdAt || null,
      },
    });
  } catch (error) {
    logger.error({ err: error, context: "messaging.forwardMessage", sourceThreadId, messageId }, "Failed to forward message");
    return res.status(500).json({ message: "Failed to forward message" });
  }
}

async function mutateMessage(req, res, operation) {
  const userId = Number(req.user?.id);
  const messageId = Number(req.params.messageId);
  const threadId = req.body.threadId;
  if (!Number.isFinite(userId)) return res.status(401).json({ message: "Unauthorized" });
  if (!Number.isSafeInteger(messageId) || messageId <= 0) {
    return res.status(400).json({ message: "Invalid messageId" });
  }

  try {
    const membership = await messagingModel.getThreadForUser(userId, threadId, { limit: 1 });
    if (!membership) return res.status(404).json({ message: "Message not found" });

    const mutation = await messagingModel.mutateOwnedMessage({
      messageId,
      threadId,
      senderUserId: userId,
      operation,
      body: operation === "edit" ? req.body.body : null,
    });

    if (mutation.outcome === "not_found") {
      return res.status(404).json({ message: "Message not found" });
    }
    if (mutation.outcome === "not_editable") {
      return res.status(409).json({
        message: "Attachments, GIFs, and shared content can be deleted but not edited",
        code: "message_not_editable",
      });
    }
    if (mutation.outcome === "invalid_body") {
      return res.status(400).json({ message: "Message body is required" });
    }

    if (operation === "delete") {
      await deleteOwnedMainAttachments(mutation.result, { threadId, userId });
      return res.status(200).json({
        message: "Message unsent",
        deleted: true,
        messageId,
      });
    }

    moderateMainDm({
      ...mutation.result,
      sender_id: userId,
    }).catch((error) => logger.error(
      { err: error, context: "messaging.editMessage.moderation", messageId },
      "Moderation hook failed after message edit"
    ));

    return res.status(200).json({
      message: "Message updated",
      payload: mutation.result,
    });
  } catch (error) {
    logger.error(
      { err: error, context: `messaging.${operation}Message`, messageId, threadId },
      `Failed to ${operation} message`
    );
    return res.status(500).json({ message: `Failed to ${operation} message` });
  }
}

export function editMessage(req, res) {
  return mutateMessage(req, res, "edit");
}

export function deleteMessage(req, res) {
  return mutateMessage(req, res, "delete");
}

export async function markThreadRead(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const threadId = req.params.threadId || req.body.threadId;
  if (!threadId) return res.status(400).json({ message: "Missing threadId" });

  try {
    // RPC uses DB server time to avoid clock skew
    const result = await messagingModel.markThreadRead({
      threadId,
      userId,
    });
    if (!result) return res.status(404).json({ message: "Thread not found" });

    // Clear this user's signals for the thread. This is what keeps the table
    // sized to "unread messages" rather than "all messages ever sent".
    messageSignalModel.clearUnreadSignals({
      userId,
      source: messageSignalModel.SIGNAL_SOURCES.DIRECT,
      threadId,
    }).catch((err) => logger.error(
      { err, context: "messaging.markThreadRead.signal", threadId },
      "Unread signal clear failed"
    ));

    return res.status(200).json({ message: "Thread marked as read" });
  } catch (error) {
    logger.error({ err: error, context: "messaging.markThreadRead" }, "Failed to mark thread as read");
    return res.status(500).json({ message: "Failed to mark thread as read" });
  }
}
