// Refinement list 03 part 3 (owner, 22 Nov 2026): the held lists in Verses (a room's or DM's held messages, a
// discussion's held comments, held Reader profile and Verse settings changes) stop asking every 30 s when a doorbell
// can tell them. android's `held.text.changed` doorbell (main/lib/heldTextDoorbell.js, a createSharedDoorbell from
// main/lib/doorbellPoll.js) rings the sender's open held lists; this is how a held list uses it, kept free of React and
// of the app's modules so it runs under plain node.
//
// A held list reads (platform/useHeldText.js with useBackgroundRefresh):
//  - when it starts (useHeldText's own first read);
//  - on a ring and on every resync (the doorbell calls `refresh` for both: listenHeldText);
//  - when the app comes back to the foreground (useBackgroundRefresh: focus, visibility, resume);
//  - and as a fallback: every `liveMs` (60 s) while the doorbell is live (its topic confirmed, not refused, the stream
//    open), at its old rate `pollMs` (30 s) while it is not (no stream, or an API that refuses the topic).

/** The `useHeldText` option for a held list a doorbell can ring. */
export function heldTextReadOptions(doorbell, { liveMs, pollMs }) {
  let live = false;
  try { live = doorbell?.live?.() === true; } catch { live = false; }
  return { interval: live ? liveMs : pollMs };
}

/** Rings and resyncs read the held list again (`heldRef.current` is the useHeldText result). Returns the unlisten. */
export function listenHeldText(doorbell, heldRef) {
  return doorbell.listen(() => { void heldRef.current?.refresh?.(); });
}
