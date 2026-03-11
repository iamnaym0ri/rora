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

export function getFrontendOrigin() {
  const explicitOrigin = normalizeOrigin(process.env.FRONTEND_ORIGIN);
  if (explicitOrigin) return explicitOrigin;

  const frontendUrl = normalizeOrigin(process.env.FRONTEND_URL);
  if (frontendUrl) return frontendUrl;

  return "";
}

export function resolveFrontendRedirectTarget(rawTarget, fallbackPath = "/") {
  const fallback = String(fallbackPath || "/").trim() || "/";
  const target = String(rawTarget || fallback).trim() || fallback;

  if (isAbsoluteHttpUrl(target)) return target;
  if (!target.startsWith("/")) return target;

  const origin = getFrontendOrigin();
  if (!origin) return target;
  return `${origin}${target}`;
}

export function appendQueryParams(rawUrl, params = {}) {
  const urlValue = String(rawUrl || "").trim();
  if (!urlValue) return urlValue;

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
