// Release 2.2.19q (list 01 item 6): the typing indicator's rules, kept free of
// imports so they can be tested on their own (useThreadTyping.js).
export const TYPING_SEND_EVERY_MS = 3000;
export const TYPING_DEFAULT_EXPIRY_MS = 6000;
export const TYPING_MAX_EXPIRY_MS = 10000;

export function typingLabel(typers) {
  const names = (typers || []).map((row) => String(row.displayName || "").trim() || "Someone");
  if (names.length === 0) return "";
  if (names.length === 1) return `${names[0]} is typing`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing`;
  return `${names[0]}, ${names[1]} and others are typing`;
}

// What the typing route's refusals mean (list 01 correction). A 404 with no
// code is a server without the route: sending stops for the app session. A 404
// `thread_not_found` is a thread we are no longer in, or that was deleted:
// pings stop for that thread only. Anything else is a passing failure.
export function createTypingSendGate() {
  let routeMissing = false;
  let closed = new Set();
  return {
    allows: (threadId) => !routeMissing && threadId != null && !closed.has(String(threadId)),
    refused(threadId, error) {
      if (Number(error?.response?.status) !== 404) return;
      if (error?.response?.data?.code === "thread_not_found") closed.add(String(threadId));
      else routeMissing = true;
    },
    // Another account's threads are its own (the session boundary resets it).
    resetThreads() { closed = new Set(); },
    get routeMissing() { return routeMissing; },
  };
}
