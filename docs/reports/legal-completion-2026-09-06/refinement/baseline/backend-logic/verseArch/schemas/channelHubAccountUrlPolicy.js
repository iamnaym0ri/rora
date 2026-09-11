const ALLOWED_ABSOLUTE_PROTOCOLS = new Set(["http:", "https:"]);

function hasUnsafeUrlChar(value) {
  for (const ch of String(value || "")) {
    const code = ch.charCodeAt(0);
    if (code <= 32 || code === 127 || ch === "\"" || ch === "'" || ch === "\\") return true;
  }
  return false;
}

function cleanRawUrl(value) {
  if (typeof value !== "string") return "";
  return value.trim();
}

export function normalizeChannelHubAccountUrl(value, { allowRelative = true } = {}) {
  const raw = cleanRawUrl(value);
  if (!raw) return "";
  if (hasUnsafeUrlChar(raw)) return null;

  if (allowRelative && raw.startsWith("/") && !raw.startsWith("//")) {
    return raw;
  }

  if (raw.startsWith("//")) return null;

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }

  if (!ALLOWED_ABSOLUTE_PROTOCOLS.has(parsed.protocol)) return null;
  if (parsed.username || parsed.password) return null;
  return raw;
}

export function isSafeChannelHubAccountMediaUrl(value) {
  return normalizeChannelHubAccountUrl(value, { allowRelative: true }) !== null;
}

export function isSafeChannelHubAccountLinkUrl(value) {
  const normalized = normalizeChannelHubAccountUrl(value, { allowRelative: true });
  return typeof normalized === "string" && normalized.length > 0;
}
