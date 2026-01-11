import * as verseModel from "./verseModel.js";
import { createSubaccount } from "../shared/middleman.js";

const AESTHETIC_VERSE_TYPE = "aesthetics";
const GLOBAL_ROOM_KEY = "aesthetic-global";

/* ----------------------------- small utilities ---------------------------- */

function uniqStrings(arr) {
  return Array.from(
    new Set(
      (arr || [])
        .map((x) => String(x ?? "").trim())
        .filter(Boolean)
    )
  );
}

function ensureGlobal(rooms) {
  const list = uniqStrings(rooms);
  if (!list.includes(GLOBAL_ROOM_KEY)) list.unshift(GLOBAL_ROOM_KEY);
  return list;
}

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

async function ensureAestheticChatroomsInitialized(userId, traceId, reqForLog) {
  try {
    let subAcc = await verseModel.fetchSubAccountUser(userId, AESTHETIC_VERSE_TYPE);
    if (!subAcc) return null;

    const acc = subAcc.acc_settings || {};
    const current = Array.isArray(acc.chatrooms) ? acc.chatrooms : null;

    if (!current) {
      const nextAcc = { ...acc, chatrooms: [GLOBAL_ROOM_KEY] };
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

    const nextRooms = ensureGlobal(rooms);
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
    const nextRooms = ensureGlobal([...current, String(roomKey)]);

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

    if (roomKey === GLOBAL_ROOM_KEY) {
      return res.status(400).json({ error: "Cannot remove global room", traceId });
    }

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
    const nextRooms = ensureGlobal(current.filter((r) => r !== roomKey));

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
