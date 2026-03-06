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
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

export function formatDateHeading(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
