/**
 * Crawler-Facing OG HTML — Phase S5
 *
 * When a bot/crawler hits /s/:type/:id/:slug, the Express layer serves a
 * tiny HTML document with real Open Graph + Twitter card metadata baked
 * in. The body also contains a meta-refresh + JS fallback to the SPA so
 * that any human who somehow lands here (e.g., scraping a UA-spoofing
 * proxy) still ends up at the real public landing page.
 *
 * This is intentionally NOT SSR. It is the smallest truthful unfurl shim.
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

/**
 * Build a complete crawler HTML document for a resolved share payload.
 *
 * @param {object} payload      - Public payload returned by shareService.resolveShare
 * @param {string} humanRedirect - Absolute URL the SPA-side public landing page lives at
 */
export function buildShareMetaHtml(payload, humanRedirect) {
  const title = escapeHtml(payload.title || SITE_NAME);
  const description = escapeHtml(payload.description || "Open this on Rora.");
  const canonical = escapeAttr(payload.canonicalUrl || humanRedirect || "");
  const previewImage = payload.previewImage ? escapeAttr(payload.previewImage) : "";
  const targetUrl = escapeAttr(humanRedirect || payload.canonicalUrl || "");

  const ogImageTags = previewImage
    ? `
    <meta property="og:image" content="${previewImage}" />
    <meta name="twitter:image" content="${previewImage}" />`
    : "";

  const twitterCard = previewImage ? "summary_large_image" : "summary";

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${title}</title>
    <link rel="canonical" href="${canonical}" />
    <meta name="description" content="${description}" />

    <meta property="og:site_name" content="${SITE_NAME}" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${canonical}" />${ogImageTags}

    <meta name="twitter:card" content="${twitterCard}" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />

    <meta http-equiv="refresh" content="0; url=${targetUrl}" />
  </head>
  <body>
    <p><a href="${targetUrl}">Open this on ${SITE_NAME}</a></p>
    <script>
      // Human fallback in case a UA-spoofing client somehow loaded the
      // crawler shim instead of the SPA landing page.
      try { window.location.replace(${JSON.stringify(humanRedirect || payload.canonicalUrl || "/")}); } catch (_) {}
    </script>
  </body>
</html>`;
}
