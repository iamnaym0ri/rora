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
 * Every card that is not a readable public item is the generic Rora card or a
 * public Verse's card: never the content, title or image of something the
 * anonymous read rule refuses (see shareController).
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

/** Rora's square brand mark on the public site, for cards without an image. */
export function brandImageUrl(origin) {
  const base = String(origin || "").replace(/\/+$/, "");
  return base ? `${base}/favi1.png` : "";
}

const OG_TYPES = Object.freeze({ post: "article", "verse-post": "article", profile: "profile" });

function document({ title, description, canonical, image, imageAlt, largeImage, ogType, noindex, openUrl }) {
  const t = escapeHtml(title || SITE_NAME);
  const d = escapeHtml(description || "Open this on Rora.");
  const c = escapeAttr(canonical || "");
  const i = image ? escapeAttr(image) : "";
  const alt = escapeAttr(imageAlt || title || SITE_NAME);
  const open = escapeAttr(openUrl || canonical || "/");
  const imageTags = i
    ? `
    <meta property="og:image" content="${i}" />
    <meta property="og:image:alt" content="${alt}" />
    <meta name="twitter:image" content="${i}" />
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

    <meta name="twitter:card" content="${i && largeImage ? "summary_large_image" : "summary"}" />
    <meta name="twitter:title" content="${t}" />
    <meta name="twitter:description" content="${d}" />${appLinks}
  </head>
  <body>
    <p><a href="${open}">Open this on ${SITE_NAME}</a></p>
    <script>
      try { window.location.replace(${JSON.stringify(openUrl || canonical || "/")}); } catch (_) {}
    </script>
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
export function buildShareMetaHtml(payload, humanRedirect, { origin = "" } = {}) {
  const canonical = payload.canonicalUrl || humanRedirect || "";
  const image = payload.previewImage || brandImageUrl(origin);
  return document({
    title: payload.title || SITE_NAME,
    description: payload.description || "Open this on Rora.",
    canonical,
    image,
    imageAlt: payload.title,
    largeImage: Boolean(payload.previewImage),
    ogType: OG_TYPES[payload.type] || "website",
    noindex: false,
    openUrl: webOpenUrl(canonical || humanRedirect),
  });
}

/**
 * A public Verse's card for a post the anonymous read rule will not show
 * (C5-9.15): the Verse's public name and image, never the post.
 */
export function buildVerseCardHtml({ verse, canonicalUrl, origin = "" }) {
  const name = String(verse?.name || "a Verse").trim();
  return document({
    title: `${name} on ${SITE_NAME}`,
    description: `A post in ${name}. Open ${SITE_NAME} to see it.`,
    canonical: canonicalUrl,
    image: verse?.heroImageUrl || brandImageUrl(origin),
    imageAlt: name,
    largeImage: Boolean(verse?.heroImageUrl),
    ogType: "website",
    noindex: true,
    openUrl: webOpenUrl(canonicalUrl),
  });
}

/**
 * The generic Rora card: the same for missing, private, held, invite-only and
 * first-generation items, so a card never confirms what exists behind a link.
 */
export function buildGenericShareHtml({ canonicalUrl, origin = "" }) {
  return document({
    title: SITE_NAME,
    description: `Open this link in ${SITE_NAME}.`,
    canonical: canonicalUrl,
    image: brandImageUrl(origin),
    imageAlt: SITE_NAME,
    largeImage: false,
    ogType: "website",
    noindex: true,
    openUrl: webOpenUrl(canonicalUrl),
  });
}
