// No payloads, credentials or mutation callbacks are retained. An opaque
// in-memory operation key can correlate an existing status receipt; it never
// changes the durable journal or determines whether a resend is allowed.
// A retry can invoke only a currently mounted, explicitly registered read owner
// or the caller-supplied public connection check. Nothing replays Axios config.
export function createServiceNoticeStore() {
  const listeners = new Set(), owners = new Map(), failures = new Map(), successes = new Map();
  let sequence = 0, generation = 0, dismissed = false, busy = false, flight = null;
  let snapshot = { failures: [], dismissed: false, busy: false, revision: 0 };
  const publish = () => {
    if (!failures.size) dismissed = false;
    snapshot = { failures: [...failures.values()], dismissed, busy, revision: snapshot.revision + 1 };
    for (const listener of listeners) listener();
  };
  const valid = ticket => ticket && ticket.generation === generation
    && (!ticket.owner || owners.get(ticket.path) === ticket.owner);
  const store = {
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    getSnapshot: () => snapshot,
    registerRead(path, run) {
      const owner = { run };
      owners.set(path, owner);
      return () => {
        if (owners.get(path) === owner) owners.delete(path);
        for (const [key, failure] of failures) if (failure.ticket.owner === owner) failures.delete(key);
        publish();
      };
    },
    begin({ path, method = 'get', check = false, query = '', operationKey = null, returnFocus = null }) {
      method = method.toLowerCase();
      return { path, method, check, sequence: ++sequence, generation, operationKey, returnFocus,
        key: `${method}:${path}:${query}:${operationKey || ''}`, owner: method === 'get' ? owners.get(path) : null };
    },
    fail(ticket, details) {
      if (!valid(ticket) || ticket.check) return;
      if (!details?.notify) {
        // A definitive safe-read reply replaces its older outage, even when
        // it refuses access or asks the caller to wait. This is presentation
        // settlement only: no mutation/journal outcome is inferred.
        if (['get', 'head', 'options'].includes(ticket.method)
          && details?.status >= 400 && details.status < 500 && !details.infrastructure) store.succeed(ticket);
        return;
      }
      if ((ticket.operationKey && ticket.sequence <= (successes.get(`operation:${ticket.operationKey}`) || 0))
        || ticket.sequence <= (ticket.owner?.lastSuccess || 0)
        || ticket.sequence <= (successes.get(ticket.key) || 0)) return;
      const previous = failures.get(ticket.key);
      if (previous && previous.ticket.sequence > ticket.sequence) return;
      if (ticket.owner) for (const [key, failure] of failures) {
        if (failure.ticket.owner === ticket.owner && failure.ticket.sequence < ticket.sequence) failures.delete(key);
      }
      // Bound background fan-out, retaining the affected visible owners first.
      if (!previous && failures.size >= 24) return;
      failures.set(ticket.key, { ticket, details });
      publish();
    },
    succeed(ticket) {
      if (!valid(ticket) || ticket.check) return;
      successes.set(ticket.key, Math.max(ticket.sequence, successes.get(ticket.key) || 0));
      if (ticket.owner) ticket.owner.lastSuccess = Math.max(ticket.sequence, ticket.owner.lastSuccess || 0);
      while (successes.size > 256) successes.delete(successes.keys().next().value);
      let changed = false;
      for (const [key, failure] of failures) {
        if ((key === ticket.key || (ticket.owner && ticket.owner === failure.ticket.owner))
          && ticket.sequence > failure.ticket.sequence) { failures.delete(key); changed = true; }
      }
      if (changed) publish();
    },
    receipt(ticket, operationKey) {
      if (!valid(ticket) || ticket.method !== 'get' || !operationKey) return;
      successes.set(`operation:${operationKey}`, ticket.sequence);
      while (successes.size > 256) successes.delete(successes.keys().next().value);
      let changed = false;
      for (const [key, failure] of failures) {
        if (failure.ticket.operationKey === operationKey && failure.ticket.sequence < ticket.sequence) {
          failures.delete(key); changed = true;
        }
      }
      if (changed) publish();
    },
    dismiss() { dismissed = true; publish(); },
    open() { dismissed = false; publish(); },
    reset() { generation += 1; failures.clear(); successes.clear(); busy = false; flight = null; publish(); },
    retry(checkConnection) {
      if (flight) return flight;
      const version = generation, pending = [...failures.values()];
      if (!pending.length) return Promise.resolve();
      busy = true; publish();
      const task = (async () => {
        const reads = new Set();
        let needsCheck = false;
        for (const { ticket } of pending) {
          if (!valid(ticket)) continue;
          if (ticket.method === 'get' && ticket.owner) reads.add(ticket.owner);
          else needsCheck = true;
        }
        await Promise.allSettled([...reads].map(owner => Promise.resolve().then(() => {
          if (version === generation && [...owners.values()].includes(owner)) return owner.run();
        })));
        if (needsCheck && version === generation) {
          try {
            await checkConnection();
            if (version !== generation) return;
            for (const failure of pending) {
              if (failure.ticket.owner) continue;
              // A later failure cannot be cleared by an earlier check.
              if (failures.get(failure.ticket.key) === failure) failures.delete(failure.ticket.key);
            }
          } catch (error) {
            // A check can discover stronger/current evidence (for example a
            // reachable API returning 503 after an uncertain send). Update
            // only that snapshot's notice; never retry or resolve the action.
            if (version !== generation || !error?.roraServiceError?.notify) return;
            for (const failure of pending) {
              if (!failure.ticket.owner && failures.get(failure.ticket.key) === failure) {
                failures.set(failure.ticket.key, { ...failure, details: error.roraServiceError });
              }
            }
          }
        }
      })().finally(() => {
        if (version !== generation) return;
        busy = false; flight = null; publish();
      });
      flight = task;
      return task;
    },
  };
  return store;
}

export const serviceNotices = createServiceNoticeStore();
