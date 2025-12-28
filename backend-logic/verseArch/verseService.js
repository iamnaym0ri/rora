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
