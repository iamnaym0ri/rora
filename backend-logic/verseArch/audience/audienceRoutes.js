/**
 * The audience service API (Track A / A2c, R8).
 *
 *   GET /internal/audience/verses/health            aggregates for the fleet
 *   GET /internal/audience/verses/:verseId/feedback that Verse's requests
 *
 * BOTH ARE PURE READS. No product state is written by either: no refresh, no
 * prune, no viewed-marking. The single write anywhere in this interface is the
 * token's own `last_used_at`, which lives on the token registry, is detached,
 * and cannot fail a read (`audienceAuth.js`).
 *
 * AGGREGATES ONLY. The health endpoint returns counts, rates, states and
 * coverage. It never returns a member list, a member id, a timeline or a
 * message. The feedback endpoint returns what the submitter wrote and its
 * status, and never a staff note, a moderation record or the reporter's
 * identity.
 *
 * FLAG OFF MEANS GONE. Every handler is wrapped so that with
 * RORA_AUDIENCE_API_ENABLED off it calls `next()`, and the path answers as it
 * did before this router existed.
 *
 * MOUNTED BEFORE THE COOKIE AND SESSION STACK (`server.js`), beside the
 * observer and connector routers, so a browser session is never consulted and
 * no CSRF assumption applies to it — without weakening CSRF for anything else.
 */
import express from "express";

import { logger } from "../../shared/logger.js";
import { countOpenForVerse } from "../../moderationArch/feedback/feedbackService.js";
import { foundingAtFor } from "../founding/foundingProjection.js";
import { outreachOperatorIds } from "../outreach/outreachDraftFlags.js";
import { verseHealthService } from "../health/verseHealthService.js";
import { AUDIENCE_SCOPE } from "./audienceTokenContract.js";
import { audienceApiEnabled } from "./audienceApiFlags.js";
import { requireAudienceScope } from "./audienceAuth.js";
import { audienceTokenModel } from "./audienceTokenModel.js";

const router = express.Router();

export const HEALTH_PATH = "/verses/health";
export const FEEDBACK_PATH = "/verses/:verseId/feedback";

const HEALTH_PAGE_DEFAULT = 10;
const HEALTH_PAGE_MAX = 25;
const FEEDBACK_PAGE_DEFAULT = 50;
const FEEDBACK_PAGE_MAX = 200;

function whenEnabled(handler) {
  return (req, res, next) => (audienceApiEnabled() ? handler(req, res, next) : next());
}

function readLimit(value, fallback, max) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) return fallback;
  return Math.min(n, max);
}

/**
 * The health listing. Cursor is the last verse id of the previous page, so a
 * fleet is walked in stable order without offsets.
 */
router.get(
  HEALTH_PATH,
  whenEnabled(requireAudienceScope(AUDIENCE_SCOPE.METRICS_READ)),
  whenEnabled(async (req, res) => {
    const { verseIds, tokenId } = req.audience;
    const limit = readLimit(req.query.limit, HEALTH_PAGE_DEFAULT, HEALTH_PAGE_MAX);
    const after = Number(req.query.after) || 0;

    const page = verseIds.filter((id) => id > after).sort((a, b) => a - b).slice(0, limit);
    if (!page.length) {
      return res.json({ ok: true, verses: [], nextCursor: null, fleetSize: verseIds.length });
    }

    try {
      const rows = await audienceTokenModel.fetchVerses(page);
      const operatorIds = [...outreachOperatorIds()];
      const verses = [];
      for (const verse of rows) {
        const health = await verseHealthService.verseHealth({
          verseId: verse.verse_id,
          ownerUserId: verse.owner_user_id,
          operatorUserIds: operatorIds,
          countOpenRequests: countOpenForVerse,
        });
        verses.push({
          verseId: verse.verse_id,
          slug: verse.slug,
          status: verse.status,
          // Display metadata. It grants this token nothing: the Verse is here
          // because it was granted, never because it is founding.
          foundingAt: foundingAtFor(verse),
          recipes: health.recipes,
          asOf: health.asOf,
          window: health.window,
          definitionVersion: health.definitionVersion,
          metrics: health.metrics,
        });
      }
      const last = page[page.length - 1];
      const more = verseIds.some((id) => id > last);
      return res.json({
        ok: true,
        verses,
        nextCursor: more ? String(last) : null,
        fleetSize: verseIds.length,
      });
    } catch (error) {
      logger.error({ err: error, tokenId, where: "audience.health" }, "Audience health read failed");
      return res.status(500).json({ ok: false, code: "health_unavailable", error: "Unavailable." });
    }
  }),
);

/**
 * One Verse's feedback. The Verse must be in this token's fleet; anything else
 * answers 404, so a token cannot probe which Verses exist.
 */
router.get(
  FEEDBACK_PATH,
  whenEnabled(requireAudienceScope(AUDIENCE_SCOPE.FEEDBACK_READ)),
  whenEnabled(async (req, res) => {
    const { verseIds, tokenId } = req.audience;
    const verseId = Number(req.params.verseId);
    if (!Number.isInteger(verseId) || !verseIds.includes(verseId)) {
      return res.status(404).json({ ok: false, code: "verse_not_found", error: "No such Verse for this token." });
    }
    const limit = readLimit(req.query.limit, FEEDBACK_PAGE_DEFAULT, FEEDBACK_PAGE_MAX);
    const before = typeof req.query.before === "string" ? req.query.before : null;

    try {
      const rows = await audienceTokenModel.listVerseFeedback({
        verseId, limit: limit + 1, beforeCreatedAt: before,
      });
      const page = rows.slice(0, limit);
      // Shaped explicitly rather than spread: a column added to the table
      // later must not start appearing here on its own.
      const items = page.map((row) => ({
        submissionId: row.id,
        verseId: row.verse_id,
        category: row.category,
        status: row.status,
        subject: row.subject,
        body: row.body,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
      return res.json({
        ok: true,
        items,
        nextCursor: rows.length > limit ? page[page.length - 1]?.created_at || null : null,
      });
    } catch (error) {
      logger.error({ err: error, tokenId, verseId, where: "audience.feedback" }, "Audience feedback read failed");
      return res.status(500).json({ ok: false, code: "feedback_unavailable", error: "Unavailable." });
    }
  }),
);

export default router;
