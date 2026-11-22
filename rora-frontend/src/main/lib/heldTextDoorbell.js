import { createSharedDoorbell } from "./doorbellPoll.js";
import { realtimeOpen, subscribeToHeldText } from "./roraRealtimeAdapter.js";

// Refinement list 03 part 2: `held.text.changed` rings the sender's open held
// lists (Main and Look Into DMs), which then read `GET /held-text` again; their
// 30 s poll becomes 60 s while this doorbell can ring (doorbellPoll.js).
export const HELD_TEXT_POLL_MS = 30_000;
export const HELD_TEXT_FALLBACK_MS = 60_000;
export const heldTextDoorbell = createSharedDoorbell({ subscribe: (handlers) => subscribeToHeldText(handlers), connected: realtimeOpen });
