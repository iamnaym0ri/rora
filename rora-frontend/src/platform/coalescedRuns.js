/**
 * One run per key at a time, and at most one more after it.
 *
 * Requests that arrive while a key's run is going ask for a single trailing
 * run, however many of them there are; it starts only after the current run
 * ends, so it reads the newest state and its answer lands last. A run that
 * returns `false` says its work no longer applies (the conversation was left),
 * and no trailing run follows it. Every caller of a burst shares one promise.
 *
 * Used for doorbell-driven rereads of an open conversation (MessagesSection;
 * 8B: one incoming DM rang six doorbells and made five full loads at once).
 */
export function createCoalescedRuns() {
  const active = new Map();
  return function request(key, run) {
    const current = active.get(key);
    if (current) {
      current.again = true;
      return current.done;
    }
    const entry = { again: false, done: null };
    active.set(key, entry);
    entry.done = (async () => {
      try {
        let keepGoing = true;
        do {
          entry.again = false;
          keepGoing = (await run()) !== false;
        } while (keepGoing && entry.again);
      } finally {
        active.delete(key);
      }
    })();
    return entry.done;
  };
}
