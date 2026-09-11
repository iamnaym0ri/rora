// PRIV PORTAL REQUEST CLASSIFICATION — the single authority for deciding what
// a request under `/p/:token/...` actually is.
//
// WHY THIS FILE EXISTS
//
// Both `routes.js` (production) and `vite.config.js` (dev) used to answer that
// question with `path.extname(req.path)`: "if it has an extension it is a
// file, so it is neither an API call nor an SPA document." That heuristic is
// wrong for this portal, and it deleted a whole surface.
//
// Every control-plane system id contains a dot — `postgres.primary`,
// `supabase.postgrest`, `worker.embed`, all 33 of them. So for
// `/control-plane/systems/postgres.primary`, `extname()` returns `".primary"`,
// the guard fired, and the request fell through to `express.static` and then to
// the `/p` 404. The route allowlist explicitly admits `[A-Za-z0-9._-]+` for
// that path, so the API was reachable by design and unreachable in fact — for
// the document request AND for the XHR behind it.
//
// The replacement classifies on what the build actually emits and on the
// existing route allowlist, rather than guessing from punctuation. It is shared
// by both callers for the same reason the allowlist is: a duplicated catalog
// drifts, a derived one cannot.
//
// WHAT IT MUST KEEP TRUE
//
//   · An unknown asset 404s. It must never fall through and receive the SPA
//     shell, because an HTML body served as `application/javascript` is both a
//     broken page and a way to probe what exists.
//   · Traversal and malformed paths are refused before any classification.
//   · Documents are GET only. Method restriction stays with the caller's route
//     definitions; this module simply never calls a non-GET a document.
//   · Nothing here grants access. The token gate, the privileged session
//     middleware and `assertCan` are all downstream and unchanged.

import { isPrivPortalApiPath } from "./privPortalRouteAllowlist.js";

// Vite emits the whole bundle under `assets/` (see `build.outDir` +
// `base: "./"` in vite.config.js, and the shipped priv-portal-dist layout).
// Anything under this prefix is a static asset whatever its extension.
const STATIC_PREFIXES = ["/assets/"];

// Extensions a browser may legitimately request from the portal origin. A path
// ending in one of these is an asset request: it is served from disk or it
// 404s, and it is never answered with the SPA shell.
//
// `.primary`, `.postgrest`, `.embed`, `.rate_limit` and friends are deliberately
// absent — that is the whole point of the list being an allowlist rather than
// "anything after a dot".
const STATIC_EXTENSIONS = new Set([
  ".js", ".mjs", ".cjs", ".css", ".map",
  ".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".avif", ".ico",
  ".woff", ".woff2", ".ttf", ".otf", ".eot",
  ".json", ".txt", ".webmanifest", ".xml",
  ".mp4", ".webm", ".mp3", ".wav", ".pdf",
]);

/** The trailing extension of the last path segment, lowercased, or "". */
function lastSegmentExtension(portalPath) {
  const segment = String(portalPath || "").split("/").pop() || "";
  const dot = segment.lastIndexOf(".");
  if (dot <= 0 || dot === segment.length - 1) return "";
  return segment.slice(dot).toLowerCase();
}

/**
 * Refused before anything else looks at it. Express 5 has already decoded
 * `req.path`, so `%2e%2e%2f` arrives here as `../`.
 */
export function isMalformedPortalPath(portalPath) {
  const value = String(portalPath || "");
  if (!value.startsWith("/")) return true;
  if (value.includes("\\")) return true;
  // Control characters, NUL and DEL included. Express 5 has already decoded the
  // path, so an encoded NUL or newline arrives here as the raw character.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(value)) return true;
  return value.split("/").some((segment) => segment === ".." || segment === ".");
}

/** A request for a file on disk: served by express.static, or 404. Never HTML. */
export function isPortalStaticAssetPath(portalPath) {
  const value = String(portalPath || "");
  if (STATIC_PREFIXES.some((prefix) => value.startsWith(prefix))) return true;
  return STATIC_EXTENSIONS.has(lastSegmentExtension(value));
}

/**
 * A navigation that should receive the SPA shell.
 *
 * The document check deliberately runs BEFORE the API check at the call sites:
 * many portal paths are legitimately both an SPA route and an API path
 * (`/control-plane/systems` is one), and pasting such a URL into the address
 * bar must open the portal rather than return JSON.
 */
export function isPortalDocumentRequest({ method, portalPath, accept = "", secFetchDest = "", secFetchMode = "" }) {
  if (String(method || "").toUpperCase() !== "GET") return false;
  if (isMalformedPortalPath(portalPath)) return false;
  if (isPortalStaticAssetPath(portalPath)) return false;

  return String(accept).toLowerCase().includes("text/html")
    || String(secFetchDest).toLowerCase() === "document"
    || String(secFetchMode).toLowerCase() === "navigate";
}

/**
 * The one call every caller should make.
 *
 * @returns {"malformed"|"static"|"document"|"api"|"unknown"}
 *   malformed — refuse.
 *   static    — hand to the static handler; a miss is a 404, never the shell.
 *   document  — serve the SPA shell.
 *   api       — hand to privilegeRouter (which then applies session + assertCan).
 *   unknown   — 404.
 */
export function classifyPortalRequest({ method, portalPath, accept = "", secFetchDest = "", secFetchMode = "" }) {
  if (isMalformedPortalPath(portalPath)) return "malformed";
  if (isPortalStaticAssetPath(portalPath)) return "static";
  if (isPortalDocumentRequest({ method, portalPath, accept, secFetchDest, secFetchMode })) return "document";
  if (isPrivPortalApiPath(portalPath)) return "api";
  return "unknown";
}

/** Strip the `/p/<token>` mount prefix from a full request path. */
export function toPortalRelativePath(fullPath, portalBasePath) {
  const value = String(fullPath || "");
  const base = String(portalBasePath || "").replace(/\/+$/, "");
  if (!base || !value.startsWith(base)) return value;
  const rest = value.slice(base.length);
  return rest.startsWith("/") ? rest : `/${rest}` ;
}
