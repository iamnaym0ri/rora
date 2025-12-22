import * as verseModel from "./verseModel.js";
import { createSubaccount } from "../shared/middleman.js";

export async function verse(req, res) {
  console.log("verse route hit!!");
  const { user, verseId, verseName } = req.body;

  const verseType = verseName;

  if (!user || !verseId) {
    return res.status(400).json({ error: "Missing userId or verseId" });
  }

  const check = await verseModel.fetchSubAccountuser(user.id, verseName);

  let shellResponse = null;

  if (check) {
    console.log(`✅ User Sub Account Exists:`, check);
  } else {
    console.log("Calling createSubaccount...");

    try {
      shellResponse = await createSubaccount({ user, verseType });
      console.log("✅ Sub Account Creation Succesful!");
      console.log("createSubaccount returned:", shellResponse);

      if (!shellResponse.succesful) {
        return res.status(500).json({
          error: "Sub Account Creation failed! Rora Arch response unsuccessful!",
        });
      }
    } catch (err) {
      console.error("❌ createSubaccount failed:", err);
      return res.status(500).json({ error: "createSubaccount threw an error" });
    }
  }

  const versePayload = await verseModel.fetchVersePayload(verseId);
  const userSubAcc = await verseModel.fetchSubAccountuser(user.id);

  console.log("versePayload:", versePayload);
  console.log("userSubAcc:", userSubAcc);

  return res.status(200).json({
    message: "Verse Payload Acquired!",
    subAcc: userSubAcc,
    verse: versePayload,
  });
}
