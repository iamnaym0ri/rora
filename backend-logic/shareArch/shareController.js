/**
 * Share Controller — Public Share Backend Routes
 *
 * Two surfaces are exposed by this module:
 *
 *   1. Public share entry route (mounted at root)
 *      GET /s/:type/:id{/:slug}   (slug segment is optional)
 *        - Bot/crawler UA  → serve OG metadata HTML (Phase S5).
 *        - Human UA        → 302 to the SPA frontend public landing page.
 *      Crawler metadata is resolved with public-preview authority. Humans
 *      are forwarded to the app/web landing page.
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
  previewFromResolution,
} from "./shareService.js";
import { renderPreviewImage, previewVersion, PREVIEW_SIZE } from "./sharePreviewImage.js";
import { providerPictureJpeg } from "./providerPicture.js";
import { roraApiUrl } from "../mediaArch/mediaReference.js";
import { buildShareMetaHtml, buildGenericShareHtml, shareCardCsp } from "./shareMetaHtml.js";
import { isBotUserAgent } from "./botDetector.js";
import { isValidShareType, buildSlug, SHARE_TYPES } from "./shareTypes.js";
import { publicSiteOrigin } from "./publicOrigin.js";
import { supabase } from "../shared/db.js";
import { previewModelFor, invitePreviewKey, inviteVerseId, publicPreviewVerseId, PREVIEW_TYPES } from "./previewModel.js";
import { capturePreview, cachedPreview, errorImage, frameFor, PREVIEW_FRAMES, rememberPreview } from "./previewRenderer.js";
import { inviteShortUrl, postShortUrl, profileShortUrl, shortLinksLive, verseShortUrl, VERSE_ADDRESS } from "./shortLinks.js";
import { listingVisualTarget } from "../mediaArch/verseListingVisuals.js";
import { streamStorageObject, sendMediaFailure } from "../mediaArch/storageObjectStream.js";
import { CORP } from "../mediaArch/mediaContract.js";
import { accessiblePostReference } from "../roraArch/services/mainPostAccess.js";
import { projectJoinedVerseRecipeContent } from "../roraArch/contracts/joinedVerseFeed.js";
import { resolveDelegatedImageTarget, SHOWCASE_WORK_IMAGE_AUTHORITY } from "../verseArch/resources/verseResourceService.js";
import { shareRefusal } from "../roraArch/services/postEngagement.js";
import * as verseModel from "../verseArch/verseModel.js";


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

function sendShareError(res, err) {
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
/** One resolution per request; every refusal/failure becomes the brand preview. */
async function linkPreview(type, id) {
  let payload = null;
  let error = null;
  try { payload = await resolveShare({ type, id, publicPreview: true }); } catch (err) {
    error = err;
    if (!(err instanceof ApiError) || err.status >= 500) {
      logger.warn({ code: err?.code || "share_authority_unavailable", context: "shareController.previewAuthority" }, "Share preview withheld");
    }
  }
  return previewFromResolution({ type, id, payload, error });
}

// 2.2.19k S7: the share types whose image is captured from the website's render page (contract S7), by page type.
const RENDERED_TYPES = Object.freeze({ "verse-post": "post", verse: "verse", profile: "profile", invite: "invite" });
const TIKTOK_AGENT = /TikTok|Bytespider|musical_ly/i;

/** TikTok gets the plain link (E9). The website's rewrite marks it; the agent itself is the fallback. */
function plainLinkCrawler(req) {
  return req.query?.ua === "tiktok" || TIKTOK_AGENT.test(String(req.get?.("user-agent") || ""));
}

function renderedImageUrls(type, id, version) {
  const path = `/api/share/preview/${encodeURIComponent(type)}/${encodeURIComponent(String(id))}.jpg`;
  return {
    previewImageUrl: roraApiUrl(path, { query: { v: version } }),
    previewSize: PREVIEW_FRAMES.square,
    twitterImageUrl: roraApiUrl(path, { query: { v: version, f: "wide" } }),
    twitterImageSize: PREVIEW_FRAMES.wide,
  };
}

/** The black image with the Rora star: refusals and failures (contract S7, E8). */
function errorCardImages() {
  return {
    image: roraApiUrl("/api/share/preview-error/square.jpg"), imageSize: PREVIEW_FRAMES.square,
    twitterImage: roraApiUrl("/api/share/preview-error/wide.jpg"), twitterImageSize: PREVIEW_FRAMES.wide,
  };
}

function genericCard(canonicalUrl, { noImage = false } = {}) {
  return buildGenericShareHtml({ canonicalUrl, origin: publicSiteOrigin(), ...errorCardImages(), noImage });
}

async function crawlerCard(type, id, humanRedirect, { noImage = false, canonicalUrl = null } = {}) {
  const origin = publicSiteOrigin();
  const normalized = String(type).toLowerCase();
  const preview = await linkPreview(normalized, id);
  if (!preview.payload) return genericCard(canonicalUrl || buildHumanRedirect(type, id, ""), { noImage });
  const pageType = RENDERED_TYPES[normalized];
  if (pageType) {
    // A refused model (a minor's profile, held media, …) is the plain Rora card: no text, the black image.
    const model = await previewModelFor(pageType, id);
    if (model.refused && model.reason !== "unsupported") return genericCard(canonicalUrl || buildHumanRedirect(type, id, ""), { noImage });
    if (!model.refused) return buildShareMetaHtml({ ...preview.payload, previewImage: null }, humanRedirect,
      { origin, ...renderedImageUrls(normalized, id, model.version), noImage, canonicalUrl });
  }
  // Main posts, and built-in Verse posts without a picture, keep their generated card (MAIN-B5 C5-2.04.3).
  const imageUrl = previewImageUrl(normalized, id, preview);
  // Never fall back to an unchecked raw/signed media URL when the public image origin is unavailable.
  return buildShareMetaHtml({ ...preview.payload, previewImage: null }, humanRedirect,
    { origin, previewImageUrl: imageUrl || roraApiUrl("/api/share/preview-error/square.jpg"),
      previewSize: imageUrl ? PREVIEW_SIZE[preview.kind] || null : PREVIEW_FRAMES.square, noImage, canonicalUrl });
}

/** The short link of a share, once the owner's hosts answer (null otherwise). */
async function shortUrlFor(type, id) {
  if (!(await shortLinksLive())) return null;
  if (type === "verse-post") return postShortUrl(id);
  if (type === "profile") return profileShortUrl(id);
  return null;
}

/**
 * 2.2.19k S7 (E2): an invite link's card, /s/invite/<token> (the invite host's crawler rewrite lands here). A person
 * goes to /join/<token>. A crawler gets the Verse card when the invite is live, else the black image. The token
 * never appears in the image URLs: they carry an opaque preview key.
 */
publicEntryRouter.get("/invite/:token{/:address}", async (req, res) => {
  const token = String(req.params.token || "");
  const site = publicSiteOrigin();
  const human = `${site || ""}/join/${encodeURIComponent(token)}`;
  const isBot = req.query?.card === "1" || isBotUserAgent(req.get("user-agent"));
  if (!isBot) return res.redirect(302, human);
  res.set("Content-Security-Policy", shareCardCsp(site));
  const noImage = plainLinkCrawler(req);
  try {
    const invite = /^[A-Za-z0-9_-]{8,64}$/.test(token) ? await verseModel.fetchInviteByToken(token) : null;
    const key = invite?.id != null ? invitePreviewKey(invite.id) : null;
    const model = key ? await previewModelFor("invite", key) : { refused: true };
    if (model.refused) return res.status(200).type("html").send(genericCard(human, { noImage }));
    const name = String(model.model.name || "a Verse").trim();
    const address = String(req.params.address || model.model.slug || "");
    const canonical = ((await shortLinksLive()) && inviteShortUrl(token, address)) || human;
    const html = buildShareMetaHtml({
      type: "verse", title: `${name} on Rora`,
      description: model.model.tagline || model.model.description || `You're invited to join ${name} on Rora.`,
    }, human, { origin: site, ...renderedImageUrls("invite", key, model.version), noImage, canonicalUrl: canonical });
    return res.status(200).type("html").send(html);
  } catch (err) {
    logger.error({ err: { code: err?.code, message: err?.message }, context: "shareController.inviteCard" }, "Invite card failed");
    return res.status(200).type("html").send(genericCard(human, { noImage }));
  }
});

publicEntryRouter.get("/:type/:id{/:slug}", async (req, res) => {
  const { type, slug } = req.params;
  let { id } = req.params;
  // 2.2.19k S7 (E2): a public Verse's short link is its address; a person goes to its preview page.
  if (String(type).toLowerCase() === "verse" && !/^[1-9][0-9]{0,9}$/.test(String(id)) && VERSE_ADDRESS.test(String(id))) {
    const address = String(id).toLowerCase();
    const isBotAddress = req.query?.card === "1" || isBotUserAgent(req.get("user-agent"));
    if (!isBotAddress) return res.redirect(302, `${publicSiteOrigin() || ""}/main/${encodeURIComponent(address)}/preview`);
    let verseId = null;
    try { verseId = await publicPreviewVerseId(address); } catch { verseId = null; }
    if (!verseId) {
      res.set("Content-Security-Policy", shareCardCsp(publicSiteOrigin()));
      return res.status(200).type("html").send(genericCard(`${publicSiteOrigin() || ""}/main/${encodeURIComponent(address)}/preview`, { noImage: plainLinkCrawler(req) }));
    }
    id = String(verseId);
  }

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
    const html = await crawlerCard(type, id, humanRedirect, { noImage: plainLinkCrawler(req), canonicalUrl: await shortUrlFor(String(type).toLowerCase(), id) });
    // Crawler GETs are reads, not user shares; never increment attribution.
    // PS-SEC-WEB-400: no inline script; the redirect script comes only from the public web origin.
    res.set("Content-Security-Policy", shareCardCsp(publicSiteOrigin()));
    res.status(200).type("html").send(html);
  } catch (err) {
    logger.error({ err, context: "shareController.publicEntry", type, id }, "Public share card failed");
    res.set("Content-Security-Policy", shareCardCsp(publicSiteOrigin()));
    res.status(200).type("html").send(genericCard(buildHumanRedirect(type, id, ""), { noImage: plainLinkCrawler(req) }));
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
    sendShareError(res, err);
  }
});

/**
 * GET /api/share/preview/:type/:id.jpg[?v=…] — the generated preview image
 * (C5-2.04.3). Anonymous, like the card: the same preview model. Public
 * previews are never cached: each request rechecks object and media authority.
 */
apiRouter.get("/preview/:type/:file", async (req, res) => {
  const type = String(req.params.type || "").toLowerCase();
  const match = String(req.params.file || "").match(/^([^/]{1,192})\.jpg$/);
  if ((!isValidShareType(type) && type !== "invite") || !match) return res.status(404).json({ code: "preview_not_found", message: "Not found." });
  const pageType = RENDERED_TYPES[type];
  if (pageType) {
    const sent = await sendRenderedPreview(res, pageType, match[1], frameFor(req.query?.f));
    if (sent !== UNSUPPORTED_PREVIEW) return sent;
  }
  try {
    const preview = await linkPreview(type, match[1]);
    const kind = preview.kind === "legacy" ? "generic" : preview.kind;
    const image = await renderPreviewImage(kind, kind === "generic" ? {} : preview.model);
    res.set("X-Content-Type-Options", "nosniff");
    res.status(200).type("image/jpeg").send(image);
  } catch (err) {
    logger.error({ err, context: "shareController.preview", type }, "Share preview image failed");
    res.set("Retry-After", "30");
    res.status(503).json({ code: "preview_unavailable", message: "Preview unavailable." });
  }
});

/**
 * 2.2.19k S7: a captured preview. The model a stranger may see is re-proved on every request; the memory cache is
 * keyed by its version, so a cached image is served only while that model is unchanged. A refusal is the black
 * image. A capture failure falls back to the generated card (or the black image), never cached.
 */
const UNSUPPORTED_PREVIEW = Symbol("unsupported");
async function sendRenderedPreview(res, pageType, id, frame) {
  const send = (bytes) => {
    res.set("X-Content-Type-Options", "nosniff");
    return res.status(200).type("image/jpeg").send(bytes);
  };
  try {
    const model = await previewModelFor(pageType, id);
    if (model.refused && model.reason === "unsupported") return UNSUPPORTED_PREVIEW;
    if (model.refused) return send(await errorImage(frame));
    const key = `${pageType}|${id}|${model.version}|${frame}`;
    const hit = cachedPreview(key);
    if (hit) return send(hit);
    try {
      const bytes = await capturePreview({ type: pageType, id, version: model.version, frame,
        body: { ok: true, type: model.type, version: model.version, model: model.model } });
      if (!bytes) return send(await errorImage(frame));
      rememberPreview(key, bytes);
      return send(bytes);
    } catch (err) {
      logger.warn({ err: { code: err?.code, message: err?.message }, pageType, context: "shareController.capture" }, "Link preview capture failed");
      if (pageType === "invite") return send(await errorImage(frame));
      const shareType = pageType === "post" ? "verse-post" : pageType;
      const preview = await linkPreview(shareType, id);
      const kind = preview.kind === "legacy" ? "generic" : preview.kind;
      if (kind === "generic") return send(await errorImage(frame));
      return send(await renderPreviewImage(kind, preview.model));
    }
  } catch (err) {
    logger.error({ err, context: "shareController.renderedPreview", pageType }, "Share preview image failed");
    res.set("Retry-After", "30");
    return res.status(503).json({ code: "preview_unavailable", message: "Preview unavailable." });
  }
}

/** GET /api/share/preview-error/<square|wide>.jpg — the black image with the Rora star (static, cacheable). */
apiRouter.get("/preview-error/:file", async (req, res) => {
  const match = /^(square|wide)\.jpg$/.exec(String(req.params.file || ""));
  if (!match) return res.status(404).json({ code: "preview_not_found", message: "Not found." });
  res.set("Cache-Control", "public, max-age=86400");
  res.set("X-Content-Type-Options", "nosniff");
  return res.status(200).type("image/jpeg").send(await errorImage(match[1]));
});

/**
 * GET /api/share/preview-model/<type>/<id>[?v=…] — the render page's data (contract S7): { ok, type, model } or
 * { ok, refused }. Public, read with no cookies; never cached.
 */
apiRouter.get("/preview-model/:type/:id", async (req, res) => {
  const type = String(req.params.type || "");
  if (!PREVIEW_TYPES.includes(type)) return res.status(200).json({ ok: true, refused: true });
  const model = await previewModelFor(type, String(req.params.id || ""));
  if (model.refused) return res.status(200).json({ ok: true, refused: true });
  return res.status(200).json({ ok: true, type: model.type, version: model.version, model: model.model });
});

/**
 * GET /api/share/preview-media/<post|verse|invite>/<id>/<slot> — a picture the render page draws that the media
 * gateway would not give a stranger: a Showcase work's cover (members-only) and a Verse's listed pictures (S4's
 * rule). Each request re-proves the preview's own authority, then the object's. 2.2.19k.1: `post/<id>/picture` is a
 * built-in Verse post's provider picture (the Pexels feed), fetched from the provider's image host and re-encoded.
 */
apiRouter.get("/preview-media/:type/:id/:slot", async (req, res) => {
  const { type, slot } = req.params;
  const id = String(req.params.id || "");
  const notFound = () => res.status(404).json({ code: "media_unavailable", message: "This image is unavailable." });
  try {
    let target = null;
    if (type === "post" && slot === "picture" && /^[1-9][0-9]{0,18}$/.test(id)) {
      const model = await previewModelFor("post", id);
      const bytes = !model.refused && model.pictureSource ? await providerPictureJpeg(model.pictureSource) : null;
      if (!bytes) return notFound();
      res.set("Cache-Control", "private, no-store");
      res.set("Cross-Origin-Resource-Policy", "cross-origin");
      res.set("X-Content-Type-Options", "nosniff");
      return res.status(200).type("image/jpeg").send(bytes);
    }
    if (type === "post" && slot === "cover" && /^[1-9][0-9]{0,18}$/.test(id)) {
      const model = await previewModelFor("post", id);
      if (model.refused) return notFound();
      const row = await accessiblePostReference(id, null);
      const verseId = Number(row?.verse_id);
      const recipe = row ? projectJoinedVerseRecipeContent("showcase_wall", row.metadata) : null;
      const resourceId = String(row?.metadata?.showcase?.coverResourceId || recipe?.coverResourceId || "").trim().toLowerCase();
      if (!row || !Number.isSafeInteger(verseId) || verseId <= 0 || recipe?.archivedAt || !/^[0-9a-f-]{36}$/.test(resourceId)) return notFound();
      const resolved = await resolveDelegatedImageTarget({ verseId, resourceId, authority: SHOWCASE_WORK_IMAGE_AUTHORITY });
      if (!resolved?.ok) return notFound();
      target = { bucket: resolved.target.bucket, objectKey: resolved.target.objectKey, mimeType: resolved.target.mimeType || null };
    } else if ((type === "verse" || type === "invite") && ["hero", "background", "banner"].includes(slot)) {
      const verseId = type === "verse" ? await publicPreviewVerseId(id).catch(() => null) : await inviteVerseId(id).catch(() => null);
      if (!verseId) return notFound();
      target = await listingVisualTarget(verseId, slot);
    }
    if (!target) return notFound();
    res.set("Cache-Control", "private, no-store");
    res.set("Cross-Origin-Resource-Policy", "cross-origin");
    try {
      await streamStorageObject({ req, res, bucket: target.bucket, objectKey: target.objectKey,
        cacheControl: "private, no-store", corp: CORP.PUBLIC, contentType: target.mimeType || undefined, disposition: null });
    } catch (error) {
      sendMediaFailure(res, error);
    }
    return undefined;
  } catch (err) {
    logger.error({ err: { code: err?.code, message: err?.message }, context: "shareController.previewMedia", type }, "Preview picture failed");
    res.set("Retry-After", "3");
    return res.status(503).json({ code: "media_temporarily_unavailable", message: "This image could not be loaded right now." });
  }
});

/** The Verse a share names, as the invite-only rule reads it (S1.4), or null. */
async function shareVerseRow(type, id) {
  if (type === SHARE_TYPES.VERSE) {
    if (!/^[1-9][0-9]{0,9}$/.test(String(id))) return null;
    const { data } = await supabase.from("verses").select("verse_id, slug, visibility, status").eq("verse_id", Number(id)).maybeSingle();
    return data || null;
  }
  if (type === SHARE_TYPES.VERSE_POST) {
    if (!/^[1-9][0-9]{0,18}$/.test(String(id))) return null;
    const { data: post } = await supabase.from("rora_posts").select("verse_id").eq("id", Number(id)).maybeSingle();
    const verseId = Number(post?.verse_id);
    if (!Number.isSafeInteger(verseId) || verseId <= 0) return null;
    const { data } = await supabase.from("verses").select("verse_id, slug, visibility, status").eq("verse_id", verseId).maybeSingle();
    return data || null;
  }
  return null;
}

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
apiRouter.post("/canonical", express.json(), async (req, res) => {
  const { type, id, slugSource } = req.body || {};
  if (!isValidShareType(type)) {
    return res.status(400).json({ code: "invalid_share_type", message: "Unknown share type." });
  }
  if (id === null || id === undefined || String(id).trim() === "") {
    return res.status(400).json({ code: "invalid_share_id", message: "Missing share id." });
  }
  const normalized = String(type).trim().toLowerCase();
  try {
    // 2.2.19k S1.4 / S7: an invite-only Verse, and its posts, have no share link (its token invite is the way in).
    const verse = await shareVerseRow(normalized, String(id).trim());
    const refusal = verse ? shareRefusal(verse, { whole: normalized === SHARE_TYPES.VERSE }) : null;
    if (refusal) return res.status(403).json(refusal);
    const canonicalUrl = buildCanonicalUrl({ type: normalized, id, slug: slugSource || "" });
    // 2.2.19k S7: the short link, once the owner's hosts answer (null before).
    let shortUrl = null;
    if (await shortLinksLive()) {
      if (normalized === SHARE_TYPES.VERSE_POST) shortUrl = postShortUrl(String(id));
      else if (normalized === SHARE_TYPES.PROFILE) shortUrl = profileShortUrl(String(id));
      else if (normalized === SHARE_TYPES.VERSE && verse?.slug) shortUrl = verseShortUrl(verse.slug);
    }
    return res.status(200).json({ ok: true, canonicalUrl, shortUrl });
  } catch (err) {
    logger.error({ err: { code: err?.code, message: err?.message }, context: "shareController.canonical" }, "Canonical link failed");
    return res.status(503).json({ code: "share_canonical_unavailable", message: "The link could not be made right now." });
  }
});

export default { publicEntryRouter, apiRouter };
