const OAUTH_PENDING_KEY = "rora.oauth.pending";
const OAUTH_PENDING_TTL_MS = 15 * 60 * 1000;

function parsePending(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;

    const provider = String(parsed.provider || "").trim().toLowerCase();
    const intent = String(parsed.intent || "").trim().toLowerCase();
    const createdAt = Number(parsed.createdAt || 0);
    if (!provider || !intent || !Number.isFinite(createdAt) || createdAt <= 0) return null;

    if (Date.now() - createdAt > OAUTH_PENDING_TTL_MS) return null;
    return { provider, intent, createdAt };
  } catch {
    return null;
  }
}

export function setPendingOAuthIntent({ provider, intent }) {
  if (typeof window === "undefined") return;
  try {
    const payload = {
      provider: String(provider || "").trim().toLowerCase(),
      intent: String(intent || "").trim().toLowerCase(),
      createdAt: Date.now(),
    };
    if (!payload.provider || !payload.intent) return;
    window.sessionStorage.setItem(OAUTH_PENDING_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }
}

export function getPendingOAuthIntent() {
  if (typeof window === "undefined") return null;
  try {
    const parsed = parsePending(window.sessionStorage.getItem(OAUTH_PENDING_KEY));
    if (parsed) return parsed;
    window.sessionStorage.removeItem(OAUTH_PENDING_KEY);
    return null;
  } catch {
    return null;
  }
}

export function clearPendingOAuthIntent() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(OAUTH_PENDING_KEY);
  } catch {
    // ignore
  }
}
