// List 04 item 2 (owner, 23 Nov: "idle readers"): what Main reads while a conversation sits open and nothing happens.
// The rule: a reader may lose its timer only if an event, a resume or a navigation covers every change it would
// catch; otherwise it keeps its rate. Never a missed ring or message. Pure, so node --test can hold the decisions.

// The thread list and Look Into: the list's own 60 s floor poll and the open conversation's 60 s floor read each
// refreshed them, so when the two timers met the pair was read twice within 2 s (and a skip of only a few seconds
// lets the timers meet again 5 s apart). The list keeps its own floor; a refresh asked for only by the conversation's
// floor read (no doorbell, no edit, no send) runs only when that floor has not read the list within its 60 s. Any
// other ask always reads.
export const LIST_FLOOR_MS = 60000;
export const FLOOR_LIST_REFRESH = "floor";

export function listRefreshNeeded({ floorOnly = false, lastListReadAt = 0, now = Date.now() } = {}) {
  return !floorOnly || now - (Number(lastListReadAt) || 0) >= LIST_FLOOR_MS;
}

// The DM island's own 90 s poll of the thread list takes a copy another reader checked recently. At 60 s it raced the
// Messages screen's 60 s floor: started while that read was still in flight, it saw the copy 60-64 s old and read the
// list again a second later (A16, 23 Nov: threads at 428 s and 429 s). 75 s still reads whenever no screen covers it
// (the island's own last read is 90 s old); a ring always reads.
export const ISLAND_THREADS_FRESH_MS = 75_000;

// Call history (the call cards in the open conversation): read when it opens (a navigation), on resume, on a local
// call change (historyRevision) and on the `calls.incoming` doorbell for this conversation. That topic carries every
// change of a Main call to every member of its thread (the caller too, after its ring: realtimeContract.js), so while
// it is live a Main conversation's completed history has no timer. A card still in progress keeps its 15 s refresh;
// Look Into conversations (Verse calls are not on the topic) and a doorbell that cannot ring keep 60 s.
export const CALL_HISTORY_ACTIVE_MS = 15000;
export const CALL_HISTORY_FALLBACK_MS = 60000;

/** The next timed read of the call history, in ms, or null when events, resume and navigation cover it. */
export function callHistoryDelay({ scope, doorbellLive = false, active = false, pages = 1 } = {}) {
  const n = Math.max(1, Math.floor(Number(pages)) || 1);
  if (active) return CALL_HISTORY_ACTIVE_MS * n;
  if (scope === "main" && doorbellLive) return null;
  return CALL_HISTORY_FALLBACK_MS * n;
}

/** Whether a `calls.incoming` ring (or a resync: null) concerns this conversation's history. */
export function callHistoryRing(data, threadId) {
  return data == null || data.threadId == null || String(data.threadId) === String(threadId);
}

// Settings (the DM island's "notify me of direct messages"): read when the island starts (opening the app), on
// resume, after the account's own change (useMainSettings marks the kept copy due) and every 5 minutes. A message
// ring and the island's 90 s poll take the kept copy: nothing else changes it from this device.
export const SETTINGS_REREAD_MS = 5 * 60 * 1000;

/** How fresh the kept settings must be for this island read: 0 = read now. */
export function settingsFreshMs({ due = false } = {}) {
  return due ? 0 : SETTINGS_REREAD_MS;
}
