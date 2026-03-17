import * as messagingModel from "../models/messagingModel.js";
import * as identityModel from "../models/identityModel.js";
import * as socialModel from "../models/socialModel.js";
import * as verseHubModel from "../models/verseHubModel.js";
import * as blockModel from "../models/blockModel.js";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { uploadToBucket } from "../../shared/mediaUpload.js";
import { parseAndValidateGif } from "./gifProxyService.js";
import { moderateMainDm } from "../../moderationArch/moderationHooks.js";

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
    };
  } catch (bucketErr) {
    console.error("[messaging.upload] bucket upload failed, using local fallback:", bucketErr?.message || bucketErr);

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
    };
  }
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
    };
  });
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
      console.warn("[messaging.getContacts] block visibility check failed:", blockErr?.message || blockErr);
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
    console.error("[messaging.getContacts] failed:", error);
    return res.status(500).json({ message: "Failed to fetch contacts" });
  }
}

export async function getThreads(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  try {
    const threads = await messagingModel.listThreadsForUser(userId);
    const enriched = await enrichThreadsWithUsers(userId, threads);
    const backendMode = await messagingModel.getBackendMode();
    return res.status(200).json({
      message: "Threads fetched",
      threads: enriched,
      backendMode,
    });
  } catch (error) {
    console.error("[messaging.getThreads] failed:", error);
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
    return res.status(200).json({
      message: "Thread fetched",
      thread,
      messages: payload.messages,
      pagination: payload.pagination || {
        hasMore: false,
        nextBefore: null,
        limit,
      },
    });
  } catch (error) {
    console.error("[messaging.getThread] failed:", error);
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
    if (members.length < 2) {
      return res.status(400).json({ message: "Group threads require at least two members" });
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
    console.error("[messaging.createThread] failed:", error);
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
        console.warn("[messaging.sendMessage] block check failed:", blockErr?.message || blockErr);
        return res.status(403).json({
          message: "Unable to verify messaging permissions right now.",
          code: "block_check_unavailable",
        });
      }

      const thread = await messagingModel.findOrCreateDirectThread(userId, Number(target.id));
      resolvedThreadId = thread.id;
    }

    const membership = await messagingModel.getThreadForUser(userId, resolvedThreadId, { limit: 1 });
    if (!membership) {
      return res.status(403).json({ message: "You are not a participant in this thread" });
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
    moderateMainDm({ ...message, sender_id: userId }).catch(() => {});

    // Auto-mark sender as read (RPC uses DB server time to avoid clock skew)
    await messagingModel.markThreadRead({
      threadId: resolvedThreadId,
      userId,
    });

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
      },
    });
  } catch (error) {
    console.error("[messaging.sendMessage] failed:", error);
    return res.status(500).json({ message: "Failed to send message" });
  }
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
    return res.status(200).json({ message: "Thread marked as read" });
  } catch (error) {
    console.error("[messaging.markThreadRead] failed:", error);
    return res.status(500).json({ message: "Failed to mark thread as read" });
  }
}
