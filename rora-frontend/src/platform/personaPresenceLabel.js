// Release 2.2.18 (owner item 20): the words for a persona's activity, from the server's `presence` (personaPresence.js).
// Pure, so node tests can pin it.
export function personaPresenceLabel(presence) {
  const status = String(presence?.status || presence || "").toLowerCase();
  if (status === "active" || status === "online") return "Active now";
  if (status === "idle" || status === "away") return "Idle";
  const at = Date.parse(String(presence?.lastActiveAt || presence?.last_active_at || ""));
  if (!Number.isFinite(at)) return status === "offline" ? "Offline" : "";
  const minutes = Math.max(0, Math.floor((Date.now() - at) / 60_000));
  if (minutes < 1) return "Active now";
  if (minutes < 60) return `Active ${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Active ${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days < 7 ? `Active ${days}d ago` : "Offline";
}
