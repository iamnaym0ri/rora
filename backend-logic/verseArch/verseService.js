import * as verseModel from "./verseModel.js";
import { createSubaccount } from "../shared/middleman.js";

const AESTHETIC_VERSE_TYPE = "aesthetics";
const GLOBAL_ROOM_KEY = "aesthetic-global";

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

//default checks
async function ensureAestheticChatroomsInitialized(userId) {
  let subAcc = await verseModel.fetchSubAccountUser(userId, AESTHETIC_VERSE_TYPE);
  if (!subAcc) return null;

  const acc = subAcc.acc_settings || {};
  const current = Array.isArray(acc.chatrooms) ? acc.chatrooms : null;

  if (!current) {
    const nextAcc = { ...acc, chatrooms: [GLOBAL_ROOM_KEY] };
    subAcc = await verseModel.updateAccSettingsForUserVerse(userId, AESTHETIC_VERSE_TYPE, nextAcc);
  }

  return subAcc;
}

export async function verse(req, res) {
  const user = req.user;
  const { verseId } = req.params;
  const { verseName } = req.body; // verseType

  const verseType = verseName;

  if (!verseId || !verseType) {
    return res.status(400).json({ error: "Missing verseId or verseName" });
  }

  // 1️⃣ Check sub-account
  let subAcc = await verseModel.fetchSubAccountUser(user.id, verseType);

  if (!subAcc) {
    try {
      const shellResponse = await createSubaccount({
        user: user,
        verseType
      });

      if (!shellResponse?.succesful) {
        return res.status(500).json({ error: "Subaccount creation failed" });
      }

      subAcc = await verseModel.fetchSubAccountUser(user.id, verseType);
      if (!subAcc) {
        return res.status(500).json({ error: "Subaccount created but not found" });
      }
    } catch (err) {
      console.error("createSubaccount failed:", err);
      return res.status(500).json({ error: "createSubaccount threw an error" });
    }
  }

  if (verseType === AESTHETIC_VERSE_TYPE) {
    subAcc = await ensureAestheticChatroomsInitialized(user.id) || subAcc;
  }

  // 2️⃣ Fetch verse payload by ID (UNCHANGED)
  const versePayload = await verseModel.fetchVersePayload(verseId);

  return res.status(200).json({
    message: "Verse Payload Acquired!",
    subAcc,
    verse: versePayload
  });
}

export async function getVersePosts(req, res) {
  const userId = req.user.id;
  const { verseId, verseType } = req.query;

  if (!verseId || !verseType) {
    return res.json({ posts: [] , message: "Missing verseId or verseType" });
  }

  // 1️⃣ Get user’s subaccount for this verse
  const subAcc = await verseModel.fetchSubAccountUser(
    userId,
    verseType
  );

  if (!subAcc) {
    return res.json({ posts: [], message: "No subaccount for this verse!" });
  }

  // 2️⃣ Fetch verse-scoped posts via RPC
  const posts = await verseModel.getVersePostsForSubaccount(
    userId,
    subAcc.id
  );

  return res.json({ posts });
}

export async function likeVersePost(req, res) {
  const userId = req.user.id;
  const { postId } = req.params;

  const payload = await verseModel.toggleLike({ postId, userId });
  return res.json({ payload });
}

export async function resolveVerse(req, res) {
  const { verseName } = req.params;

  if (!verseName) {
    return res.status(400).json({ error: "Missing verseName" });
  }

  try {
    const verseId = await verseModel.resolveVerseIdByName(verseName);
    return res.json({ verseId });
  } catch (err) {
    return res.status(404).json({ error: "Verse not found" });
  }
}

/* WATCHLIST — SAFE STUB */
export async function getWatchlist(req, res) {
  return res.json({ entries: [] });
}

/* MESSAGING — SAFE STUB */
export async function getMessages(req, res) {
  return res.json({ threads: [] });
}

/* SET rooms, array, (Discover “Save”) */
export async function setAestheticChatrooms(req, res) {
  const userId = req.user.id;
  const { rooms } = req.body;

  if (!Array.isArray(rooms)) {
    return res.status(400).json({ error: "rooms must be an array" });
  }

  // ensure subacc exists + defaults
  let subAcc = await verseModel.fetchSubAccountUser(userId, AESTHETIC_VERSE_TYPE);
  if (!subAcc) return res.status(404).json({ error: "No aesthetic subaccount found" });

  const nextRooms = ensureGlobal(rooms);

  const nextAcc = {
    ...(subAcc.acc_settings || {}),
    chatrooms: nextRooms,
  };

  const updated = await verseModel.updateAccSettingsForUserVerse(
    userId,
    AESTHETIC_VERSE_TYPE,
    nextAcc
  );

  return res.json({ subAcc: updated });
}

/* ADD single room */
export async function addAestheticChatroom(req, res) {
  const userId = req.user.id;
  const { roomKey } = req.body;

  if (!roomKey) return res.status(400).json({ error: "Missing roomKey" });

  let subAcc = await verseModel.fetchSubAccountUser(userId, AESTHETIC_VERSE_TYPE);
  if (!subAcc) return res.status(404).json({ error: "No aesthetic subaccount found" });

  const acc = subAcc.acc_settings || {};
  const current = Array.isArray(acc.chatrooms) ? acc.chatrooms : [];
  const nextRooms = ensureGlobal([...current, String(roomKey)]);

  const nextAcc = { ...acc, chatrooms: nextRooms };

  const updated = await verseModel.updateAccSettingsForUserVerse(
    userId,
    AESTHETIC_VERSE_TYPE,
    nextAcc
  );

  return res.json({ subAcc: updated });
}

/* REMOVE single room (cannot remove global) */
export async function removeAestheticChatroom(req, res) {
  const userId = req.user.id;
  const { roomKey } = req.body;

  if (!roomKey) return res.status(400).json({ error: "Missing roomKey" });
  if (roomKey === GLOBAL_ROOM_KEY) {
    return res.status(400).json({ error: "Cannot remove global room" });
  }

  let subAcc = await verseModel.fetchSubAccountUser(userId, AESTHETIC_VERSE_TYPE);
  if (!subAcc) return res.status(404).json({ error: "No aesthetic subaccount found" });

  const acc = subAcc.acc_settings || {};
  const current = Array.isArray(acc.chatrooms) ? acc.chatrooms : [];
  const nextRooms = ensureGlobal(current.filter((r) => r !== roomKey));

  const nextAcc = { ...acc, chatrooms: nextRooms };

  const updated = await verseModel.updateAccSettingsForUserVerse(
    userId,
    AESTHETIC_VERSE_TYPE,
    nextAcc
  );

  return res.json({ subAcc: updated });
}