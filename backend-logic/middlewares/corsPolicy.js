// The API's CORS options, moved out of server.js unchanged except for `ETag` (REFINEMENT List 02 correction):
// the app is a sibling origin, so a script can read only the response headers listed in exposedHeaders. Without
// `ETag` there, the app's resource cache never learns the tag and never sends If-None-Match, so the strong-ETag
// reads (middlewares/revalidatedJson.js) could never answer 304 to it.

/** An origin without trailing slashes ("" for none), as the allowlist stores it. */
export function normalizeOrigin(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  return raw.replace(/\/+$/, "");
}

export const CORS_EXPOSED_HEADERS = Object.freeze([
  "Retry-After",
  "X-Request-ID",
  "X-Rora-Service-State",
  "X-Rora-Media-Delivery",
  "X-Rora-Emergency-State-Source",
  "ETag",
]);

/** cors() options for this allowlist of already-normalized origins. */
export function corsOptions(allowedOrigins = []) {
  const allowed = new Set(allowedOrigins);
  return {
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      return cb(null, allowed.has(normalizeOrigin(origin)));
    },
    credentials: true,
    // Let browsers cache each preflight. Without Access-Control-Max-Age, Chromium
    // and WebKit keep a preflight for only 5 s, so every poll slower than that
    // (all of them) pays an OPTIONS round trip first. 7200 s is Chromium's
    // ceiling (Android WebView, desktop Chrome); WebKit (iOS WKWebView) clamps
    // it to its own 600 s. Origin matching, credentials and the reflected
    // request headers are unchanged.
    maxAge: 7200,
    exposedHeaders: [...CORS_EXPOSED_HEADERS],
  };
}
