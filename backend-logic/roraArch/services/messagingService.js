import { requestOperation, readOperationResult, operationError } from "../reliability/operationIdentity.js";
import { refreshSharedPostMessages, sharedPostId, accessiblePostReference } from "./mainPostAccess.js";
import { requireMediaPurgeCheckpoint, runMediaRemovalTask, removeFencedMediaObject } from '../../mediaArch/mediaInvalidation.js';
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
import {
  canonicalizeMediaDeep,
  projectMediaDeep,
  projectMediaItem,
} from "../../mediaArch/mediaProjection.js";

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

export function projectMainAttachmentForResponse(attachment) {
  if (!attachment || typeof attachment !== "object") return attachment;
  const provider = sanitizeText(attachment.storageProvider || attachment.storage_provider).toLowerCase();
  const projected = provider && provider !== "supabase"
    ? attachment
    : projectMediaItem(attachment);
  return projectMediaDeep(projected);
}

export function projectMainMessageForResponse(message) {
  if (!message || typeof message !== "object") return message;
  const attachments = Array.isArray(message.attachments)
    ? message.attachments.map(projectMainAttachmentForResponse)
    : message.attachments;
  const meta = message.meta && typeof message.meta === "object" && !Array.isArray(message.meta)
    ? {
        ...message.meta,
        ...(Array.isArray(message.meta.attachments)
          ? { attachments: message.meta.attachments.map(projectMainAttachmentForResponse) }
          : {}),
      }
    : message.meta;
  return projectMediaDeep({ ...message, attachments, meta });
}

function projectMainThreadForResponse(thread) {
  if (!thread || typeof thread !== "object") return thread;
  return projectMediaDeep({
    ...thread,
    lastMessage: projectMainMessageForResponse(thread.lastMessage),
  });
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

async function uploadMainAttachmentWithFallback({ req, file, folder, requestKey }) {
  if (!file) return null;
  const folderSafe = safeFolderPath(folder, "main/messages");

  try {
    const uploaded = await uploadToBucket({ file, folder: folderSafe, requestKey });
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
    logger.warn({ err: bucketErr, context: "messaging.uploadAttachment" }, "Protected attachment upload failed");
    throw bucketErr;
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
  const previews = await refreshSharedPostMessages(threads.map(t => t.lastMessage).filter(Boolean), userId);
  const previewById = new Map(previews.map(m => [String(m.id), m]));
  threads = threads.map(t => ({ ...t, lastMessage: t.lastMessage ? previewById.get(String(t.lastMessage.id)) : null }));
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

    return res.status(200).json({
      message: "Contacts fetched",
      contacts: projectMediaDeep(contacts),
    });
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

    // Restrict is a read-side fact as well as a send-side one: the thread
    // stays in the rail and stays readable, but it carries no count and sits
    // below everything live. Zeroing the count here rather than skipping the
    // signal alone matters for history — messages that arrived BEFORE the
    // restriction would otherwise keep a stale badge alive forever.
    const restricted = new Set(await blockModel.getRestrictedUserIds(userId).catch(() => []));
    if (restricted.size > 0) {
      for (const thread of enriched) {
        const counterparts = (thread.participants || [])
          .map((participant) => Number(participant.userId))
          .filter((id) => id !== Number(userId));
        // A group is only muted when EVERY other member is restricted;
        // one restricted member must not silence the people beside them.
        const isRestricted = counterparts.length > 0
          && counterparts.every((id) => restricted.has(id));
        if (!isRestricted) continue;
        thread.restricted = true;
        thread.unreadCount = 0;
      }
      enriched.sort((a, b) => Number(!!a.restricted) - Number(!!b.restricted));
    }

    const backendMode = await messagingModel.getBackendMode();
    return res.status(200).json({
      message: "Threads fetched",
      threads: enriched.map(projectMainThreadForResponse),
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
    const filtered = await refreshSharedPostMessages(await filterMainMessages(payload.messages, userId), userId);
    return res.status(200).json({
      message: "Thread fetched",
      thread: projectMainThreadForResponse(thread),
      messages: filtered.map(projectMainMessageForResponse),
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

      // "Talk To X" from a profile is the one reopen path for a DM the viewer
      // closed. Clearing only the CALLER's seat is deliberate: reopening your
      // own copy must not drag the thread back into the other person's rail.
      await messagingModel.setSeatClosed({ threadId: thread.id, userId, closedAt: null })
        .catch((err) => logger.warn(
          { err, context: "messaging.createThread.reopen", threadId: thread.id },
          "DM seat reopen failed"
        ));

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
        thread: projectMainThreadForResponse(enriched),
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
      meta: canonicalizeMediaDeep(req.body.meta || {}),
      participantUserIds: members,
      // The creator owns the group. Seated in the same write as the members so
      // a group can never exist without someone who can run it.
      roleByUserId: { [String(userId)]: "owner" },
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
      thread: projectMainThreadForResponse(enriched),
    });
  } catch (error) {
    logger.error({ err: error, context: "messaging.createThread" }, "Failed to create thread");
    return res.status(500).json({ message: "Failed to create thread" });
  }
}

export async function sendMessage(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });
  // Closures made after this moment are not undone by this delivery.
  const deliveryStartedAt = new Date().toISOString();

  const uploadedFiles = Array.isArray(req.files) ? req.files : [];
  const text = sanitizeText(req.body.text || req.body.body);
  const baseMeta = canonicalizeMediaDeep(parseMetaField(req.body.meta));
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
    const operation = await requestOperation(req, userId, 'main_message');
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

    const previous = await readOperationResult(operation);
    if (previous) {
      const current = await messagingModel.findMessageForParticipant({ userId, threadId: previous.thread_id, messageId: previous.id });
      if (!current) return res.status(410).json({ code: 'operation_committed_unavailable', committed: true });
      return res.status(201).json({ message: 'Message sent', threadId: previous.thread_id, payload: projectMainMessageForResponse(current) });
    }
    if (replyToMessageId && !await messagingModel.findMessageForParticipant({ userId, threadId: resolvedThreadId, messageId: replyToMessageId })) {
      return res.status(404).json({ code: 'reply_unavailable', message: 'The reply target is no longer available.' });
    }

    let attachments = [];
    if (uploadedFiles.length > 0) {
      const folder = `main/messages/${sanitizePathChunk(resolvedThreadId, "thread")}/${sanitizePathChunk(userId, "user")}`;
      const uploaded = await Promise.all(
        uploadedFiles.map((file, index) => uploadMainAttachmentWithFallback({ req, file, folder, requestKey: operation ? `${operation.id}:${index}` : undefined }))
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
      operation,
    });

    if (!message.operationReplayed) {
    // ── Write-time moderation for DM ──
    moderateMainDm({ ...message, sender_id: userId }).catch((err) => logger.error({ err, context: "moderationHook" }, "Moderation hook failed"));

    // Auto-mark sender as read (RPC uses DB server time to avoid clock skew).
    // The message is already stored, so a failure here must not report the
    // send as refused (a client would retry a delivered message). It happens
    // when the other participant closes the last open seat at the same moment:
    // the conversation ends and its seats refuse every later write.
    try {
      await messagingModel.markThreadRead({
        threadId: resolvedThreadId,
        userId,
        // The insert above already rang this thread for this send.
        announce: false,
      });
    } catch (err) {
      logger.warn({ err, context: "messaging.sendMessage.markRead", threadId: resolvedThreadId }, "Sender read marker after delivery failed");
    }

    // A message arriving in a thread someone had CLOSED brings it back to
    // their rail with the full history. Without this the closer would never
    // learn they had been written to and the sender would be talking into a
    // conversation nobody can open. Best-effort: the message is already
    // stored, and a failure here only delays the thread's return to the rail.
    messagingModel.reopenAllSeats(resolvedThreadId, { closedBefore: deliveryStartedAt }).catch((err) => logger.warn(
      { err, context: "messaging.sendMessage.reopen", threadId: resolvedThreadId },
      "Seat reopen after delivery failed"
    ));

    // Ring the recipients' Messages badge. Fire-and-forget: the message is
    // already delivered, and the badge poll is the floor if this fails.
    //
    // A recipient who has RESTRICTED the sender is dropped from the fan-out.
    // That is the whole of what restrict does at send time: the message is
    // stored and readable exactly as normal, it simply does not ring.
    messageSignalModel
      .directRecipients(resolvedThreadId, userId)
      .then(async (recipientUserIds) => {
        const restrictors = new Set(await blockModel.filterRestrictorsOf(userId, recipientUserIds));
        const audible = (recipientUserIds || []).filter((id) => !restrictors.has(Number(id)));
        return messageSignalModel.signalUnread({
          recipientUserIds: audible,
          source: messageSignalModel.SIGNAL_SOURCES.DIRECT,
          threadId: resolvedThreadId,
        });
      })
      .catch((err) => logger.error(
        { err, context: "messaging.sendMessage.signal", threadId: resolvedThreadId },
        "Unread signal fan-out failed"
      ));

    }
    return res.status(201).json({
      message: "Message sent",
      threadId: resolvedThreadId,
      payload: projectMainMessageForResponse({
        id: message.id,
        threadId: message.thread_id || message.threadId,
        senderId: Number(message.sender_id || message.senderId),
        body: message.body || "",
        meta: message.meta || outgoingMeta,
        attachments: message.attachments || (outgoingMeta.attachments || null),
        createdAt: message.created_at || message.createdAt || null,
        editedAt: message.edited_at || message.editedAt || null,
      }),
    });
  } catch (error) {
    const operationFailure = operationError(error);
    if (operationFailure) return res.status(operationFailure.status).json(operationFailure.body);
    const refusal = databaseRefusal(error);
    if (refusal) return res.status(refusal.status).json(refusal.body);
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
    const postId = sharedPostId(source);
    if (postId && !(await accessiblePostReference(postId, userId))) return res.status(404).json({ message: 'Content not found' });
    const recipientIds = targetThreadId
      ? await messageSignalModel.directRecipients(targetThreadId, userId)
      : [Number(req.body.targetUserId)];
    if (postId) {
      for (const recipientId of recipientIds) {
        if (!(await accessiblePostReference(postId, recipientId))) return res.status(404).json({ message: 'Content not found' });
      }
      const [current] = await refreshSharedPostMessages([source], userId);
      Object.assign(source, current);
    }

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
    // The forwarded message's insert already rang the target thread.
    await messagingModel.markThreadRead({ threadId: targetThreadId, userId, announce: false });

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
      payload: projectMainMessageForResponse({
        id: forwarded.id,
        threadId: forwarded.thread_id || forwarded.threadId,
        senderId: Number(forwarded.sender_id || forwarded.senderId),
        body: forwarded.body || "",
        meta: forwarded.meta || forwardedMeta,
        attachments: forwarded.attachments || attachments,
        createdAt: forwarded.created_at || forwarded.createdAt || null,
      }),
    });
  } catch (error) {
    logger.error({ err: error, context: "messaging.forwardMessage", sourceThreadId, messageId }, "Failed to forward message");
    return res.status(500).json({ message: "Failed to forward message" });
  }
}

// The database is the authority for blocks and closed conversations; its
// refusals reach the client as the same answers the service's own checks give.
function databaseRefusal(error) {
  const text = String(error?.message || "");
  if (/blocked_contact/.test(text)) return { status: 403, body: { message: "Cannot send message to this user", code: "blocked_user" } };
  if (/conversation_cleanup_pending/.test(text)) return { status: 409, body: { message: "This conversation was closed by everyone in it", code: "conversation_closed" } };
  if (/account_pending_deletion/.test(text)) return { status: 403, body: { message: "This account is scheduled for deletion", code: "account_pending_deletion" } };
  return null;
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
      payload: projectMainMessageForResponse(mutation.result),
    });
  } catch (error) {
    const refusal = databaseRefusal(error);
    if (refusal) return res.status(refusal.status).json(refusal.body);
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

// ─────────────────────────────────────────────────────────────────────
// Thread closure and group governance
// ─────────────────────────────────────────────────────────────────────

const GROUP_ROLES = { OWNER: "owner", ADMIN: "admin", MEMBER: "member" };
const GROUP_TITLE_MAX = 80;
const GROUP_DESCRIPTION_MAX = 300;

function seatRole(seat) {
  return String(seat?.role || GROUP_ROLES.MEMBER).toLowerCase();
}

function canGovernGroup(seat) {
  const role = seatRole(seat);
  return role === GROUP_ROLES.OWNER || role === GROUP_ROLES.ADMIN;
}

function threadIdParam(req) {
  return sanitizeText(req.params?.threadId);
}

/**
 * Load the caller's seat and the thread in one place, with the three refusals
 * every group route shares. Returns `null` after it has already answered.
 */
async function requireSeat(req, res, { requireGroup = false } = {}) {
  const userId = Number(req.user?.id);
  const threadId = threadIdParam(req);
  if (!threadId) {
    res.status(400).json({ message: "Missing threadId" });
    return null;
  }

  const [thread, seat] = await Promise.all([
    messagingModel.getThreadRow(threadId),
    messagingModel.getSeat(threadId, userId),
  ]);
  if (!thread || !seat) {
    // One 404 for "no such thread" and "not yours" alike: distinguishing them
    // would confirm the existence of threads the caller is not in.
    res.status(404).json({ message: "Thread not found" });
    return null;
  }
  if (requireGroup && String(thread.kind) !== "group") {
    res.status(400).json({ message: "This conversation is not a group" });
    return null;
  }
  return { userId, threadId, thread, seat };
}

/**
 * Erase every attachment stored under a thread's prefix.
 *
 * Scoped by object key prefix rather than by sender, because a thread purge
 * has to take everyone's uploads with it. The prefix check is still what
 * keeps this from being able to touch anything outside this thread.
 */
async function purgeThreadAttachments(threadId) {
  const messages = await messagingModel.listAllMessagesForPurge(threadId);
  const expectedBucket = process.env.SUPABASE_MEDIA_BUCKET || "rora-media";
  const threadPrefix = `main/messages/${sanitizePathChunk(threadId, "thread")}/`;
  const localPrefix = path.posix.join("uploads", "main-messages", threadPrefix);
  const uploadRoot = path.resolve(__dirname, "..", "..", "uploads", "main-messages");

  const bucketKeys = [];
  const localKeys = [];
  for (const message of messages) {
    const attachments = Array.isArray(message?.attachments) && message.attachments.length
      ? message.attachments
      : (Array.isArray(message?.meta?.attachments) ? message.meta.attachments : []);
    for (const attachment of attachments || []) {
      const provider = sanitizeText(attachment?.storageProvider).toLowerCase();
      const objectKey = sanitizeText(attachment?.storageObjectKey);
      if (!provider || !objectKey) continue; // external/GIF references are not ours to delete
      if (provider === "supabase") {
        if (sanitizeText(attachment.storageBucket) !== expectedBucket) continue;
        if (!objectKey.startsWith(threadPrefix)) continue;
        bucketKeys.push(objectKey);
      } else if (provider === "local") {
        if (!objectKey.startsWith(localPrefix)) continue;
        localKeys.push(objectKey);
      }
    }
  }

  for (const objectKey of new Set(bucketKeys)) {
    await removeFencedMediaObject({ bucket: expectedBucket, objectKey, kind: 'main_thread', id: threadId });
  }
  for (const objectKey of localKeys) {
    const absolute = path.resolve(__dirname, "..", "..", objectKey);
    if (!absolute.startsWith(`${uploadRoot}${path.sep}`)) throw new Error('Invalid local attachment');
    try { await fs.unlink(absolute); }
    catch (error) { if (error?.code !== 'ENOENT') throw Object.assign(new Error('Local attachment removal failed'), { code: 'media_cleanup_failed' }); }
  }
  await requireMediaPurgeCheckpoint('main_thread', threadId);

  return { bucketObjects: bucketKeys.length, localObjects: localKeys.length };
}

/**
 * POST /messages/threads/:threadId/close — take a DM out of MY rail.
 *
 * One-sided by construction. The counterpart keeps the thread, the history
 * and every message; nothing is announced to them. When the LAST open seat
 * closes, nobody can reach the conversation any more, so it is destroyed
 * outright — rows and uploaded objects — rather than left as unreachable
 * residue.
 */
export async function closeThread(req, res) {
  try {
    const ctx = await requireSeat(req, res);
    if (!ctx) return undefined;
    const { userId, threadId, thread } = ctx;

    if (String(thread.kind) === "group") {
      // A group is left, not closed: leaving surrenders the seat and has to
      // settle succession. Routing it here would silently strand ownership.
      return res.status(400).json({
        message: "Leave the group instead of closing it",
        code: "use_leave_group",
      });
    }

    await messagingModel.setSeatClosed({ threadId, userId, closedAt: new Date().toISOString() });

    const seats = await messagingModel.listSeats(threadId);
    const everyoneClosed = seats.length > 0 && seats.every((seat) => !!seat.closed_at);
    if (!everyoneClosed) {
      return res.status(200).json({ message: "Conversation closed", threadId, purged: false });
    }

    // Attachments first: once the message rows are gone their object keys are
    // unrecoverable, and an orphaned bucket object is worse than a retry.
    const cleanup = await runMediaRemovalTask({ kind: 'main_thread', id: threadId });
    return res.status(200).json({ message: "Conversation closed", threadId, purged: cleanup.completed, cleanupPending: !cleanup.completed });
  } catch (error) {
    logger.error({ err: error, context: "messaging.closeThread" }, "Failed to close thread");
    return res.status(500).json({ message: "Failed to close this conversation" });
  }
}

/**
 * POST /messages/threads/:threadId/open — put a closed DM back in my rail.
 * The profile "Talk To X" button reaches the same state through createThread;
 * this is the direct form for a caller that already holds the thread id.
 */
export async function reopenThread(req, res) {
  try {
    const ctx = await requireSeat(req, res);
    if (!ctx) return undefined;
    await messagingModel.setSeatClosed({ threadId: ctx.threadId, userId: ctx.userId, closedAt: null });
    return res.status(200).json({ message: "Conversation reopened", threadId: ctx.threadId });
  } catch (error) {
    const refusal = databaseRefusal(error);
    if (refusal) return res.status(refusal.status).json(refusal.body);
    logger.error({ err: error, context: "messaging.reopenThread" }, "Failed to reopen thread");
    return res.status(500).json({ message: "Failed to reopen this conversation" });
  }
}

/**
 * Group avatar upload. Keyed by thread rather than by uploader so a later
 * owner replacing the picture writes into the same place, and so the object
 * is unambiguously owned by the group rather than by whoever happened to
 * create it.
 */
async function uploadGroupAvatar({ req, file, threadId }) {
  if (!file) return null;
  const folder = `main/groups/${sanitizePathChunk(threadId, "thread")}`;
  const uploaded = await uploadMainAttachmentWithFallback({ req, file, folder });
  return uploaded?.url || null;
}

function shapeGroupMeta(existingMeta, { description, avatarUrl } = {}) {
  const meta = { ...(existingMeta && typeof existingMeta === "object" ? existingMeta : {}) };
  if (description !== undefined) {
    const value = sanitizeText(description).slice(0, GROUP_DESCRIPTION_MAX);
    if (value) meta.description = value;
    else delete meta.description;
  }
  if (avatarUrl !== undefined && avatarUrl !== null) meta.avatarUrl = avatarUrl;
  return meta;
}

/**
 * Multipart sends every field as a string, so `participantUserIds` arrives
 * either as a JSON array string, a repeated field, or a comma list depending
 * on how the client built the FormData. All three mean the same thing.
 */
function readUserIdList(raw) {
  if (raw == null) return [];
  const values = Array.isArray(raw) ? raw : [raw];
  const out = [];
  for (const value of values) {
    if (typeof value === "string" && value.trim().startsWith("[")) {
      try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) out.push(...parsed);
        continue;
      } catch {
        // fall through to the comma split
      }
    }
    if (typeof value === "string" && value.includes(",")) {
      out.push(...value.split(","));
      continue;
    }
    out.push(value);
  }
  return [...new Set(out.map((v) => Number(v)).filter((v) => Number.isInteger(v) && v > 0))];
}

async function shapeGroupDetail(userId, threadId) {
  const [thread, seats] = await Promise.all([
    messagingModel.getThreadRow(threadId),
    messagingModel.listSeats(threadId),
  ]);
  if (!thread) return null;

  const profiles = await verseHubModel.getUsersByIds(seats.map((seat) => Number(seat.user_id)));
  const byId = new Map((profiles || []).map((profile) => [Number(profile.id), profile]));
  const viewerSeat = seats.find((seat) => Number(seat.user_id) === Number(userId)) || null;

  // owner, then admins, then members — the order the manage overlay renders.
  const rank = { owner: 0, admin: 1, member: 2 };
  const members = seats
    .map((seat) => {
      const profile = byId.get(Number(seat.user_id)) || null;
      return {
        userId: Number(seat.user_id),
        role: seatRole(seat),
        username: profile?.username || null,
        name: profile?.name || null,
        pfp: profile?.pfp || null,
        joinedAt: seat.joined_at || null,
      };
    })
    .sort((a, b) => (rank[a.role] ?? 3) - (rank[b.role] ?? 3)
      || String(a.name || a.username || "").localeCompare(String(b.name || b.username || "")));

  return projectMediaDeep({
    id: thread.id,
    kind: thread.kind,
    title: thread.title || "Group",
    description: thread.meta?.description || "",
    avatarUrl: thread.meta?.avatarUrl || null,
    createdAt: thread.created_at || thread.createdAt || null,
    viewerRole: viewerSeat ? seatRole(viewerSeat) : null,
    members,
  });
}

/**
 * POST /messages/group — create a group thread.
 *
 * Multipart, because the creation overlay picks a group picture at the same
 * time as the name. The avatar is uploaded AFTER the thread exists so its
 * object key can be the thread's — a group with no picture is a normal
 * outcome, a picture with no group is orphaned bytes.
 */
export async function createGroup(req, res) {
  const userId = Number(req.user?.id);
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const title = sanitizeText(req.body?.title).slice(0, GROUP_TITLE_MAX);
  const description = sanitizeText(req.body?.description).slice(0, GROUP_DESCRIPTION_MAX);
  const invitees = readUserIdList(req.body?.participantUserIds).filter((id) => id !== userId);

  if (!title) return res.status(400).json({ message: "Give the group a name" });
  if (invitees.length < 1) {
    return res.status(400).json({ message: "Invite at least one friend to the group" });
  }

  try {
    const policy = await validateFriendDestinations(userId, invitees);
    if (!policy.allowed) return res.status(403).json({ message: policy.reason });

    const thread = await messagingModel.createThreadWithParticipants({
      kind: "group",
      title,
      meta: description ? { description } : {},
      participantUserIds: [userId, ...invitees],
      roleByUserId: { [String(userId)]: GROUP_ROLES.OWNER },
    });

    if (req.file) {
      try {
        const avatarUrl = await uploadGroupAvatar({ req, file: req.file, threadId: thread.id });
        if (avatarUrl) {
          const current = await messagingModel.getThreadRow(thread.id);
          await messagingModel.updateThread({
            threadId: thread.id,
            meta: shapeGroupMeta(current?.meta, { avatarUrl }),
          });
        }
      } catch (avatarError) {
        // A picture that fails to store must not destroy a group that already
        // exists and already has its members in it.
        logger.warn(
          { err: avatarError, context: "messaging.createGroup.avatar", threadId: thread.id },
          "Group avatar upload failed; group created without one"
        );
      }
    }

    const detail = await shapeGroupDetail(userId, thread.id);
    return res.status(201).json({ message: "Group created", thread: detail, threadId: thread.id });
  } catch (error) {
    logger.error({ err: error, context: "messaging.createGroup" }, "Failed to create group");
    return res.status(500).json({ message: "Could not create the group" });
  }
}

/** GET /messages/threads/:threadId/group — details, members and viewer role. */
export async function getGroupDetail(req, res) {
  try {
    const ctx = await requireSeat(req, res, { requireGroup: true });
    if (!ctx) return undefined;
    const detail = await shapeGroupDetail(ctx.userId, ctx.threadId);
    return res.status(200).json({ message: "Group fetched", thread: detail });
  } catch (error) {
    logger.error({ err: error, context: "messaging.getGroupDetail" }, "Failed to load group");
    return res.status(500).json({ message: "Could not load this group" });
  }
}

/** PATCH /messages/threads/:threadId/group — name, description, picture. */
export async function updateGroup(req, res) {
  try {
    const ctx = await requireSeat(req, res, { requireGroup: true });
    if (!ctx) return undefined;
    const { userId, threadId, thread, seat } = ctx;

    if (!canGovernGroup(seat)) {
      return res.status(403).json({ message: "Only the group owner or an admin can edit the group" });
    }

    const patch = {};
    if (req.body?.title !== undefined) {
      const title = sanitizeText(req.body.title).slice(0, GROUP_TITLE_MAX);
      if (!title) return res.status(400).json({ message: "Give the group a name" });
      patch.title = title;
    }

    let avatarUrl;
    if (req.file) {
      avatarUrl = await uploadGroupAvatar({ req, file: req.file, threadId });
    }
    if (req.body?.description !== undefined || avatarUrl) {
      patch.meta = shapeGroupMeta(thread.meta, {
        description: req.body?.description,
        avatarUrl,
      });
    }

    await messagingModel.updateThread({ threadId, ...patch });
    const detail = await shapeGroupDetail(userId, threadId);
    return res.status(200).json({ message: "Group updated", thread: detail });
  } catch (error) {
    logger.error({ err: error, context: "messaging.updateGroup" }, "Failed to update group");
    return res.status(500).json({ message: "Could not update the group" });
  }
}

/**
 * POST /messages/threads/:threadId/members — invite friends into a group.
 *
 * Friendship is checked against the INVITER, not the owner. An admin was
 * promoted precisely so they can bring their own people in; requiring the
 * owner's friendship would make the promotion meaningless.
 */
export async function inviteGroupMembers(req, res) {
  try {
    const ctx = await requireSeat(req, res, { requireGroup: true });
    if (!ctx) return undefined;
    const { userId, threadId } = ctx;

    if (!canGovernGroup(ctx.seat)) {
      return res.status(403).json({ message: "Only the group owner or an admin can invite" });
    }

    const seats = await messagingModel.listSeats(threadId);
    const existing = new Set(seats.map((seat) => Number(seat.user_id)));
    const requested = readUserIdList(req.body?.userIds);
    const invitees = requested.filter((id) => !existing.has(id));

    if (requested.length === 0) return res.status(400).json({ message: "Choose at least one friend" });
    if (invitees.length === 0) {
      return res.status(200).json({ message: "Already in the group", thread: await shapeGroupDetail(userId, threadId) });
    }

    const policy = await validateFriendDestinations(userId, invitees);
    if (!policy.allowed) return res.status(403).json({ message: policy.reason });

    // No invitation to accept: these are already this user's friends, so the
    // group simply appears in their rail.
    await messagingModel.addParticipants(threadId, invitees, { role: GROUP_ROLES.MEMBER });

    const detail = await shapeGroupDetail(userId, threadId);
    return res.status(200).json({ message: "Members added", thread: detail, added: invitees });
  } catch (error) {
    logger.error({ err: error, context: "messaging.inviteGroupMembers" }, "Failed to add group members");
    return res.status(500).json({ message: "Could not add those members" });
  }
}

/**
 * POST /messages/threads/:threadId/members/:memberId/role — promote/demote.
 *
 * Owner-only, and only between admin and member. Making someone OWNER is a
 * different operation with different consequences (the caller stops being
 * owner), so it lives in `transferGroupOwnership` rather than hiding inside a
 * role write.
 */
export async function setGroupMemberRole(req, res) {
  try {
    const ctx = await requireSeat(req, res, { requireGroup: true });
    if (!ctx) return undefined;
    const { userId, threadId, seat } = ctx;

    if (seatRole(seat) !== GROUP_ROLES.OWNER) {
      return res.status(403).json({ message: "Only the group owner can change roles" });
    }

    const memberId = Number(req.params?.memberId);
    const role = String(req.body?.role || "").trim().toLowerCase();
    if (!Number.isFinite(memberId) || memberId <= 0) {
      return res.status(400).json({ message: "Missing member" });
    }
    if (role !== GROUP_ROLES.ADMIN && role !== GROUP_ROLES.MEMBER) {
      return res.status(400).json({ message: "Role must be admin or member" });
    }
    if (memberId === userId) {
      return res.status(400).json({ message: "Transfer ownership instead of changing your own role" });
    }

    const target = await messagingModel.getSeat(threadId, memberId);
    if (!target) return res.status(404).json({ message: "That person is not in this group" });

    await messagingModel.setParticipantRole({ threadId, userId: memberId, role });
    const detail = await shapeGroupDetail(userId, threadId);
    return res.status(200).json({ message: role === GROUP_ROLES.ADMIN ? "Member promoted" : "Admin demoted", thread: detail });
  } catch (error) {
    logger.error({ err: error, context: "messaging.setGroupMemberRole" }, "Failed to change member role");
    return res.status(500).json({ message: "Could not change that role" });
  }
}

/**
 * Hand the group to `nextOwnerId` and demote the current owner to admin.
 *
 * Order matters: the new owner is seated FIRST. If the second write fails the
 * group briefly has two owners, which every read tolerates; the reverse order
 * would leave it with none, which no read does.
 */
async function handOverOwnership({ threadId, currentOwnerId, nextOwnerId }) {
  await messagingModel.setParticipantRole({ threadId, userId: nextOwnerId, role: GROUP_ROLES.OWNER });
  if (currentOwnerId != null) {
    await messagingModel.setParticipantRole({ threadId, userId: currentOwnerId, role: GROUP_ROLES.ADMIN });
  }
}

async function notifyNewOwner({ threadId, thread, newOwnerId, actorId, reason }) {
  try {
    const [actor] = await verseHubModel.getUsersByIds([Number(actorId)]);
    const { emitGroupOwnershipTransferred } = await import("./inboxService.js");
    await emitGroupOwnershipTransferred({
      userId: Number(newOwnerId),
      actorId: Number(actorId),
      actorUsername: actor?.username || null,
      actorPfp: actor?.pfp || null,
      actorDisplayName: actor?.name || actor?.username || null,
      threadId,
      groupTitle: thread?.title || "a group",
      reason,
    });
  } catch (error) {
    logger.warn(
      { err: error, context: "messaging.notifyNewOwner", threadId, newOwnerId },
      "Group ownership notice failed"
    );
  }
}

/** POST /messages/threads/:threadId/transfer — owner hands the group over. */
export async function transferGroupOwnership(req, res) {
  try {
    const ctx = await requireSeat(req, res, { requireGroup: true });
    if (!ctx) return undefined;
    const { userId, threadId, thread, seat } = ctx;

    if (seatRole(seat) !== GROUP_ROLES.OWNER) {
      return res.status(403).json({ message: "Only the group owner can transfer ownership" });
    }

    const nextOwnerId = Number(req.body?.userId);
    if (!Number.isFinite(nextOwnerId) || nextOwnerId <= 0 || nextOwnerId === userId) {
      return res.status(400).json({ message: "Choose a member to hand the group to" });
    }
    const target = await messagingModel.getSeat(threadId, nextOwnerId);
    if (!target) return res.status(404).json({ message: "That person is not in this group" });

    await handOverOwnership({ threadId, currentOwnerId: userId, nextOwnerId });
    await notifyNewOwner({ threadId, thread, newOwnerId: nextOwnerId, actorId: userId, reason: "transferred" });

    const detail = await shapeGroupDetail(userId, threadId);
    return res.status(200).json({ message: "Ownership transferred", thread: detail });
  } catch (error) {
    logger.error({ err: error, context: "messaging.transferGroupOwnership" }, "Failed to transfer ownership");
    return res.status(500).json({ message: "Could not transfer ownership" });
  }
}

/**
 * POST /messages/threads/:threadId/leave — surrender a group seat.
 *
 * An owner may name a successor in the body. If they do not, succession is
 * automatic and PREFERS AN ADMIN: an admin already holds the invite power, so
 * handing the group to one keeps it runnable, where a random member might
 * never open it. Only when there is no admin does it fall to a member.
 *
 * The last person out takes the group with them — an empty group is not a
 * thing anyone can return to.
 */
export async function leaveGroup(req, res) {
  try {
    const ctx = await requireSeat(req, res, { requireGroup: true });
    if (!ctx) return undefined;
    const { userId, threadId, thread, seat } = ctx;

    const seats = await messagingModel.listSeats(threadId);
    const others = seats.filter((row) => Number(row.user_id) !== Number(userId));

    if (others.length === 0) {
      await messagingModel.setSeatClosed({ threadId, userId, closedAt: new Date().toISOString() });
      const cleanup = await runMediaRemovalTask({ kind: 'main_thread', id: threadId });
      return res.status(200).json({ message: "You left the group", threadId, purged: cleanup.completed, cleanupPending: !cleanup.completed });
    }

    let inheritedBy = null;
    if (seatRole(seat) === GROUP_ROLES.OWNER) {
      const requested = Number(req.body?.transferToUserId);
      const named = Number.isFinite(requested) && requested > 0
        ? others.find((row) => Number(row.user_id) === requested)
        : null;
      if (Number.isFinite(requested) && requested > 0 && !named) {
        return res.status(404).json({ message: "That person is not in this group" });
      }

      const successor = named
        || others.find((row) => seatRole(row) === GROUP_ROLES.ADMIN)
        || others[Math.floor(Math.random() * others.length)];

      await handOverOwnership({ threadId, currentOwnerId: null, nextOwnerId: Number(successor.user_id) });
      inheritedBy = Number(successor.user_id);
    }

    await messagingModel.removeParticipant({ threadId, userId });

    if (inheritedBy != null) {
      await notifyNewOwner({
        threadId,
        thread,
        newOwnerId: inheritedBy,
        actorId: userId,
        // Only a hand-off the leaver explicitly named reads as "transferred";
        // everything else landed on someone who did not ask for it.
        reason: Number(req.body?.transferToUserId) === inheritedBy ? "transferred" : "inherited",
      });
    }

    return res.status(200).json({ message: "You left the group", threadId, purged: false, inheritedBy });
  } catch (error) {
    logger.error({ err: error, context: "messaging.leaveGroup" }, "Failed to leave group");
    return res.status(500).json({ message: "Could not leave this group" });
  }
}

// Called only for a leased, durably closed conversation by the media worker.
export async function completeThreadMediaRemoval(threadId) {
  await purgeThreadAttachments(threadId);
  await messagingModel.purgeThread(threadId);
}
