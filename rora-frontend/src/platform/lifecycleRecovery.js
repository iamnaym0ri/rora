// Orchestration only. NativePlatformBridge remains the sole OS listener owner.
export function createLifecycleRecovery({ boundary, refresh, reconcilePush, replay,
  resumeRealtime, suspendRealtime, setMediaActive, cancelTransfers = () => {},
  timeoutMs = 20_000 } = {}) {
  let active = true, online = true, disposed = false, epoch = 0, flight = null;
  function suspend() {
    epoch += 1;
    flight?.cancel(); flight = null;
    setMediaActive(false); cancelTransfers(); suspendRealtime();
  }
  function resume() {
    if (disposed || !active || !online) return Promise.resolve('suspended');
    if (flight) return flight.promise;
    const version = boundary.capture(), started = epoch;
    const valid = () => !disposed && active && online && epoch === started && boundary.current(version);
    const record = {};
    const cancelled = new Promise(resolve => { record.cancel = () => resolve('superseded'); });
    let timer;
    const timeout = new Promise(resolve => { timer = setTimeout(() => { epoch += 1; resolve('timeout'); }, timeoutMs); });
    const run = async () => {
      const user = await refresh();
      if (!valid()) return 'superseded';
      if (!user) { suspendRealtime(); return 'auth_pending'; }
      resumeRealtime(); setMediaActive(true);
      await reconcilePush();
      if (!valid()) return 'superseded';
      await replay();
      return valid() ? 'ready' : 'superseded';
    };
    record.promise = Promise.race([Promise.resolve().then(run), timeout, cancelled])
      .catch(() => 'retryable').finally(() => { clearTimeout(timer); if (flight === record) flight = null; });
    flight = record;
    return record.promise;
  }
  return {
    resume,
    setActive(value) { active = Boolean(value); if (!active) { suspend(); return Promise.resolve('suspended'); } return resume(); },
    setOnline(value) { online = Boolean(value); if (!online) { suspend(); return Promise.resolve('offline'); } return resume(); },
    invalidate: suspend,
    dispose() { disposed = true; suspend(); },
  };
}

// Bounded same-generation /me coalescing. The response is applied only while
// current; cancelling one obsolete flight cannot clear a newer one's slot.
export function createSessionRefresh({ boundary, timeoutMs = 10_000 } = {}) {
  let flight = null;
  return function refresh(load, apply, failure) {
    const generation = boundary.capture();
    if (flight?.generation === generation) return flight.promise;
    flight?.controller.abort();
    const controller = new AbortController(), record = { generation, controller };
    let timer, expired = false;
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => {
      expired = true; controller.abort(); reject(Object.assign(new Error('Session refresh timed out'), { code: 'ETIMEDOUT' }));
    }, timeoutMs); });
    record.promise = Promise.race([Promise.resolve().then(() => load(controller.signal)), timeout])
      .then(value => !expired && boundary.current(generation) ? apply(value) : null)
      .catch(error => boundary.current(generation) ? failure(error) : null)
      .finally(() => { clearTimeout(timer); if (flight === record) flight = null; });
    flight = record;
    return record.promise;
  };
}
