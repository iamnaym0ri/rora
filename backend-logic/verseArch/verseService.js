import * as verseModel from "./verseModel.js";
import { createSubaccount } from "../shared/middleman.js";

const AESTHETIC_VERSE_TYPE = "aesthetics";
const GLOBAL_ROOM_KEYS = new Set(["aesthetic-global", "aesthetics-global"]);

const AESTHETICS = [
  { id: "grunge",  keywords: ["grunge","distressed","chains","punk","riot","rust","industrial","denim","garage","concrete"] },
  { id: "y2k",     keywords: ["y2k","chrome","cyber","bling","futuristic","2000","glossy","metallic"] },
  { id: "softgirl",keywords: ["softgirl","pastel","cozy","cute","gentle","minimal","makeup","bows","blush"] },
  { id: "scene",   keywords: ["scene","neon","emo","alt","myspace","hair","striped","rawr"] },
  { id: "pink",    keywords: ["pink","princess","barbie","gloss","sparkle","rosy"] },
  { id: "goth",    keywords: ["goth","black","dark","lace","vamp","cathedral","noir"] },
];

//vector utilities functions
function emptyVec() {
  const v = {};
  for (const a of AESTHETICS) v[a.id] = 0;
  return v;
}

function normalizeVec(vec) {
  let sum = 0;
  for (const k of Object.keys(vec)) sum += Math.max(0, Number(vec[k] || 0));
  if (sum <= 0) return vec;
  const out = {};
  for (const k of Object.keys(vec)) out[k] = Number(vec[k] || 0) / sum;
  return out;
}

function dot(a, b) {
  let s = 0;
  for (const k of Object.keys(a)) s += (Number(a[k] || 0) * Number(b[k] || 0));
  return s;
}

function topAesthetics(vec, n = 2) {
  return Object.entries(vec)
    .sort((x, y) => y[1] - x[1])
    .slice(0, n)
    .map(([k]) => k);
}

//post aesthetic verctor extract and compute functions
function extractTextSignals(post) {
  const caption = String(post.tweet || post.caption || post.content || "").toLowerCase();
  const hashtagsArr = Array.isArray(post.hashtags) ? post.hashtags : [];
  const hashtags = hashtagsArr.join(" ").toLowerCase();
  return `${caption} ${hashtags}`.trim();
}

function computeAestheticVec(post) {
  const text = extractTextSignals(post);
  const v = emptyVec();

  if (!text) return v;

  for (const a of AESTHETICS) {
    let score = 0;
    for (const kw of a.keywords) {
      if (text.includes(kw)) score += 1;
    }
    v[a.id] = score;
  }

  return normalizeVec(v);
}

//user taste update functions
function blendTaste(oldVec, postVec, alpha) {
  const out = emptyVec();
  for (const k of Object.keys(out)) {
    out[k] = (Number(oldVec?.[k] || 0) * (1 - alpha)) + (Number(postVec?.[k] || 0) * alpha);
  }
  return normalizeVec(out);
}

function eventAlpha(eventType, weight = 1) {
  const base =
    eventType === "view" ? 0.05 :
    eventType === "open" ? 0.12 :
    eventType === "like" ? 0.22 :
    eventType === "save" ? 0.28 :
    eventType === "comment" ? 0.25 :
    eventType === "dwell" ? 0.10 :
    0.08;
  return Math.min(0.35, base * (weight || 1));
}


function sanitizeRooms(arr) {
  return uniqStrings(arr).filter((k) => !GLOBAL_ROOM_KEYS.has(k));
}

function uniqStrings(arr) {
  return Array.from(
    new Set(
      (arr || [])
        .map((x) => String(x ?? "").trim())
        .filter(Boolean)
    )
  );
}

//error handling functions
function getTraceId(req, res) {
  // Prefer upstream IDs (CDN/proxy) if present
  const fromHeader =
    req.headers["x-request-id"] ||
    req.headers["x-correlation-id"] ||
    req.headers["x-amzn-trace-id"];

  if (fromHeader) return String(fromHeader);
  if (res?.locals?.traceId) return res.locals.traceId;

  const gen = `tr_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  if (res?.locals) res.locals.traceId = gen;
  return gen;
}

function safeErr(err) {
  return {
    name: err?.name,
    message: err?.message,
    code: err?.code,
    status: err?.status,
    statusCode: err?.statusCode,
    details: err?.details,
    hint: err?.hint,
    stack: err?.stack,
  };
}

function logError({ traceId, where, req, extra, err }) {
  // One structured blob per failure → easy filtering in logs
  const payload = {
    level: "error",
    traceId,
    where,
    route: req?.originalUrl,
    method: req?.method,
    userId: req?.user?.id,
    extra: extra || {},
    err: safeErr(err),
    ts: new Date().toISOString(),
  };

  console.error("[verseService]", JSON.stringify(payload));
}

function sendError(res, traceId, status, publicMessage) {
  return res.status(status).json({
    error: publicMessage,
    traceId,
  });
}

function uniqBigints(arr) {
  return Array.from(
    new Set((arr || []).map((x) => Number(x)).filter((n) => Number.isFinite(n)))
  );
}

function summarizeThreadsForCache(threads) {
  return (threads || []).map((t) => ({
    id: t.id,
    title: t.title,
    isGroup: t.is_group,
    verseType: t.verse_type,
    updatedAt: t.updated_at,
    lastMessageText: t.last_message_text,
    lastMessageAt: t.last_message_at,
    lastSenderSubAccId: t.last_sender_subaccount_id,
  }));
}

async function tryUpdateDmCacheForUser({ userId, verseType, threads }) {
  try {
    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return null;

    const acc = subAcc.acc_settings || {};
    const nextAcc = { ...acc, dm_threads: summarizeThreadsForCache(threads) };

    return await verseModel.updateAccSettingsForUserVerse(userId, verseType, nextAcc);
  } catch (_) {
    // best-effort cache; never fail the request
    return null;
  }
}

async function ensureAestheticChatroomsInitialized(userId, traceId, reqForLog) {
  try {
    let subAcc = await verseModel.fetchSubAccountUser(userId, AESTHETIC_VERSE_TYPE);
    if (!subAcc) return null;

    const acc = subAcc.acc_settings || {};
    const current = Array.isArray(acc.chatrooms) ? acc.chatrooms : null;

    if (!current) {
      const nextAcc = { ...acc, chatrooms: [] };
      subAcc = await verseModel.updateAccSettingsForUserVerse(
        userId,
        AESTHETIC_VERSE_TYPE,
        nextAcc
      );
    }

    return subAcc;
  } catch (err) {
    logError({
      traceId,
      where: "ensureAestheticChatroomsInitialized",
      req: reqForLog,
      extra: { userId, verseType: AESTHETIC_VERSE_TYPE },
      err,
    });
    return null;
  }
}

//export functions 
export async function verse(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const user = req.user;
    const { verseId } = req.params;
    const { verseName } = req.body; // verseType
    const verseType = verseName;

    if (!user?.id) {
      // requireAuth should prevent this; still guard in prod.
      return sendError(res, traceId, 401, "Unauthorized");
    }

    if (!verseId || !verseType) {
      return res.status(400).json({
        error: "Missing verseId or verseName",
        traceId,
      });
    }

    //  Check sub-account
    let subAcc;
    try {
      subAcc = await verseModel.fetchSubAccountUser(user.id, verseType);
    } catch (err) {
      logError({
        traceId,
        where: "verse.fetchSubAccountUser",
        req,
        extra: { verseType, verseId },
        err,
      });
      return sendError(res, traceId, 500, "Failed to load subaccount");
    }

    if (!subAcc) {
      let shellResponse;
      try {
        shellResponse = await createSubaccount({ user, verseType });
      } catch (err) {
        logError({
          traceId,
          where: "verse.createSubaccount",
          req,
          extra: { verseType, verseId, userId: user.id },
          err,
        });
        return sendError(res, traceId, 500, "createSubaccount threw an error");
      }

      if (!shellResponse?.succesful) {
        console.error("[verseService]", JSON.stringify({
          level: "error",
          traceId,
          where: "verse.createSubaccount.unsuccessful",
          route: req.originalUrl,
          method: req.method,
          userId: user.id,
          extra: { verseType, verseId, shellResponse },
          ts: new Date().toISOString(),
        }));
        return sendError(res, traceId, 500, "Subaccount creation failed");
      }

      try {
        subAcc = await verseModel.fetchSubAccountUser(user.id, verseType);
      } catch (err) {
        logError({
          traceId,
          where: "verse.fetchSubAccountUser.afterCreate",
          req,
          extra: { verseType, verseId },
          err,
        });
        return sendError(res, traceId, 500, "Failed to load subaccount after creation");
      }

      if (!subAcc) {
        console.error("[verseService]", JSON.stringify({
          level: "error",
          traceId,
          where: "verse.subAccMissingAfterCreate",
          route: req.originalUrl,
          method: req.method,
          userId: user.id,
          extra: { verseType, verseId },
          ts: new Date().toISOString(),
        }));
        return sendError(res, traceId, 500, "Subaccount created but not found");
      }
    }

    if (verseType === AESTHETIC_VERSE_TYPE) {
      subAcc = (await ensureAestheticChatroomsInitialized(user.id, traceId, req)) || subAcc;
    }

    // Fetch verse payload by ID (UNCHANGED)
    let versePayload;
    try {
      versePayload = await verseModel.fetchVersePayload(verseId);
    } catch (err) {
      logError({
        traceId,
        where: "verse.fetchVersePayload",
        req,
        extra: { verseId, verseType },
        err,
      });
      return sendError(res, traceId, 500, "Failed to load verse payload");
    }

    return res.status(200).json({
      message: "Verse Payload Acquired!",
      subAcc,
      verse: versePayload,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "verse.unhandled", req, err });
    return sendError(res, traceId, 500, "Internal server error");
  }
}

export async function getVersePosts(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const userId = req.user?.id;
    const { verseId, verseType } = req.query;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    if (!verseId || !verseType) {
      return res.json({ posts: [], message: "Missing verseId or verseType", traceId });
    }

    let subAcc;
    try {
      subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    } catch (err) {
      logError({
        traceId,
        where: "getVersePosts.fetchSubAccountUser",
        req,
        extra: { verseId, verseType },
        err,
      });
      return sendError(res, traceId, 500, "Failed to load subaccount");
    }

    if (!subAcc) {
      return res.json({ posts: [], message: "No subaccount for this verse!", traceId });
    }

    let posts;
    try {
      posts = await verseModel.getVersePostsForSubaccount(userId, subAcc.id);
    } catch (err) {
      logError({
        traceId,
        where: "getVersePosts.getVersePostsForSubaccount",
        req,
        extra: { verseId, verseType, verseSubaccountId: subAcc.id },
        err,
      });
      return sendError(res, traceId, 500, "Failed to load verse posts");
    }

    return res.json({ posts, traceId });
  } catch (err) {
    logError({ traceId, where: "getVersePosts.unhandled", req, err });
    return sendError(res, traceId, 500, "Internal server error");
  }
}

export async function likeVersePost(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const userId = req.user?.id;
    const { postId } = req.params;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!postId) return res.status(400).json({ error: "Missing postId", traceId });

    let payload;
    try {
      payload = await verseModel.toggleLike({ postId, userId });
    } catch (err) {
      logError({
        traceId,
        where: "likeVersePost.toggleLike",
        req,
        extra: { postId, userId },
        err,
      });
      return sendError(res, traceId, 500, "Failed to toggle like");
    }

    return res.json({ payload, traceId });
  } catch (err) {
    logError({ traceId, where: "likeVersePost.unhandled", req, err });
    return sendError(res, traceId, 500, "Internal server error");
  }
}

export async function resolveVerse(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const { verseName } = req.params;

    if (!verseName) {
      return res.status(400).json({ error: "Missing verseName", traceId });
    }

    try {
      const verseId = await verseModel.resolveVerseIdByName(verseName);
      return res.json({ verseId, traceId });
    } catch (err) {
      logError({
        traceId,
        where: "resolveVerse.resolveVerseIdByName",
        req,
        extra: { verseName },
        err,
      });
      return res.status(404).json({ error: "Verse not found", traceId });
    }
  } catch (err) {
    logError({ traceId, where: "resolveVerse.unhandled", req, err });
    return sendError(res, traceId, 500, "Internal server error");
  }
}

/* WATCHLIST — SAFE STUB */
export async function getWatchlist(req, res) {
  const traceId = getTraceId(req, res);
  return res.json({ entries: [], traceId });
}

/* MESSAGING — SAFE STUB */
export async function getMessages(req, res) {
  const traceId = getTraceId(req, res);
  return res.json({ threads: [], traceId });
}

/* SET rooms array (Discover “Save”) */
export async function setAestheticChatrooms(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const userId = req.user?.id;
    const { rooms } = req.body;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    if (!Array.isArray(rooms)) {
      return res.status(400).json({ error: "rooms must be an array", traceId });
    }

    let subAcc;
    try {
      subAcc = await verseModel.fetchSubAccountUser(userId, AESTHETIC_VERSE_TYPE);
    } catch (err) {
      logError({
        traceId,
        where: "setAestheticChatrooms.fetchSubAccountUser",
        req,
        extra: { userId, verseType: AESTHETIC_VERSE_TYPE },
        err,
      });
      return sendError(res, traceId, 500, "Failed to load aesthetic subaccount");
    }

    if (!subAcc) {
      return res.status(404).json({ error: "No aesthetic subaccount found", traceId });
    }

    const nextRooms = sanitizeRooms(rooms);
    const nextAcc = {
      ...(subAcc.acc_settings || {}),
      chatrooms: nextRooms,
    };

    let updated;
    try {
      updated = await verseModel.updateAccSettingsForUserVerse(
        userId,
        AESTHETIC_VERSE_TYPE,
        nextAcc
      );
    } catch (err) {
      logError({
        traceId,
        where: "setAestheticChatrooms.updateAccSettingsForUserVerse",
        req,
        extra: { userId, verseType: AESTHETIC_VERSE_TYPE, nextRoomsCount: nextRooms.length },
        err,
      });
      return sendError(res, traceId, 500, "Failed to update chatrooms");
    }

    return res.json({ subAcc: updated, traceId });
  } catch (err) {
    logError({ traceId, where: "setAestheticChatrooms.unhandled", req, err });
    return sendError(res, traceId, 500, "Internal server error");
  }
}

/* ADD single room */
export async function addAestheticChatroom(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const userId = req.user?.id;
    const { roomKey } = req.body;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!roomKey) return res.status(400).json({ error: "Missing roomKey", traceId });

    let subAcc;
    try {
      subAcc = await verseModel.fetchSubAccountUser(userId, AESTHETIC_VERSE_TYPE);
    } catch (err) {
      logError({
        traceId,
        where: "addAestheticChatroom.fetchSubAccountUser",
        req,
        extra: { userId, verseType: AESTHETIC_VERSE_TYPE },
        err,
      });
      return sendError(res, traceId, 500, "Failed to load aesthetic subaccount");
    }

    if (!subAcc) return res.status(404).json({ error: "No aesthetic subaccount found", traceId });

    const acc = subAcc.acc_settings || {};
    const current = Array.isArray(acc.chatrooms) ? acc.chatrooms : [];
    const nextRooms = sanitizeRooms([...current, String(roomKey)]);

    const nextAcc = { ...acc, chatrooms: nextRooms };

    let updated;
    try {
      updated = await verseModel.updateAccSettingsForUserVerse(
        userId,
        AESTHETIC_VERSE_TYPE,
        nextAcc
      );
    } catch (err) {
      logError({
        traceId,
        where: "addAestheticChatroom.updateAccSettingsForUserVerse",
        req,
        extra: { userId, roomKey: String(roomKey), nextRoomsCount: nextRooms.length },
        err,
      });
      return sendError(res, traceId, 500, "Failed to add chatroom");
    }

    return res.json({ subAcc: updated, traceId });
  } catch (err) {
    logError({ traceId, where: "addAestheticChatroom.unhandled", req, err });
    return sendError(res, traceId, 500, "Internal server error");
  }
}

/* REMOVE single room (cannot remove global) */
export async function removeAestheticChatroom(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const userId = req.user?.id;
    const { roomKey } = req.body;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!roomKey) return res.status(400).json({ error: "Missing roomKey", traceId });

    let subAcc;
    try {
      subAcc = await verseModel.fetchSubAccountUser(userId, AESTHETIC_VERSE_TYPE);
    } catch (err) {
      logError({
        traceId,
        where: "removeAestheticChatroom.fetchSubAccountUser",
        req,
        extra: { userId, verseType: AESTHETIC_VERSE_TYPE },
        err,
      });
      return sendError(res, traceId, 500, "Failed to load aesthetic subaccount");
    }

    if (!subAcc) return res.status(404).json({ error: "No aesthetic subaccount found", traceId });

    const acc = subAcc.acc_settings || {};
    const current = Array.isArray(acc.chatrooms) ? acc.chatrooms : [];
    const nextRooms = sanitizeRooms(current.filter((r) => r !== roomKey));

    const nextAcc = { ...acc, chatrooms: nextRooms };

    let updated;
    try {
      updated = await verseModel.updateAccSettingsForUserVerse(
        userId,
        AESTHETIC_VERSE_TYPE,
        nextAcc
      );
    } catch (err) {
      logError({
        traceId,
        where: "removeAestheticChatroom.updateAccSettingsForUserVerse",
        req,
        extra: { userId, roomKey: String(roomKey), nextRoomsCount: nextRooms.length },
        err,
      });
      return sendError(res, traceId, 500, "Failed to remove chatroom");
    }

    return res.json({ subAcc: updated, traceId });
  } catch (err) {
    logError({ traceId, where: "removeAestheticChatroom.unhandled", req, err });
    return sendError(res, traceId, 500, "Internal server error");
  }
}

/**
 * GET /verses/dm/threads?verseType=aesthetics
 * Returns true thread list from tables (cache optional)
 */
export async function getDmThreads(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType } = req.query;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    const threadIds = await verseModel.getDmMemberThreadIds({ subAccId: subAcc.id });
    const threads = await verseModel.getDmThreadsByIds({ threadIds, verseType, selfSubAccId: subAcc.id });

    // best-effort cache refresh
    await tryUpdateDmCacheForUser({ userId, verseType, threads });

    return res.json({ threads, subAccId: subAcc.id });
  } catch (err) {
    console.error("[getDmThreads] failed:", err);
    return res.status(500).json({ error: "Failed to load threads" });
  }
}

/**
 * POST /verses/dm/thread
 * body: { verseType, participantSubAccIds: [..], title?, isGroup? }
 */
export async function createDmThread(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, participantSubAccIds, title, isGroup } = req.body;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });

    const me = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!me) return res.status(404).json({ error: "No subaccount found for verseType" });

    const members = uniqBigints([me.id, ...(participantSubAccIds || [])]);
    if (members.length < 2 && !isGroup) {
      return res.status(400).json({ error: "DM requires at least 1 other participant" });
    }

    const thread = await verseModel.createDmThreadRow({
      verseType,
      isGroup: !!isGroup,
      title: title || null,
      createdBySubAccId: me.id,
    });

    await verseModel.addDmMembers({ threadId: thread.id, subAccIds: members });

    // cache refresh for creator (best-effort)
    const myThreadIds = await verseModel.getDmMemberThreadIds({ subAccId: me.id });
    const myThreads = await verseModel.getDmThreadsByIds({ threadIds: myThreadIds, verseType });
    await tryUpdateDmCacheForUser({ userId, verseType, threads: myThreads });

    return res.json({ thread });
  } catch (err) {
    console.error("[createDmThread] failed:", err);
    return res.status(500).json({ error: "Failed to create thread" });
  }
}

/**
 * GET /verses/dm/messages?verseType=aesthetics&threadId=...&limit=50&before=ISO
 */
export async function getDmMessages(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, threadId, limit, before } = req.query;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!threadId) return res.status(400).json({ error: "Missing threadId" });

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    const isMember = await verseModel.isSubAccMemberOfThread({
      threadId,
      subAccId: subAcc.id,
    });

    if (!isMember) return res.status(403).json({ error: "Not a member of this thread" });

    const messages = await verseModel.getDmMessages({
      threadId,
      limit: Math.min(Number(limit || 50), 100),
      before: before || null,
    });

    // return oldest->newest for UI
    return res.json({ messages: messages.slice().reverse() });
  } catch (err) {
    console.error("[getDmMessages] failed:", err);
    return res.status(500).json({ error: "Failed to load messages" });
  }
}

/**
 * POST /verses/dm/message
 * body: { verseType, threadId, content?, mediaUrl?, mediaType?, replyToMessageId? }
 */
export async function sendDmMessage(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, threadId, content, mediaUrl, mediaType, replyToMessageId } = req.body;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!threadId) return res.status(400).json({ error: "Missing threadId" });

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    const isMember = await verseModel.isSubAccMemberOfThread({
      threadId,
      subAccId: subAcc.id,
    });

    if (!isMember) return res.status(403).json({ error: "Not a member of this thread" });

    const trimmed = typeof content === "string" ? content.trim() : "";
    const hasText = !!trimmed;
    const hasMedia = !!mediaUrl;

    if (!hasText && !hasMedia) {
      return res.status(400).json({ error: "Message must include content or media" });
    }

    const msg = await verseModel.insertDmMessage({
      threadId,
      senderSubAccId: subAcc.id,
      content: hasText ? trimmed : null,
      mediaUrl: mediaUrl || null,
      mediaType: mediaType || null,
      replyToMessageId: replyToMessageId || null,
    });

    // denormalize thread sidebar fields
    await verseModel.touchDmThread({
      threadId,
      lastMessageText: hasText ? trimmed.slice(0, 280) : "[media]",
      lastSenderSubAccId: subAcc.id,
    });

    return res.json({ message: msg });
  } catch (err) {
    console.error("[sendDmMessage] failed:", err);
    return res.status(500).json({ error: "Failed to send message" });
  }
}

export async function searchVerseUsers(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, q, limit } = req.query;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });

    const query = String(q || "").trim();
    if (query.length < 1) return res.json({ users: [] });

    const users = await verseModel.searchSubAccounts({
      verseType,
      query,
      limit: Math.min(Number(limit || 8), 20),
      excludeUserId: userId,
    });

    // output sanitization
    const safe = (users || []).map((u) => ({
      id: u.id,
      versetype: u.versetype,
      profiledata: u.profiledata || {},
      followers_count: u.acc_settings?.followers_count ?? 0,
      following_count: u.acc_settings?.following_count ?? 0,
    }));

    return res.json({ users: safe });
  } catch (err) {
    console.error("[searchVerseUsers] failed:", err);
    return res.status(500).json({ error: "Failed to search users" });
  }
}

export async function getVerseUserProfile(req, res) {
  try {
    const userId = req.user?.id;
    const { subAccId } = req.params;
    const { verseType } = req.query;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!subAccId) return res.status(400).json({ error: "Missing subAccId" });

    const me = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!me) return res.status(404).json({ error: "No subaccount found for verseType" });

    const target = await verseModel.fetchSubAccountById({ subAccId });
    if (!target) return res.status(404).json({ error: "User not found" });

    // must be same verseType
    if (target.versetype !== verseType) {
      return res.status(400).json({ error: "User is not in this verseType" });
    }

    const meFollowing = Array.isArray(me.acc_settings?.following)
      ? me.acc_settings.following.map(String)
      : [];

    const isFollowing = meFollowing.includes(String(target.id));

    const dmThreadId = await verseModel.findDirectDmThreadIdBetweenRpc({
      verseType,
      meSubAccId: me.id,
      targetSubAccId: target.id,
    });

    return res.json({
      me: { id: me.id },
      user: {
        id: target.id,
        versetype: target.versetype,
        profiledata: target.profiledata || {},
        acc_settings: {
          followers_count: target.acc_settings?.followers_count ?? 0,
          following_count: target.acc_settings?.following_count ?? 0,
        },
      },
      isFollowing,
      dmThreadId,
    });
  } catch (err) {
    console.error("[getVerseUserProfile] failed:", err);
    return res.status(500).json({ error: "Failed to load profile" });
  }
}

export async function toggleFollowUser(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, targetSubAccId } = req.body;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!targetSubAccId) return res.status(400).json({ error: "Missing targetSubAccId" });

    const me = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!me) return res.status(404).json({ error: "No subaccount found for verseType" });

    const target = await verseModel.fetchSubAccountById({ subAccId: targetSubAccId });
    if (!target) return res.status(404).json({ error: "Target not found" });
    if (String(target.id) === String(me.id)) return res.status(400).json({ error: "Cannot follow yourself" });
    if (target.versetype !== verseType) return res.status(400).json({ error: "Target not in this verseType" });

    const meAcc = me.acc_settings || {};
    const targetAcc = target.acc_settings || {};

    const following = Array.isArray(meAcc.following) ? meAcc.following.map(String) : [];
    const isFollowing = following.includes(String(target.id));

    const nextFollowing = isFollowing
      ? following.filter((x) => x !== String(target.id))
      : [...following, String(target.id)];

    const delta = isFollowing ? -1 : 1;

    const nextMeAcc = {
      ...meAcc,
      following: nextFollowing,
      following_count: Math.max(0, (meAcc.following_count ?? following.length) + delta),
    };

    const nextTargetAcc = {
      ...targetAcc,
      followers_count: Math.max(0, (targetAcc.followers_count ?? 0) + delta),
    };

    const updatedMe = await verseModel.updateAccSettingsForUserVerse(userId, verseType, nextMeAcc);
    const updatedTarget = await verseModel.updateAccSettingsForSubAccId(target.id, nextTargetAcc);

    return res.json({
      isFollowing: !isFollowing,
      me: { id: updatedMe.id, acc_settings: updatedMe.acc_settings },
      user: { id: updatedTarget.id, acc_settings: updatedTarget.acc_settings },
    });
  } catch (err) {
    console.error("[toggleFollowUser] failed:", err);
    return res.status(500).json({ error: "Failed to toggle follow" });
  }
}

export async function getChatMessages(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, channelKey, limit, before } = req.query;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!channelKey) return res.status(400).json({ error: "Missing channelKey" });

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    const messages = await verseModel.getRoomMessages({
      verseType,
      channelKey,
      limit: Math.min(Number(limit || 50), 100),
      before: before || null,
    });

    return res.json({ messages: messages.slice().reverse() });
  } catch (err) {
    console.error("[getChatMessages] failed:", err);
    return res.status(500).json({ error: "Failed to load messages" });
  }
}

export async function sendChatMessage(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, channelKey, content, replyToId } = req.body;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!channelKey) return res.status(400).json({ error: "Missing channelKey" });

    const text = String(content || "").trim();
    if (!text) return res.status(400).json({ error: "Missing content" });

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    const msg = await verseModel.sendRoomMessage({
      verseType,
      channelKey,
      senderSubAccId: subAcc.id,
      content: text,
      replyToId: replyToId || null,
    });

    return res.json({ message: msg });
  } catch (err) {
    console.error("[sendChatMessage] failed:", err);
    return res.status(500).json({ error: "Failed to send message" });
  }
}

export async function heartbeatChatPresence(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, channelKey } = req.body;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!channelKey) return res.status(400).json({ error: "Missing channelKey" });

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    await verseModel.upsertChatPresence({ verseType, channelKey, subAccId: subAcc.id });
    return res.json({ ok: true });
  } catch (err) {
    console.error("[heartbeatChatPresence] failed:", err);
    return res.status(500).json({ error: "Failed to heartbeat presence" });
  }
}

export async function getActiveChatMembers(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, channelKey, windowSec, limit } = req.query;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!channelKey) return res.status(400).json({ error: "Missing channelKey" });

    const rows = await verseModel.getActiveChatMembers({
      verseType,
      channelKey,
      windowSec: Math.min(Math.max(Number(windowSec || 60), 10), 300),
      limit: Math.min(Number(limit || 50), 200),
    });

    const users = rows.map((u) => ({
      id: u.id,
      versetype: u.versetype,
      profiledata: u.profiledata || {},
      lastSeenAt: u.last_seen_at,
    }));

    return res.json({ users });
  } catch (err) {
    console.error("[getActiveChatMembers] failed:", err);
    return res.status(500).json({ error: "Failed to load active members" });
  }
}

export async function getFeed(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, aestheticId, limit = 60 } = req.query;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    const posts = await verseModel.getVersePostsForSubaccount(userId, subAcc.id);

    // ensure features exist (MVP: compute on demand)
    const postIds = posts.map((p) => p.id);
    const existing = await verseModel.getFeedPostFeatures(postIds, verseType);
    const byPostId = new Map(existing.map((r) => [String(r.post_id), r]));

    for (const p of posts) {
      const key = String(p.id);
      if (byPostId.has(key)) continue;

      const vec = computeAestheticVec(p);
      const tops = topAesthetics(vec, 3);
      const row = await verseModel.upsertFeedPostFeatures({
        postId: p.id,
        verseType,
        aestheticVec: vec,
        topAesthetics: tops,
      });
      byPostId.set(key, row);
    }

    const profile = await verseModel.getFeedUserProfile(subAcc.id, verseType);
    const tasteVec = profile?.taste_vec || emptyVec();

    // filter by aesthetic if requested (from DiscoveryBlock)
    let candidates = posts.map((p) => {
      const feat = byPostId.get(String(p.id));
      const vec = feat?.aesthetic_vec || emptyVec();
      return { post: p, vec, feat };
    });

    if (aestheticId) {
      candidates = candidates.filter((x) => Number(x.vec?.[aestheticId] || 0) > 0.05);
    }

    // score
    const now = Date.now();
    const scored = candidates.map(({ post, vec, feat }) => {
      const createdAt = new Date(post.created_at || post.createdAt || now).getTime();
      const ageHrs = Math.max(0, (now - createdAt) / 36e5);
      const recency = Math.exp(-ageHrs / 48); // ~2 day half-life-ish

      const likeCount = Number(post.like_count || post.likes_count || 0);
      const pop = Math.log(1 + likeCount) / 5;

      const sim = dot(normalizeVec(vec), normalizeVec(tasteVec));

      // explore: small randomness so you don’t lock in too hard
      const explore = Math.random() * 0.03;

      const score = (0.58 * sim) + (0.25 * recency) + (0.14 * pop) + explore;

      return { post, vec, feat, score };
    });

    scored.sort((a, b) => b.score - a.score);

    const items = scored.slice(0, Number(limit)).map(({ post, vec, feat }) => ({
      id: post.id,
      type: "pin",
      caption: post.tweet || post.caption || "",
      image: post.media_url || post.image || post.media || null,
      userHandle: post.user_handle || post.userHandle || post.username || "user",
      userId: post.user_id || post.userId || null,
      aestheticId: (feat?.top_aesthetics?.[0]) || topAesthetics(vec, 1)[0] || null,
      aestheticVec: vec,
      createdAt: post.created_at || null,
      likeCount: Number(post.like_count || 0),
    }));

    return res.json({ items });
  } catch (err) {
    console.error("[getFeed] failed:", err);
    return res.status(500).json({ error: "Failed to fetch feed" });
  }
}

export async function logFeedEvent(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, postId, eventType, sessionId, weight, meta } = req.body;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!postId) return res.status(400).json({ error: "Missing postId" });
    if (!eventType) return res.status(400).json({ error: "Missing eventType" });

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    // event log
    await verseModel.insertFeedEvent({
      subAccId: subAcc.id,
      verseType,
      postId,
      sessionId,
      eventType,
      weight,
      meta,
    });

    // update taste
    const feats = await verseModel.getFeedPostFeatures([postId], verseType);
    const postVec = feats?.[0]?.aesthetic_vec || emptyVec();

    const profile = await verseModel.getFeedUserProfile(subAcc.id, verseType);
    const oldTaste = profile?.taste_vec || emptyVec();

    const alpha = eventAlpha(eventType, weight);
    const nextTaste = blendTaste(oldTaste, postVec, alpha);

    await verseModel.upsertFeedUserProfile({
      subAccId: subAcc.id,
      verseType,
      tasteVec: nextTaste,
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error("[logFeedEvent] failed:", err);
    return res.status(500).json({ error: "Failed to log event" });
  }
}

export async function getFeedItem(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, postId, relatedLimit = 24 } = req.query;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!postId) return res.status(400).json({ error: "Missing postId" });

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    // pull posts list (MVP). Later: add a model function "getPostById".
    const posts = await verseModel.getVersePostsForSubaccount(userId, subAcc.id);
    const post = posts.find((p) => String(p.id) === String(postId));
    if (!post) return res.status(404).json({ error: "Post not found" });

    const feats = await verseModel.getFeedPostFeatures([postId], verseType);
    const vec = feats?.[0]?.aesthetic_vec || computeAestheticVec(post);
    const tops = topAesthetics(vec, 3);

    const breakdown = {
      topAesthetics: tops,
      text:
        `Vibe read: ${tops.join(" • ")}.\n` +
        `This post leans ${Math.round((Number(vec[tops[0]] || 0) * 100))}% into ${tops[0]}.`,
    };

    // related by similarity
    const allFeats = await verseModel.getFeedPostFeatures(posts.map((p) => p.id), verseType);
    const featMap = new Map(allFeats.map((r) => [String(r.post_id), r.aesthetic_vec]));

    const related = posts
      .filter((p) => String(p.id) !== String(postId))
      .map((p) => {
        const pv = featMap.get(String(p.id)) || computeAestheticVec(p);
        return { p, s: dot(normalizeVec(vec), normalizeVec(pv)) };
      })
      .sort((a, b) => b.s - a.s)
      .slice(0, Number(relatedLimit))
      .map(({ p }) => ({
        id: p.id,
        caption: p.tweet || "",
        image: p.media_url || null,
        userHandle: p.user_handle || "user",
      }));

    return res.json({
      item: {
        id: post.id,
        caption: post.tweet || "",
        image: post.media_url || null,
        userHandle: post.user_handle || "user",
        createdAt: post.created_at || null,
        likeCount: Number(post.like_count || 0),
      },
      breakdown,
      related,
    });
  } catch (err) {
    console.error("[getFeedItem] failed:", err);
    return res.status(500).json({ error: "Failed to fetch item" });
  }
}





