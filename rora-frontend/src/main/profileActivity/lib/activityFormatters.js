export function formatRelativeTimeShort(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const diffMs = Date.now() - date.getTime();
  const seconds = Math.max(0, Math.floor(diffMs / 1000));

  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 172800) return "yesterday";
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d`;
  if (seconds < 2419200) return `${Math.floor(seconds / 604800)}w`;

  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function isRelativeTimeShortLabel(value = "") {
  const text = String(value || "").trim().toLowerCase();
  if (!text) return false;
  if (text === "yesterday") return true;
  return /^\d+\s*[smhdw]$/.test(text);
}

export function formatVerseLabel(verseKey = "") {
  const raw = String(verseKey || "").trim();
  if (!raw) return "Verse";
  return raw
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function formatFriendActionLine(row = {}) {
  const action = String(row.action || "").trim();
  const detail = String(row.detail || "").trim();
  if (!action && !detail) return "Recent activity";
  if (!detail) return action;
  if (!action) return detail;
  return `${action} · ${detail}`;
}

export function formatConnectorState(row = {}) {
  if (row.isPlaying) return "Listening now";
  if (row.trackTitle) return "Last played";
  return "Recent";
}
