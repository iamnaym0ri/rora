import * as messagingModel from "../models/messagingModel.js";
import * as identityModel from "../models/identityModel.js";
import * as socialModel from "../models/socialModel.js";
import * as verseHubModel from "../models/verseHubModel.js";

function sanitizeText(value) {
  return String(value || "").trim();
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

    const users = await verseHubModel.getUsersByIds(friendIds);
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

  try {
    const payload = await messagingModel.getThreadForUser(userId, threadId, { limit, before });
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

  const text = sanitizeText(req.body.text || req.body.body);
  const threadId = req.body.threadId;
  const targetUserId = req.body.targetUserId;
  const targetUsername = req.body.targetUsername;

  if (!text) {
    return res.status(400).json({ message: "Message text is required" });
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

      const thread = await messagingModel.findOrCreateDirectThread(userId, Number(target.id));
      resolvedThreadId = thread.id;
    }

    const membership = await messagingModel.getThreadForUser(userId, resolvedThreadId, { limit: 1 });
    if (!membership) {
      return res.status(403).json({ message: "You are not a participant in this thread" });
    }

    const message = await messagingModel.addMessage({
      threadId: resolvedThreadId,
      senderUserId: userId,
      body: text,
      meta: req.body.meta || {},
    });

    await messagingModel.markThreadRead({
      threadId: resolvedThreadId,
      userId,
      readAt: message.created_at || message.createdAt || new Date().toISOString(),
    });

    return res.status(201).json({
      message: "Message sent",
      threadId: resolvedThreadId,
      payload: {
        id: message.id,
        threadId: message.thread_id || message.threadId,
        senderId: Number(message.sender_id || message.senderId),
        body: message.body || "",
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
    const result = await messagingModel.markThreadRead({
      threadId,
      userId,
      readAt: new Date().toISOString(),
    });
    if (!result) return res.status(404).json({ message: "Thread not found" });
    return res.status(200).json({ message: "Thread marked as read" });
  } catch (error) {
    console.error("[messaging.markThreadRead] failed:", error);
    return res.status(500).json({ message: "Failed to mark thread as read" });
  }
}
