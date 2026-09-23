// WKWebView's capacitor://localhost URL has the string origin "null".
// Construct only this trusted bundled origin from its parts; never treat every
// opaque origin (file:, data:, another custom host) as the same application.
export function navigationBaseUrl(location = typeof window === "undefined" ? null : window.location) {
  if (location?.protocol === "capacitor:" && location?.hostname === "localhost" && !location?.port) return "capacitor://localhost";
  return location?.origin || "";
}

const DISALLOWED_PROTOCOL_RE = /^(javascript|data|vbscript|file):/i;
const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);

function normalizeOrigin(origin) {
  return String(origin || "").trim().toLowerCase();
}

export function parseAllowedOrigins(value) {
  const values = Array.isArray(value) ? value : String(value || "").split(",");
  return Array.from(
    new Set(
      values
        .map((entry) => normalizeOrigin(entry))
        .filter(Boolean)
    )
  );
}

export function getSafeNavigationTarget(rawValue, options = {}) {
  if (typeof window === "undefined") return null;

  const raw = String(rawValue || "").trim();
  if (!raw || DISALLOWED_PROTOCOL_RE.test(raw)) return null;

  let parsed;
  try {
    parsed = new URL(raw, navigationBaseUrl());
  } catch {
    return null;
  }

  const bundledLocal = navigationBaseUrl() === "capacitor://localhost" && parsed.protocol === "capacitor:" && parsed.host === "localhost";
  if ((!ALLOWED_PROTOCOLS.has(parsed.protocol) && !bundledLocal) || parsed.username || parsed.password) return null;

  const sameOrigin = normalizeOrigin(bundledLocal ? "capacitor://localhost" : parsed.origin) === normalizeOrigin(navigationBaseUrl());
  const requireSameOrigin = options.requireSameOrigin === true;
  const allowExternal = options.allowExternal !== false;
  const allowedOrigins = parseAllowedOrigins(options.allowedOrigins || []);

  if (!sameOrigin) {
    if (requireSameOrigin || !allowExternal) return null;
    if (allowedOrigins.length > 0 && !allowedOrigins.includes(normalizeOrigin(parsed.origin))) {
      return null;
    }
  }

  return {
    href: parsed.href,
    origin: parsed.origin,
    pathname: parsed.pathname,
    search: parsed.search,
    hash: parsed.hash,
    sameOrigin,
  };
}

export function toClientPath(target) {
  if (!target) return "/";
  return `${target.pathname || "/"}${target.search || ""}${target.hash || ""}`;
}
