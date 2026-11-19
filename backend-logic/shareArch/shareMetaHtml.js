/**
 * Crawler-Facing OG HTML — Phase S5, MAIN-B5 C5-9.15
 *
 * When a bot/crawler hits /s/:type/:id/:slug, the Express layer serves a
 * tiny HTML document with real Open Graph + Twitter card metadata baked
 * in, so a shared link unfurls as a card (image, title, Rora branding)
 * rather than a bare URL. It is intentionally NOT SSR.
 *
 * MAIN-B5: there is no meta refresh any more. Some unfurlers follow one, land
 * on the SPA shell and lose the card. A person who reaches this page gets a
 * plain link (and a script redirect) to the same URL with `rora_web=1`, which
 * the website's crawler rewrite never proxies, so it cannot loop.
 *
 * W-05: unreadable items use the generic Rora card, never their parent
 * Verse. The controller applies public/released/live preview authority before
 * using any item-specific builder here.
 */

function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttr(value) {
  return escapeHtml(value);
}

const SITE_NAME = "Rora";
const ANDROID_PACKAGE = "com.rorasocial.app";
const THEME_COLOR = "#000000";

/** The same URL a person should open on the web, never re-proxied to this page. */
export function webOpenUrl(url) {
  const raw = String(url || "").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    parsed.searchParams.set("rora_web", "1");
    return parsed.toString();
  } catch {
    return `${raw}${raw.includes("?") ? "&" : "?"}rora_web=1`;
  }
}

/**
 * MAIN-B5 C5-2.04.1: the bounded content handoff, for in-app browsers (chat
 * apps) that do not hand a tapped https link to the installed app. Exactly
 * `roratrial://link/s/<type>/<id>` for a canonical share URL on Rora's own
 * origins — nothing else (no query, no fragment). A profile segment is the
 * username as the URL encodes it (up to 64 characters). It is separate from the OAuth
 * return (`roratrial://oauth/return`); the app maps it back to the canonical
 * https link and opens it through the same dispatcher as App Links and
 * Universal Links. Null for anything that is not a canonical share URL.
 */
const HANDOFF_HOSTS = new Set(["rorasocial.com", "app.rorasocial.com"]);
const HANDOFF_PATH = /^\/s\/(post|verse-post|verse)\/([1-9][0-9]{0,18})$|^\/s\/(profile)\/([A-Za-z0-9._~%-]{1,192})$/;
export function appHandoffUrl(url) {
  let parsed;
  try { parsed = new URL(String(url || "")); } catch { return null; }
  if (parsed.protocol !== "https:" || !HANDOFF_HOSTS.has(parsed.hostname) || parsed.port || parsed.username || parsed.password) return null;
  // The cosmetic slug is dropped: every resolver ignores it.
  const path = parsed.pathname.replace(/^(\/s\/[a-z-]+\/[^/]+)\/[^/]*$/, "$1");
  return HANDOFF_PATH.test(path) ? `roratrial://link${path}` : null;
}

/** Rora's square brand mark on the public site, for cards without an image. */
export function brandImageUrl(origin) {
  const base = String(origin || "").replace(/\/+$/, "");
  return base ? `${base}/favi1.png` : "";
}

const OG_TYPES = Object.freeze({ post: "article", "verse-post": "article", profile: "profile" });

/**
 * PS-SEC-WEB-400: the share card's redirect is android's external script
 * (rora-frontend/public/share-card-redirect.js), served from the public web
 * origin, never inline JS, so the page works under script-src without
 * 'unsafe-inline'. It reads al:web:url and only follows an allowed Rora share
 * path; the plain links stay usable without it.
 */
export const SHARE_REDIRECT_SCRIPT_PATH = "/share-card-redirect.js";
export function shareRedirectScriptUrl(origin = "") {
  return `${String(origin || "").replace(/\/+$/, "")}${SHARE_REDIRECT_SCRIPT_PATH}`;
}
/** The share pages' own Content-Security-Policy: no inline script, scripts only from the public web origin. */
export function shareCardCsp(origin = "") {
  const scriptOrigin = /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(String(origin || "")) ? String(origin).replace(/\/+$/, "") : "'self'";
  return ["default-src 'none'", `script-src ${scriptOrigin}`, "img-src https: data:", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"].join("; ");
}

// 2.2.19k S7 (E9): crawlers that draw a square (Instagram, Facebook, WhatsApp, iMessage, Discord) read og:image; X reads
// twitter:image, which may be its own 1200×628 picture; TikTok gets the plain link, so `noImage` drops every image tag.
function document({ title, description, canonical, image, imageAlt, largeImage, ogType, noindex, openUrl, imageSize = null, redirectScript = null,
  twitterImage = null, twitterImageSize = null, noImage = false }) {
  const t = escapeHtml(title || SITE_NAME);
  const d = escapeHtml(description || "Open this on Rora.");
  const c = escapeAttr(canonical || "");
  const i = image && !noImage ? escapeAttr(image) : "";
  const ti = noImage ? "" : twitterImage ? escapeAttr(twitterImage) : i;
  const alt = escapeAttr(imageAlt || title || SITE_NAME);
  const open = escapeAttr(openUrl || canonical || "/");
  const handoff = appHandoffUrl(canonical);
  const sizeTags = i && Array.isArray(imageSize)
    ? `
    <meta property="og:image:width" content="${Number(imageSize[0])}" />
    <meta property="og:image:height" content="${Number(imageSize[1])}" />
    <meta property="og:image:type" content="image/jpeg" />`
    : "";
  const imageTags = i
    ? `
    <meta property="og:image" content="${i}" />${sizeTags}
    <meta property="og:image:alt" content="${alt}" />`
    : "";
  const twitterSize = ti && twitterImage && Array.isArray(twitterImageSize)
    ? `
    <meta name="twitter:image:width" content="${Number(twitterImageSize[0])}" />
    <meta name="twitter:image:height" content="${Number(twitterImageSize[1])}" />`
    : "";
  const twitterTags = ti
    ? `
    <meta name="twitter:image" content="${ti}" />${twitterSize}
    <meta name="twitter:image:alt" content="${alt}" />`
    : "";
  const appLinks = c
    ? `
    <meta property="al:ios:url" content="${c}" />
    <meta property="al:ios:app_name" content="${SITE_NAME}" />
    <meta property="al:android:url" content="${c}" />
    <meta property="al:android:package" content="${ANDROID_PACKAGE}" />
    <meta property="al:android:app_name" content="${SITE_NAME}" />
    <meta property="al:web:url" content="${open}" />`
    : "";
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${t}</title>
    <link rel="canonical" href="${c}" />
    <meta name="description" content="${d}" />
    <meta name="theme-color" content="${THEME_COLOR}" />${noindex ? `
    <meta name="robots" content="noindex" />` : ""}

    <meta property="og:site_name" content="${SITE_NAME}" />
    <meta property="og:type" content="${escapeAttr(ogType || "website")}" />
    <meta property="og:title" content="${t}" />
    <meta property="og:description" content="${d}" />
    <meta property="og:url" content="${c}" />${imageTags}

    <meta name="twitter:card" content="${ti && largeImage ? "summary_large_image" : "summary"}" />${twitterTags}
    <meta name="twitter:title" content="${t}" />
    <meta name="twitter:description" content="${d}" />${appLinks}
  </head>
  <body>${handoff ? `
    <p><a href="${escapeAttr(handoff)}">Open in the ${SITE_NAME} app</a></p>` : ""}
    <p><a href="${open}">Open this on ${SITE_NAME}</a></p>${redirectScript ? `
    <script src="${escapeAttr(redirectScript)}" defer></script>` : ""}
  </body>
</html>`;
}

/**
 * Build a complete crawler HTML document for a resolved share payload.
 *
 * @param {object} payload       - Public payload returned by shareService.resolveShare
 * @param {string} humanRedirect - Absolute URL a person should open (the canonical share URL)
 * @param {{ origin?: string }} [options]
 */
export function buildShareMetaHtml(payload, humanRedirect, { origin = "", previewImageUrl = null, previewSize = null,
  twitterImageUrl = null, twitterImageSize = null, noImage = false, canonicalUrl = null } = {}) {
  const canonical = canonicalUrl || payload.canonicalUrl || humanRedirect || "";
  // MAIN-B5 C5-2.04.3: the server-generated preview image when there is one.
  const image = previewImageUrl || payload.previewImage || brandImageUrl(origin);
  return document({
    title: payload.title || SITE_NAME,
    description: payload.description || "Open this on Rora.",
    canonical,
    image,
    imageSize: previewImageUrl ? previewSize : null,
    twitterImage: twitterImageUrl,
    twitterImageSize,
    noImage,
    imageAlt: payload.title,
    largeImage: Boolean(previewImageUrl || payload.previewImage),
    ogType: OG_TYPES[payload.type] || "website",
    noindex: false,
    openUrl: webOpenUrl(canonical || humanRedirect),
    redirectScript: shareRedirectScriptUrl(origin),
  });
}

/**
 * A public Verse's card for a post the anonymous read rule will not show
 * (C5-9.15): the Verse's public name and image, never the post.
 */
export function buildVerseCardHtml({ verse, canonicalUrl, origin = "", previewImageUrl = null, previewSize = null, description = null }) {
  const name = String(verse?.name || "a Verse").trim();
  return document({
    title: `${name} on ${SITE_NAME}`,
    description: description || `A post in ${name}. Open ${SITE_NAME} to see it.`,
    canonical: canonicalUrl,
    image: previewImageUrl || verse?.heroImageUrl || brandImageUrl(origin),
    imageSize: previewImageUrl ? previewSize : null,
    imageAlt: name,
    largeImage: Boolean(previewImageUrl || verse?.heroImageUrl),
    ogType: "website",
    noindex: true,
    openUrl: webOpenUrl(canonicalUrl),
    redirectScript: shareRedirectScriptUrl(origin),
  });
}

/**
 * The generic Rora card: the same for missing, private, held, invite-only and
 * first-generation items, so a card never confirms what exists behind a link.
 */
export function buildGenericShareHtml({ canonicalUrl, origin = "", image = null, imageSize = null, twitterImage = null, twitterImageSize = null, noImage = false }) {
  // 2.2.19k S7 (E8): with `image`, the black image with the Rora star (refusals and failures), square and X-wide.
  return document({
    title: SITE_NAME,
    description: `Open this link in ${SITE_NAME}.`,
    canonical: canonicalUrl,
    image: image || brandImageUrl(origin),
    imageSize: image ? imageSize : null,
    twitterImage,
    twitterImageSize,
    noImage,
    imageAlt: SITE_NAME,
    largeImage: Boolean(image),
    ogType: "website",
    noindex: true,
    openUrl: webOpenUrl(canonicalUrl),
    redirectScript: shareRedirectScriptUrl(origin),
  });
}
