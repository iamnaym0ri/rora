// WKWebView can give a capacitor:// document the string origin "null".
// Construct only a trusted bundled origin from its parts: localhost, or the host
// the iOS build serves its document from (the app host, so the API's cookies
// are first-party there; WKWebView refuses them as third-party on localhost).
// Never treat every opaque origin (file:, data:, another custom host) as the
// same application.
function configuredIosHost() {
  try { return String(import.meta.env.VITE_MOBILE_IOS_HOST || ""); } catch { return ""; }
}
const BUNDLED_HOSTS = Object.freeze(["localhost", configuredIosHost()].filter(Boolean));

export function navigationBaseUrl(location = typeof window === "undefined" ? null : window.location, bundledHosts = BUNDLED_HOSTS) {
  if (location?.protocol === "capacitor:" && bundledHosts.includes(location?.hostname) && !location?.port) return `capacitor://${location.hostname}`;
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

  const base = navigationBaseUrl(undefined, options.bundledHosts);
  let parsed;
  try {
    parsed = new URL(raw, base);
  } catch {
    return null;
  }

  const bundledLocal = base.startsWith("capacitor://") && parsed.protocol === "capacitor:" && `capacitor://${parsed.host}` === base;
  if ((!ALLOWED_PROTOCOLS.has(parsed.protocol) && !bundledLocal) || parsed.username || parsed.password) return null;

  const sameOrigin = normalizeOrigin(bundledLocal ? base : parsed.origin) === normalizeOrigin(base);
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
