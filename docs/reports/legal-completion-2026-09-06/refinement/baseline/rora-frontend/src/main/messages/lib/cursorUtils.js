export function buildCursor(createdAt, id) {
  if (!createdAt || id == null) return null;
  return `${createdAt}|${id}`;
}

export function parseCursor(cursor) {
  if (!cursor) return null;
  const idx = String(cursor).lastIndexOf("|");
  if (idx < 0) return { ts: String(cursor), id: null };
  return {
    ts: String(cursor).slice(0, idx),
    id: String(cursor).slice(idx + 1),
  };
}

export function dedupeById(rows = [], idKeys = ["id", "messageId"]) {
  const out = new Map();
  for (const row of rows || []) {
    if (!row || typeof row !== "object") continue;
    let found = null;
    for (const key of idKeys) {
      if (row[key] == null) continue;
      found = String(row[key]);
      break;
    }
    if (!found) continue;
    out.set(found, row);
  }
  return [...out.values()];
}

export function firstTextId(...values) {
  for (const value of values) {
    if (value == null) continue;
    const next = String(value).trim();
    if (next) return next;
  }
  return "";
}

export function dateKeyFromIso(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  // Conversation days are calendar days for the person reading them. UTC
  // grouping split late-evening messages into tomorrow for users west of UTC.
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function formatDateHeading(value, nowValue = Date.now()) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date(nowValue);
  if (!Number.isNaN(now.getTime())) {
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const difference = Math.round((today.getTime() - day.getTime()) / 86_400_000);
    if (difference === 0) return "Today";
    if (difference === 1) return "Yesterday";
  }
  return d.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatMessageTime(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}
