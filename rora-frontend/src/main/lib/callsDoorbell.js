import { createSharedDoorbell } from "./doorbellPoll.js";
import { realtimeOpen, subscribeToIncomingCalls } from "./roraRealtimeAdapter.js";

// The `calls.incoming` doorbell, shared by every reader of the topic: the
// incoming-call island (`GET /calls/incoming`) and the open conversation's call
// controller (`GET /calls/active`). One subscription, so the topic's
// confirmation reaches both and each falls back to 60 s while it can ring
// (doorbellPoll.js). Two subscriptions of their own left the second reader at
// its old rate: `calls/active` every 30 s with a conversation open (2.2.19u).
export const callsDoorbell = createSharedDoorbell({ subscribe: (handlers) => subscribeToIncomingCalls(handlers), connected: realtimeOpen });
