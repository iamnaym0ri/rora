// Release 2.2.19 (owner item 19, "the settings can't even load"): one read that a Verse Settings section needs, loaded
// the first time a section that needs it opens, never before, and failing on its own.
//
// Before, the page waited on one serial gate (metadata, then settings-root, then a joined-list/joined/hub fallback
// whose result nothing read) and every other section's data loaded on mount as well, the whole Main cockpit included.
// One failure blanked all six sections. Now each read is its own store: `want()` starts it once, `reload()` retries it,
// and a section shows only its own reads' state (sectionLoads.js).
//
// States: idle (never asked) → loading → ready | error. A reload of data already shown keeps it on screen
// (`refreshing`) so an Archive or a Retry doesn't swap the section for a spinner. `reset()` (a session boundary)
// forgets everything and invalidates any read still in flight.

const IDLE = Object.freeze({ status: "idle", data: undefined, error: "", refreshing: false });

export function createLazyResource(load, { errorMessage = (error) => error?.message || "Could not load this." } = {}) {
  let state = IDLE;
  let sequence = 0;
  const listeners = new Set();

  const publish = (next) => {
    state = Object.freeze({ ...state, ...next });
    for (const listener of [...listeners]) listener();
  };

  const run = async () => {
    const mine = ++sequence;
    const hadData = state.status === "ready";
    publish(hadData ? { refreshing: true, error: "" } : { status: "loading", error: "", refreshing: false });
    try {
      const data = await load();
      if (mine !== sequence) return state;
      publish({ status: "ready", data, error: "", refreshing: false });
    } catch (error) {
      if (mine !== sequence) return state;
      // A failed refresh of data already on screen keeps that data and reports the failure beside it.
      publish(hadData
        ? { status: "ready", refreshing: false, error: errorMessage(error) }
        : { status: "error", data: undefined, refreshing: false, error: errorMessage(error) });
    }
    return state;
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    // Starts the read if it was never asked for. A read that failed stays failed until `reload()` (its Retry).
    want() {
      if (state.status === "idle") return run();
      return Promise.resolve(state);
    },
    reload: run,
    // Replaces the loaded data in place (a local edit the server has confirmed).
    update(updater) {
      if (state.status !== "ready") return;
      publish({ data: typeof updater === "function" ? updater(state.data) : updater });
    },
    reset() {
      sequence += 1;
      publish(IDLE);
    },
  };
}
