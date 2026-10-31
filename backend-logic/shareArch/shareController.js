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
  previewFromResolution,
  JOIN_TO_SEE_POST,
} from "./shareService.js";
import { renderPreviewImage, previewVersion, PREVIEW_SIZE } from "./sharePreviewImage.js";
import { roraApiUrl } from "../mediaArch/mediaReference.js";
import { buildShareMetaHtml, buildGenericShareHtml, buildVerseCardHtml, shareCardCsp } from "./shareMetaHtml.js";
import { isBotUserAgent } from "./botDetector.js";
import { isValidShareType, buildSlug, SHARE_TYPES } from "./shareTypes.js";
import { publicSiteOrigin } from "./publicOrigin.js";


// ──────────────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────────────


/**
 * Where the SPA-side public share landing page lives. Defaults to mirroring
 * the canonical /s path on the frontend host so the SPA can implement a
 * simple route handler at /s/:type/:id/:slug for logged-out visitors.
 */
function buildHumanRedirect(type, id, slug) {
  const origin = publicSiteOrigin();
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
    res.set("Content-Security-Policy", shareCardCsp(publicSiteOrigin()));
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
const noShareCache = (req, res, next) => {
  res.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
  next();
};
publicEntryRouter.use(noShareCache);

// Express 5 / path-to-regexp v8 syntax: optional segments wrap in `{...}`,
// not the legacy `:slug?` form (which throws "Unexpected ? at 16" on boot).
/**
 * MAIN-B5 C5-2.04.3: the absolute URL of a link's generated preview image.
 * `v` is the preview's content hash, so an edit gives a new URL.
 */
function previewImageUrl(type, id, preview) {
  if (!preview || preview.kind === "legacy" || preview.kind === "generic") return null;
  return roraApiUrl(`/api/share/preview/${encodeURIComponent(type)}/${encodeURIComponent(String(id))}.jpg`,
    { query: { v: previewVersion(preview.kind, preview.model) } });
}

/**
 * The crawler card (C5-9.15, C5-2.04): built from the same anonymous preview
 * model the image route renders (previewFromResolution), so the text and the image
 * never disagree and neither shows more than an anonymous visitor may see.
 */
/** One resolution per request; a refusal becomes the generic or G1 preview. */
async function linkPreview(type, id) {
  let payload = null;
  let error = null;
  try { payload = await resolveShare({ type, id }); } catch (err) { error = err; }
  return previewFromResolution({ type, id, payload, error });
}

async function crawlerCard(type, id, humanRedirect) {
  const origin = publicSiteOrigin();
  const preview = await linkPreview(type, id);
  const imageUrl = previewImageUrl(String(type).toLowerCase(), id, preview);
  const previewSize = PREVIEW_SIZE[preview.kind] || null;
  if (preview.payload) {
    return buildShareMetaHtml(preview.payload, humanRedirect, { origin, previewImageUrl: imageUrl, previewSize });
  }
  if (preview.locked && preview.verseCard) {
    // G1: a post the visitor may not read previews as its Verse's card.
    return buildVerseCardHtml({ verse: preview.verseCard, canonicalUrl: humanRedirect, origin, previewImageUrl: imageUrl,
      previewSize, description: JOIN_TO_SEE_POST });
  }
  return buildGenericShareHtml({ canonicalUrl: humanRedirect, origin });
}

publicEntryRouter.get("/:type/:id{/:slug}", async (req, res) => {
  const { type, id, slug } = req.params;

  // `card=1` asks for the crawler card regardless of user agent. The website's
  // crawler rewrite adds it, so a proxy that rewrites the agent still gets the
  // card; the card holds only public metadata.
  const isBot = req.query?.card === "1" || isBotUserAgent(req.get("user-agent"));
  const humanRedirect = buildHumanRedirect(type, id, slug);

  // MAIN-B5 C5-2.04.2: a person always lands on the website's share page (it
  // opens the app, or the sign-up that holds the link, or the content). No
  // error page for people: the page, not this route, decides what they see.
  if (!isBot) {
    res.redirect(302, humanRedirect);
    return;
  }

  try {
    const html = await crawlerCard(type, id, humanRedirect);
    // Phase S6 — best-effort attribution. Run async; never block the response.
    recordShareOpen({ type, id }).catch(() => {
      /* attribution must never break a share open */
    });
    // PS-SEC-WEB-400: no inline script; the redirect script comes only from the public web origin.
    res.set("Content-Security-Policy", shareCardCsp(publicSiteOrigin()));
    res.status(200).type("html").send(html);
  } catch (err) {
    logger.error({ err, context: "shareController.publicEntry", type, id }, "Public share card failed");
    sendShareError(res, err, "html");
  }
});

// ──────────────────────────────────────────────────────────────────────
// JSON API router — mounted at /api/share
// ──────────────────────────────────────────────────────────────────────

export const apiRouter = express.Router();
apiRouter.use(noShareCache);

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
 * GET /api/share/preview/:type/:id.jpg[?v=…] — the generated preview image
 * (C5-2.04.3). Anonymous, like the card: the same preview model. Public
 * caching for 15 minutes; renders are cached in memory and bounded.
 */
apiRouter.get("/preview/:type/:file", async (req, res) => {
  const type = String(req.params.type || "").toLowerCase();
  const match = String(req.params.file || "").match(/^([^/]{1,192})\.jpg$/);
  if (!isValidShareType(type) || !match) return res.status(404).json({ code: "preview_not_found", message: "Not found." });
  try {
    const preview = await linkPreview(type, decodeURIComponent(match[1]));
    const kind = preview.kind === "legacy" ? "generic" : preview.kind;
    const image = await renderPreviewImage(kind, kind === "generic" ? {} : preview.model);
    res.set("Cache-Control", "public, max-age=900");
    res.set("X-Content-Type-Options", "nosniff");
    res.status(200).type("image/jpeg").send(image);
  } catch (err) {
    logger.error({ err, context: "shareController.preview", type }, "Share preview image failed");
    res.set("Retry-After", "30");
    res.status(503).json({ code: "preview_unavailable", message: "Preview unavailable." });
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
