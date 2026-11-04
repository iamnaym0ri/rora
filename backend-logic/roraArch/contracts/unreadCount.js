// A failed/malformed aggregate is unavailable, never evidence of zero unread.
// PostgreSQL bigint responses may be decimal strings; JSON coercions are not counts.
export function unreadCount(value) {
  const count = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0) {
    throw Object.assign(new Error("Unread count unavailable"), { code: "unread_count_unavailable" });
  }
  return count;
}
