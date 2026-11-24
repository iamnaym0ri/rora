/**
 * GET/POST /rora/main/verse-create/ai-consent (2.2.19z, owner 23 Nov, #2679):
 * the AI setup sheet's consent, per account. Rules and storage:
 * contracts/aiSetupConsent.js. The account is the session's user, never a
 * body field; the write goes through updateSettingsDocument, so a concurrent
 * settings save is never lost.
 */
import { logger } from "../../shared/logger.js";
import { getSettingsRow, updateSettingsDocument } from "../models/settingsModel.js";
import { applyAiSetupConsent, readAiSetupConsent } from "../contracts/aiSetupConsent.js";

const UNAVAILABLE = Object.freeze({ code: "ai_consent_unavailable", message: "Try again shortly." });

const accountOf = (req) => {
  const id = Number(req.user?.id ?? req.session?.user?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

export function createAiSetupConsentHandlers({ read = getSettingsRow, update = updateSettingsDocument, now = () => new Date() } = {}) {
  async function getAiSetupConsent(req, res) {
    const userId = accountOf(req);
    if (!userId) return res.status(401).json({ message: "Unauthorized" });
    res.set("Cache-Control", "private, no-store");
    try {
      const row = await read(userId);
      return res.status(200).json(readAiSetupConsent(row?.settings));
    } catch (err) {
      logger.error({ err, context: "aiSetupConsent.read" }, "AI setup consent read failed");
      return res.status(503).json(UNAVAILABLE);
    }
  }

  async function recordAiSetupConsent(req, res) {
    const userId = accountOf(req);
    if (!userId) return res.status(401).json({ message: "Unauthorized" });
    res.set("Cache-Control", "private, no-store");
    try {
      const copyVersion = req.body.copyVersion;
      const stamp = now().toISOString();
      const saved = await update(userId, (settings) => applyAiSetupConsent(settings, copyVersion, stamp));
      const { consentedAt } = readAiSetupConsent(saved?.settings);
      if (!consentedAt) throw new Error("consent not stored");
      return res.status(200).json({ consented: true, consentedAt });
    } catch (err) {
      logger.error({ err, context: "aiSetupConsent.record" }, "AI setup consent write failed");
      return res.status(503).json(UNAVAILABLE);
    }
  }

  return { getAiSetupConsent, recordAiSetupConsent };
}

export const { getAiSetupConsent, recordAiSetupConsent } = createAiSetupConsentHandlers();
