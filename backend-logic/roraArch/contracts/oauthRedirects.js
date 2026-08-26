/**
 * OAuth redirect helpers
 *
 * OAuth callbacks execute on the backend origin. If redirect targets are
 * relative paths ("/app", "/login"), users can end up on the backend host
 * instead of the frontend SPA host. These helpers normalize redirect targets.
 */

function normalizeOrigin(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  return raw.replace(/\/+$/, "");
}

function isAbsoluteHttpUrl(value) {
  return /^https?:\/\//i.test(String(value || "").trim());
}

function isProtocolRelativeUrl(value) {
  return /^\/\//.test(String(value || "").trim());
}

/**
 * Anything carrying a URI scheme that is not http(s) — `javascript:`, `data:`,
 * `mailto:`, an app deep link.
 *
 * Callers already strip the dangerous ones before they get here, but this is
 * the last gate before a value becomes a Location header, so it refuses them
 * on its own rather than trusting that. Without it, `javascript:alert(1)` was
 * pasted onto the frontend origin as a path — harmless, but a redirect guard
 * that emits a value like that is one refactor away from not being harmless.
 */
function hasNonHttpScheme(value) {
  const raw = String(value || "").trim();
  if (!raw || raw.startsWith("/")) return false;
  const match = /^([a-z][a-z0-9+.-]*):/i.exec(raw);
  if (!match) return false;
  const scheme = match[1].toLowerCase();
  return scheme !== "http" && scheme !== "https";
}

function normalizePath(value, fallback = "/") {
  const raw = String(value || "").trim();
  if (!raw) return fallback;
  if (isProtocolRelativeUrl(raw)) return fallback;
  if (raw.startsWith("/")) return raw;
  return `/${raw.replace(/^\/+/, "")}`;
}

function frontendSafeFallback(pathname = "/") {
  const safePath = normalizePath(pathname, "/");
  const origin = getFrontendOrigin();
  return origin ? `${origin}${safePath}` : safePath;
}

export function getFrontendOrigin() {
  const candidates = [
    normalizeOrigin(process.env.FRONTEND_ORIGIN),
    normalizeOrigin(process.env.FRONTEND_URL),
  ];

  for (const candidate of candidates) {
    if (!candidate || !isAbsoluteHttpUrl(candidate)) continue;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue;
      return parsed.origin;
    } catch {
      // skip invalid env values
    }
  }

  return "";
}

export function resolveFrontendRedirectTarget(rawTarget, fallbackPath = "/") {
  const fallbackTarget = frontendSafeFallback(fallbackPath);
  const targetRaw = String(rawTarget || "").trim();
  const target = targetRaw || normalizePath(fallbackPath, "/");

  if (isProtocolRelativeUrl(target)) return fallbackTarget;
  if (hasNonHttpScheme(target)) return fallbackTarget;

  const frontendOrigin = getFrontendOrigin();

  if (isAbsoluteHttpUrl(target)) {
    try {
      const parsed = new URL(target);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return fallbackTarget;
      }
      if (!frontendOrigin) return fallbackTarget;
      if (parsed.origin !== frontendOrigin) return fallbackTarget;
      return `${frontendOrigin}${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      return fallbackTarget;
    }
  }

  const safePath = normalizePath(target, normalizePath(fallbackPath, "/"));
  return frontendOrigin ? `${frontendOrigin}${safePath}` : safePath;
}

export function appendQueryParams(rawUrl, params = {}) {
  const urlValue = String(rawUrl || "").trim();
  if (!urlValue) return urlValue;
  if (isProtocolRelativeUrl(urlValue)) {
    return appendQueryParams(frontendSafeFallback("/"), params);
  }

  const entries = Object.entries(params).filter(([, value]) => (
    value !== undefined && value !== null && String(value).trim() !== ""
  ));
  if (entries.length === 0) return urlValue;

  const absolute = isAbsoluteHttpUrl(urlValue);
  const parsed = absolute
    ? new URL(urlValue)
    : new URL(urlValue, "http://rora.local");

  for (const [key, value] of entries) {
    parsed.searchParams.set(key, String(value));
  }

  if (absolute) return parsed.toString();
  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}
