/**
 * The founding marker's operator routes (Track A / A2c, R1).
 *
 * Two routes, both operator-only, both inert with `RORA_FOUNDING_ENABLED` off:
 *
 *   GET  /verses/founding            — the founding fleet, newest first
 *   POST /verses/:verseId/founding   — set or clear one Verse's marker
 *
 * The marker is display only. Setting it grants the Verse, its owner and its
 * members exactly nothing: no capability, no role, no API access, no
 * entitlement. Nothing in the codebase reads `founding_at` to decide what
 * anyone may do, and the service API in P3 grants Verses explicitly rather
 * than by marker.
 *
 * GATING. Both gates are required and both are server-side: the flag, and
 * A2a's operator allowlist (`RORA_OUTREACH_OPERATOR_USER_IDS`), reused rather
 * than duplicated. When either is off every wrapper calls `next()`, so the
 * paths are indistinguishable from routes that do not exist — the same
 * posture as the outreach routes.
 */
import express from "express";

import requireAuth from "../../middlewares/requireAuth.js";
import { logger } from "../../shared/logger.js";
import { declareRoute } from "../configCore/routeCapabilityRegistry.js";
import { canManageFounding, foundingEnabled } from "./foundingFlags.js";
import { foundingModel } from "./foundingModel.js";

const router = express.Router();

export const FOUNDING_PATH = "/founding";
export const VERSE_FOUNDING_PATH = "/:verseId/founding";

declareRoute({ method: "GET", path: FOUNDING_PATH, classification: "auth_only" });
declareRoute({ method: "POST", path: VERSE_FOUNDING_PATH, classification: "auth_only" });

function whenEnabled(handler) {
  return (req, res, next) => (foundingEnabled() ? handler(req, res, next) : next());
}

function operatorOnly(handler) {
  return (req, res, next) => (canManageFounding(req.user?.id) ? handler(req, res, next) : next());
}

function readVerseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

router.get(
  FOUNDING_PATH,
  whenEnabled(requireAuth),
  whenEnabled(operatorOnly(async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    try {
      const verses = await foundingModel.listFoundingVerses({ limit: 100 });
      return res.json({
        ok: true,
        verses: verses.map((verse) => ({
          verseId: verse.verse_id,
          slug: verse.slug,
          ownerUserId: verse.owner_user_id,
          foundingAt: verse.founding_at,
        })),
      });
    } catch (error) {
      logger.error({ err: error, where: "founding.list" }, "Could not read the founding fleet");
      return res.status(500).json({ ok: false, code: "founding_unavailable", error: "The founding fleet could not be read." });
    }
  })),
);

router.post(
  VERSE_FOUNDING_PATH,
  whenEnabled(requireAuth),
  whenEnabled(operatorOnly(async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    const verseId = readVerseId(req.params.verseId);
    if (!verseId) {
      return res.status(400).json({ ok: false, code: "invalid_verse", error: "That is not a Verse id." });
    }
    // `founding: false` clears the marker; anything else sets it. The date is
    // the server's, never the caller's, so a marker cannot be backdated.
    const founding = req.body?.founding !== false;
    try {
      const updated = await foundingModel.setFoundingAt({
        verseId,
        at: founding ? new Date().toISOString() : null,
      });
      if (!updated) {
        return res.status(404).json({ ok: false, code: "verse_not_found", error: "That Verse could not be found." });
      }
      logger.info({ verseId, founding, operatorUserId: req.user?.id, where: "founding.set" },
        founding ? "Verse marked as founding" : "Founding marker cleared");
      return res.json({
        ok: true,
        verse: { verseId: updated.verse_id, slug: updated.slug, foundingAt: updated.founding_at },
      });
    } catch (error) {
      logger.error({ err: error, verseId, where: "founding.set" }, "Could not set the founding marker");
      return res.status(500).json({ ok: false, code: "founding_write_failed", error: "The marker could not be changed." });
    }
  })),
);

export default router;
