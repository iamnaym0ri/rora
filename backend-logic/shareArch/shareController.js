/**
 * Share Controller — Public Share Backend Routes
 *
 * Two surfaces are exposed by this module:
 *
 *   1. Public share entry route (mounted at root)
 *      GET /s/:type/:id{/:slug}   (slug segment is optional)
 *        - Bot/crawler UA  → serve OG metadata HTML (Phase S5).
 *        - Human UA        → 302 to the SPA frontend public landing page.
 *      Both branches first resolve the share so we never advertise links
 *      to non-shareable objects.
 *
 *   2. Share JSON API (mounted under /api/share)
 *      GET  /api/share/resolve/:type/:id   → public payload (S3 contract)
 *      POST /api/share/canonical            → cheap "give me a canonical URL
 *                                              for this object" helper
 *
 * The router exports two values: a publicEntryRouter (root-level /s) and
 * an apiRouter (mounted under /api/share). routes.js mounts both.
 */

import express from "express";
import { logger } from "../shared/logger.js";
import { ApiError } from "../shared/apiError.js";
import {
  resolveShare,
  buildCanonicalUrl,
  recordShareOpen,
} from "./shareService.js";
import { buildShareMetaHtml } from "./shareMetaHtml.js";
import { isBotUserAgent } from "./botDetector.js";
import { isValidShareType, buildSlug } from "./shareTypes.js";

// ──────────────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────────────

function frontendOrigin() {
  const raw = String(
    process.env.PUBLIC_SHARE_BASE_URL ||
      process.env.PUBLIC_SITE_URL ||
      process.env.FRONTEND_ORIGIN ||
      process.env.FRONTEND_URL ||
      ""
  ).trim();
  if (!raw) return "";
  return raw.replace(/\/+$/, "");
}

/**
 * Where the SPA-side public share landing page lives. Defaults to mirroring
 * the canonical /s path on the frontend host so the SPA can implement a
 * simple route handler at /s/:type/:id/:slug for logged-out visitors.
 */
function buildHumanRedirect(type, id, slug) {
  const origin = frontendOrigin();
  const safeSlug = buildSlug(slug || "");
  const path = `/s/${encodeURIComponent(type)}/${encodeURIComponent(String(id))}/${safeSlug}`;
  return origin ? `${origin}${path}` : path;
}

function sendShareError(res, err, format = "json") {
  const isApi = err instanceof ApiError;
  const status = isApi ? err.status || 500 : 500;
  const code = isApi ? err.code : "share_resolve_failed";
  const message = isApi ? err.message : "Unable to resolve share link.";

  // For non-ApiError failures (e.g. Postgres column errors), surface the
  // underlying message in the JSON body when not in production so backend
  // bugs in the share pipeline don't masquerade as a generic frontend error.
  const debugDetail =
    !isApi && process.env.NODE_ENV !== "production" && err && err.message
      ? String(err.message)
      : null;

  if (format === "html") {
    res.status(status).type("html").send(`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${code} · Rora</title></head>
<body><h1>${status}</h1><p>${message}</p></body></html>`);
    return;
  }

  res.status(status).json(debugDetail ? { code, message, detail: debugDetail } : { code, message });
}

// ──────────────────────────────────────────────────────────────────────
// Public entry router — mounted at /s
// ──────────────────────────────────────────────────────────────────────

export const publicEntryRouter = express.Router();

// Express 5 / path-to-regexp v8 syntax: optional segments wrap in `{...}`,
// not the legacy `:slug?` form (which throws "Unexpected ? at 16" on boot).
publicEntryRouter.get("/:type/:id{/:slug}", async (req, res) => {
  const { type, id, slug } = req.params;

  // Fast UA detection — even before we hit the DB, we know which branch we're
  // serving. We still need a real resolve before either branch responds.
  const isBot = isBotUserAgent(req.get("user-agent"));
  const humanRedirect = buildHumanRedirect(type, id, slug);

  try {
    const payload = await resolveShare({ type, id });

    // Phase S6 — best-effort attribution. Run async; never block the response.
    recordShareOpen({ type, id }).catch(() => {
      /* attribution must never break a share open */
    });

    if (isBot) {
      const html = buildShareMetaHtml(payload, humanRedirect);
      res.status(200).type("html").send(html);
      return;
    }

    // Human visitor — bounce to the SPA's public landing page. The SPA will
    // call GET /api/share/resolve/:type/:id to fetch the same payload and
    // render the actual landing UI (built later in the frontend pass).
    res.redirect(302, humanRedirect);
  } catch (err) {
    if (err instanceof ApiError) {
      // Surface 4xx share failures at warn level so misconfigured share
      // types / dead ids still leave a breadcrumb to trace.
      logger.warn(
        { code: err.code, status: err.status, context: "shareController.publicEntry", type, id },
        "Public share entry rejected"
      );
    } else {
      logger.error(
        { err, context: "shareController.publicEntry", type, id },
        "Public share entry failed"
      );
    }
    sendShareError(res, err, isBot ? "html" : "json");
  }
});

// ──────────────────────────────────────────────────────────────────────
// JSON API router — mounted at /api/share
// ──────────────────────────────────────────────────────────────────────

export const apiRouter = express.Router();

apiRouter.get("/resolve/:type/:id", async (req, res) => {
  const { type, id } = req.params;
  try {
    const payload = await resolveShare({ type, id });
    res.status(200).json({ ok: true, share: payload });
  } catch (err) {
    if (err instanceof ApiError) {
      logger.warn(
        { code: err.code, status: err.status, context: "shareController.apiResolve", type, id },
        "Share API resolve rejected"
      );
    } else {
      logger.error(
        { err, context: "shareController.apiResolve", type, id },
        "Share API resolve failed"
      );
    }
    sendShareError(res, err, "json");
  }
});

/**
 * POST /api/share/canonical
 * Body: { type, id, slugSource? }
 *
 * Returns the canonical /s URL for an object without enforcing
 * shareability. Used by the in-app "Copy link" affordance for objects the
 * caller already owns or already knows are public. Shareability MUST still
 * be checked at the share-sheet entry point — this endpoint is a URL
 * builder, not a permission gate.
 */
apiRouter.post("/canonical", express.json(), (req, res) => {
  const { type, id, slugSource } = req.body || {};
  if (!isValidShareType(type)) {
    return res.status(400).json({ code: "invalid_share_type", message: "Unknown share type." });
  }
  if (id === null || id === undefined || String(id).trim() === "") {
    return res.status(400).json({ code: "invalid_share_id", message: "Missing share id." });
  }

  const canonicalUrl = buildCanonicalUrl({ type, id, slug: slugSource || "" });
  res.status(200).json({ ok: true, canonicalUrl });
});

export default { publicEntryRouter, apiRouter };
