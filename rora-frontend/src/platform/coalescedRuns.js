/**
 * One run per key at a time, and at most one more after it.
 *
 * Requests that arrive while a key's run is going ask for a single trailing
 * run, however many of them there are; it starts only after the current run
 * ends, so it reads the newest state and its answer lands last. A run that
 * returns `false` says its work no longer applies (the conversation was left),
 * and no trailing run follows it. Every caller of a burst shares one promise.
 *
 * With `leadingMs`, the first run of a burst waits that long first, so
 * requests that ring together (an insert and its read marker) share it.
 *
 * Used for doorbell-driven rereads of an open conversation (MessagesSection;
 * 8B: one incoming DM rang six doorbells and made five full loads at once).
 */
export function createCoalescedRuns({ leadingMs = 0, wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) } = {}) {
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
      // A run that throws still owes the requests that waited on it their
      // trailing run; only the last run's failure is reported.
      let failure = null;
      try {
        if (leadingMs > 0) await wait(leadingMs);
        let keepGoing = true;
        do {
          entry.again = false;
          try {
            keepGoing = (await run()) !== false;
            failure = null;
          } catch (error) {
            failure = error;
            keepGoing = true;
          }
        } while (keepGoing && entry.again);
      } finally {
        active.delete(key);
      }
      if (failure) throw failure;
    })();
    return entry.done;
  };
}
