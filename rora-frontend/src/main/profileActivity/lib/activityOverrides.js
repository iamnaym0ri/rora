// What a person's profile activity read (`GET /rora/main/profile/:id/activity`) changes in the activity the
// profile shows. Plain functions so the rules are testable without React.

// Release 2.2.19 (owner item 16): what another person shares. The profile read carries no linked connectors, only
// the activity read does, and the server leaves a key out when the person keeps it private. So a fresh read sets
// each of these as read, absent included: turning sharing off clears the card at the next read instead of the old
// card staying until the base profile changed.
export const SHARED_CONNECTOR_KEYS = ["connectorActivity", "linkedConnectors"];

const isRecord = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

export function applyActivityRead(previous, fresh, { isSelf = false } = {}) {
  const next = { ...(previous || {}) };
  if (isRecord(fresh?.verseActivity)) next.verseActivity = fresh.verseActivity;
  if (!isSelf) for (const key of SHARED_CONNECTOR_KEYS) next[key] = isRecord(fresh?.[key]) ? fresh[key] : null;
  if (isRecord(fresh?.friendsActivity)) next.friendsActivity = fresh.friendsActivity;
  return next;
}

// A reload of the same person's profile (pull to refresh) replaces the base activity. What they share stays as last
// read until the activity read that follows answers, so the card never flashes "private" in between.
export function keepSharedConnectors(previous, { isSelf = false } = {}) {
  if (isSelf || !previous) return {};
  const kept = {};
  for (const key of SHARED_CONNECTOR_KEYS) if (key in previous) kept[key] = previous[key];
  return kept;
}
