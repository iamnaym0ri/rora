import * as verseModel from "./verseModel.js";
import { createSubaccount } from "../shared/middleman.js";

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
        userId: user.id,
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