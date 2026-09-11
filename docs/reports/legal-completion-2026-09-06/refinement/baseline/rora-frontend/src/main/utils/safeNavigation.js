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
    parsed = new URL(raw, window.location.origin);
  } catch {
    return null;
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) return null;

  const sameOrigin = normalizeOrigin(parsed.origin) === normalizeOrigin(window.location.origin);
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
