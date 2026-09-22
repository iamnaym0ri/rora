// =====================================================================
// Outreach drafts — routes (Track A / A2a, R4 + R7)
// =====================================================================
//
//   GET  /verses/draft-preview/:token            public, read-only preview
//   GET  /verses/outreach-drafts/capability      operator: may this user make drafts?
//   GET  /verses/outreach-drafts                 operator: the drafts panel list
//   POST /verses/outreach-drafts/:draftId/discard operator: discard one draft
//
// FLAG OFF: every handler calls `next()` before doing anything, so each path
// falls through to whatever answered it before this router existed. A caller
// who is not an allowlisted operator is treated the same way on the operator
// routes — indistinguishable from a path that does not exist.
//
// THE TOKEN ROUTE grants read-only viewing of ONE draft and nothing else: no
// membership, no join, no write, no session. Identity is ignored — an operator
// or any signed-in user sees exactly what a signed-out recipient sees.
// Status AND expiry are enforced at read time (`isDraftPreviewReadable`), so a
// delayed cleanup job can never extend access.
//
// NEVER LOG THE RAW TOKEN. This router never passes the token, the request URL
// or `req.originalUrl` to a logger. The request logger (pino-http) serializes
// only `req.route.path` — the pattern `/draft-preview/:token` — and this
// handler deliberately avoids `verseService.logError`, which records
// `req.originalUrl` and would carry the token in the path.

import express from "express";

import optionalAuth from "../../middlewares/optionalAuth.js";
import requireAuth from "../../middlewares/requireAuth.js";
import { logger } from "../../shared/logger.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { declareRoute } from "../configCore/routeCapabilityRegistry.js";
import { containmentFor } from "../../verseSupportArch/verseContainmentGate.js";
import { ACCESS_CLASS, blockStatesFor } from "../../verseSupportArch/verseAccessRegistry.js";
import { canManageOutreachDrafts, outreachDraftsEnabled } from "./outreachDraftFlags.js";
import { outreachDraftService } from "./outreachDraftServiceInstance.js";
import { buildDraftPreviewPayload } from "./outreachDraftPreviewPayload.js";

export const DRAFT_PREVIEW_PATH = "/draft-preview/:token";
export const OUTREACH_DRAFTS_PATH = "/outreach-drafts";

declareRoute({ method: "GET", path: DRAFT_PREVIEW_PATH, classification: "public" });
declareRoute({ method: "GET", path: `${OUTREACH_DRAFTS_PATH}/capability`, classification: "auth_only" });
declareRoute({ method: "GET", path: OUTREACH_DRAFTS_PATH, classification: "auth_only" });
declareRoute({ method: "POST", path: `${OUTREACH_DRAFTS_PATH}/:draftId/discard`, classification: "auth_only" });

// 60 reads per minute per IP (brief A2a R4).
const PREVIEW_WINDOW_SECONDS = 60;
const PREVIEW_LIMIT_PER_WINDOW = 60;

// The one answer for every unreadable token — invalid, unknown, expired,
// discarded, claimed or contained look identical from outside.
const UNAVAILABLE_BODY = Object.freeze({
  ok: false,
  code: "preview_unavailable",
  error: "This preview is no longer available.",
});

export function setDraftPreviewHeaders(res) {
  res.set("Cache-Control", "private, no-store");
  res.set("CDN-Cache-Control", "no-store");
  res.set("Surrogate-Control", "no-store");
  res.set("X-Robots-Tag", "noindex, nofollow");
  // The recipient's URL carries the token; nothing this response leads to
  // should repeat it in a Referer.
  res.set("Referrer-Policy", "no-referrer");
}

function whenEnabled(handler) {
  return (req, res, next) => (outreachDraftsEnabled() ? handler(req, res, next) : next());
}

function operatorOnly(handler) {
  return (req, res, next) => (canManageOutreachDrafts(req.user?.id) ? handler(req, res, next) : next());
}

async function previewRateLimit(req, res, next) {
  const { allowed } = await rateLimitKeyed({
    key: `vdraftp:${req.ip || "unknown"}`,
    windowSec: PREVIEW_WINDOW_SECONDS,
    limit: PREVIEW_LIMIT_PER_WINDOW,
  });
  if (!allowed) {
    setDraftPreviewHeaders(res);
    return res.status(429).json({ ok: false, code: "rate_limited", error: "Too many requests. Try again shortly." });
  }
  return next();
}

/**
 * The token read, as a function of its dependencies so the contract tests can
 * drive it without a database. Returns `{ status, body }`; never throws.
 */
export function makeDraftPreviewHandler({
  resolvePreview,
  buildPayload,
  isContained,
  log = logger,
}) {
  return async function draftPreviewHandler(req, res) {
    setDraftPreviewHeaders(res);
    const token = String(req.params?.token || "");
    try {
      const resolved = await resolvePreview({ token });
      if (!resolved.ok) {
        // The reason is a closed vocabulary; the token is never logged.
        log.info({ reason: resolved.reason, where: "outreachDrafts.preview" }, "Draft preview unavailable");
        return res.status(404).json(UNAVAILABLE_BODY);
      }
      if (await isContained(resolved.verse.verse_id)) {
        log.info({ draftId: resolved.draft.id, where: "outreachDrafts.preview" }, "Draft preview withheld by containment");
        return res.status(404).json(UNAVAILABLE_BODY);
      }
      const payload = await buildPayload({ draft: resolved.draft, verse: resolved.verse });
      return res.status(200).json({ ok: true, ...payload });
    } catch (err) {
      log.error({ err, where: "outreachDrafts.preview" }, "Draft preview failed");
      return res.status(500).json({ ok: false, code: "preview_failed", error: "This preview could not be loaded." });
    }
  };
}

async function draftVerseContained(verseId) {
  const containment = await containmentFor(verseId);
  return Boolean(containment?.contained && blockStatesFor(ACCESS_CLASS.PREVIEW).includes(containment.state));
}

const draftPreviewHandler = makeDraftPreviewHandler({
  resolvePreview: (input) => outreachDraftService.resolvePreview(input),
  buildPayload: (input) => buildDraftPreviewPayload(input),
  isContained: draftVerseContained,
});

const router = express.Router();

router.get(
  DRAFT_PREVIEW_PATH,
  whenEnabled(previewRateLimit),
  whenEnabled(optionalAuth),
  whenEnabled(draftPreviewHandler),
);

router.get(
  `${OUTREACH_DRAFTS_PATH}/capability`,
  whenEnabled(requireAuth),
  whenEnabled(operatorOnly(async (_req, res) => {
    res.set("Cache-Control", "private, no-store");
    return res.json({ ok: true, enabled: true });
  })),
);

router.get(
  OUTREACH_DRAFTS_PATH,
  whenEnabled(requireAuth),
  whenEnabled(operatorOnly(async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    try {
      const drafts = await outreachDraftService.listForOperator({ operatorUserId: req.user.id });
      return res.json({ ok: true, drafts });
    } catch (err) {
      logger.error({ err, where: "outreachDrafts.list" }, "Outreach draft list failed");
      return res.status(500).json({ ok: false, code: "outreach_drafts_unavailable", error: "Drafts could not be loaded." });
    }
  })),
);

router.post(
  `${OUTREACH_DRAFTS_PATH}/:draftId/discard`,
  whenEnabled(requireAuth),
  whenEnabled(operatorOnly(async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    try {
      const result = await outreachDraftService.discardDraft({
        draftId: req.params.draftId,
        operatorUserId: req.user.id,
      });
      if (!result.ok) {
        return res.status(result.httpStatus || 400).json({ ok: false, code: result.code, error: "This draft could not be discarded." });
      }
      logger.info({
        draftId: result.draft.id,
        changed: result.changed,
        verseClosed: result.closure?.ok === true || result.closure?.alreadyClosed === true,
        where: "outreachDrafts.discard",
      }, "Outreach draft discarded");
      return res.json({ ok: true, changed: result.changed, draft: result.draft });
    } catch (err) {
      logger.error({ err, where: "outreachDrafts.discard" }, "Outreach draft discard failed");
      return res.status(500).json({ ok: false, code: "outreach_draft_discard_failed", error: "This draft could not be discarded." });
    }
  })),
);

export default router;
