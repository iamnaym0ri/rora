export const DEEP_LINK_RETURN_STATE_KEY = "roraDeepLinkReturn";
export const DEEP_LINK_RESTORE_STATE_KEY = "roraDeepLinkRestore";

const STORAGE_KEY = "rora.main.deepLinkOrigin";
const ORIGIN_TTL_MS = 10 * 60 * 1000;

function cleanPath(value) {
  const path = String(value || "").trim();
  if (!path.startsWith("/") || path.startsWith("//")) return "";
  return path;
}

function cleanState(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const next = { ...value };
  delete next[DEEP_LINK_RETURN_STATE_KEY];
  delete next[DEEP_LINK_RESTORE_STATE_KEY];
  return Object.keys(next).length > 0 ? next : null;
}

export function buildDeepLinkOrigin(location = {}, options = {}) {
  const path = cleanPath(
    `${location?.pathname || ""}${location?.search || ""}${location?.hash || ""}`
  );
  if (!path) return null;

  const scrollY = Number(options.scrollY);
  return {
    path,
    state: cleanState(location?.state),
    focusId: String(options.focusId || "").trim() || null,
    scrollY: Number.isFinite(scrollY) && scrollY >= 0 ? scrollY : null,
    ...(options.scrollOwner === 'verseHub' ? { scrollOwner: 'verseHub', accountId: String(options.accountId || '') } : {}),
    createdAt: Date.now(),
  };
}

export function normalizeDeepLinkOrigin(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const path = cleanPath(value.path);
  const createdAt = Number(value.createdAt);
  if (!path || !Number.isFinite(createdAt) || Date.now() - createdAt > ORIGIN_TTL_MS) return null;
  const scrollY = Number(value.scrollY);
  return {
    path,
    state: cleanState(value.state),
    focusId: String(value.focusId || "").trim() || null,
    scrollY: Number.isFinite(scrollY) && scrollY >= 0 ? scrollY : null,
    ...(value.scrollOwner === 'verseHub' ? { scrollOwner: 'verseHub', accountId: String(value.accountId || '') } : {}),
    createdAt,
  };
}

function storage() {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function readPendingDeepLinkOrigin({ consume = false } = {}) {
  const target = storage();
  if (!target) return null;
  try {
    const parsed = JSON.parse(target.getItem(STORAGE_KEY) || "null");
    const origin = normalizeDeepLinkOrigin(parsed);
    if (consume || !origin) target.removeItem(STORAGE_KEY);
    return origin;
  } catch {
    try {
      target.removeItem(STORAGE_KEY);
    } catch {
      // Storage cleanup is best-effort.
    }
    return null;
  }
}

export function rememberDeepLinkOrigin(origin) {
  const normalized = normalizeDeepLinkOrigin(origin);
  const target = storage();
  if (!normalized || !target) return normalized;

  try {
    const existing = readPendingDeepLinkOrigin();
    const next = existing?.path === normalized.path && (existing.focusId || existing.scrollOwner) && !normalized.focusId && !normalized.scrollOwner
      ? { ...normalized, focusId: existing.focusId, scrollY: existing.scrollY,
        ...(existing.scrollOwner ? { scrollOwner: existing.scrollOwner, accountId: existing.accountId } : {}) }
      : normalized;
    target.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return normalized;
  }
}

export function deepLinkDestinationState(origin, state = null) {
  const normalized = normalizeDeepLinkOrigin(origin);
  return {
    ...(state && typeof state === "object" && !Array.isArray(state) ? state : {}),
    ...(normalized ? { [DEEP_LINK_RETURN_STATE_KEY]: normalized } : {}),
  };
}

export function resolveDeepLinkOrigin(routeState = null) {
  return normalizeDeepLinkOrigin(routeState?.[DEEP_LINK_RETURN_STATE_KEY])
    || readPendingDeepLinkOrigin();
}

export function deepLinkRestoreState(origin) {
  const normalized = normalizeDeepLinkOrigin(origin);
  if (!normalized) return null;
  return restoreState(normalized);
}

// A mounted Verse owns this one-shot return for its entire visit. Validate the
// incoming handoff while it is fresh, then keep it only in the route's ref (not
// storage/history). Pending/external handoffs still use the ten-minute TTL.
export function createActiveDeepLinkReturn(origin) {
  let active = normalizeDeepLinkOrigin(origin);
  if (!active) return null;
  return () => {
    if (!active) return null;
    const destination = { path: active.path, state: restoreState(active) };
    active = null;
    return destination;
  };
}

function restoreState(normalized) {
  return {
    ...(normalized.state || {}),
    [DEEP_LINK_RESTORE_STATE_KEY]: {
      focusId: normalized.focusId,
      scrollY: normalized.scrollY,
      ...(normalized.scrollOwner ? { scrollOwner: normalized.scrollOwner, accountId: normalized.accountId } : {}),
      createdAt: Date.now(),
    },
  };
}

export function isVerseDeepLinkPath(pathname = "") {
  return /^\/verse\/[^/]+/i.test(String(pathname || ""));
}
