import { RECOVERY_KEY } from './recoveryStore.js';

// Native apps have one bundled document. localStorage is the synchronous
// working copy; only a strict transaction completion acknowledges persistence.
// Restore the committed copy at launch, including an empty journal. Import
// legacy storage once; never delete it before the import has committed.
export function createDurableRecoveryStorage({ storage, indexedDB, timeoutMs = 10_000 } = {}) {
  let database, available = false, failed = false, revision = 0, committed = 0;
  let latest, running = false;
  const waiters = new Set();
  const error = () => new Error('Recovery storage is unavailable.');
  const finishWaiters = () => {
    for (const waiter of waiters) {
      if (failed || waiter.revision <= committed) {
        waiters.delete(waiter); waiter.resolve(!failed);
      }
    }
  };
  const fail = () => { failed = true; finishWaiters(); };
  function transaction(mode, apply) {
    return new Promise((resolve, reject) => {
      let tx, timer, value;
      try {
        tx = database.transaction('journal', mode, mode === 'readwrite' ? { durability: 'strict' } : undefined);
        if (mode === 'readwrite' && tx.durability !== 'strict') { tx.abort(); reject(error()); return; }
        timer = setTimeout(() => { try { tx.abort(); } catch { /* already closed */ } reject(error()); }, timeoutMs);
        tx.oncomplete = () => { clearTimeout(timer); resolve(value); };
        tx.onabort = () => { clearTimeout(timer); reject(error()); };
        apply(tx.objectStore('journal'), result => { value = result; });
      } catch { clearTimeout(timer); try { tx?.abort(); } catch { /* already closed */ } reject(error()); }
    });
  }
  const commit = raw => transaction('readwrite', store => store.put({ raw }, 'current'));
  const ready = (async () => {
    try {
      if (!storage || !indexedDB) throw error();
      database = await new Promise((resolve, reject) => {
        const request = indexedDB.open('rora.recovery.durable.v1', 1);
        let expired = false;
        const timer = setTimeout(() => { expired = true; reject(error()); }, timeoutMs);
        request.onupgradeneeded = () => request.result.createObjectStore('journal');
        request.onerror = request.onblocked = () => { clearTimeout(timer); expired = true; reject(error()); };
        request.onsuccess = () => { clearTimeout(timer); if (expired) request.result.close(); else resolve(request.result); };
      });
      database.onversionchange = () => { fail(); database.close(); };
      const saved = await transaction('readonly', (store, set) => {
        const request = store.get('current'); request.onsuccess = () => set(request.result);
      });
      if (saved !== undefined && (!Object.hasOwn(saved, 'raw') || (saved.raw !== null && typeof saved.raw !== 'string'))) throw error();
      latest = saved === undefined ? storage.getItem(RECOVERY_KEY) : saved.raw;
      if (latest != null) {
        const value = JSON.parse(latest);
        if (value?.v !== 1 || !Array.isArray(value.rows)) throw error();
      }
      if (saved === undefined) await commit(latest);
      if (latest == null) storage.removeItem(RECOVERY_KEY);
      else storage.setItem(RECOVERY_KEY, latest);
      available = true;
      return true;
    } catch { fail(); return false; }
  })();
  async function drain() {
    if (running) return;
    running = true;
    try {
      while (!failed && committed < revision) {
        const checkpoint = revision, raw = latest;
        await commit(raw);
        committed = checkpoint;
        finishWaiters();
      }
    } catch { fail(); }
    finally { running = false; }
  }
  function update(key, raw) {
    if (key !== RECOVERY_KEY || !available || failed) throw error();
    if (raw == null) storage.removeItem(key); else storage.setItem(key, raw);
    latest = raw; revision += 1;
    // Coalesce same-turn changes; no timed delay and no readback-based ack.
    queueMicrotask(() => { void drain(); });
  }
  return {
    ready,
    getItem: key => storage?.getItem(key) ?? null,
    setItem: (key, raw) => update(key, raw),
    removeItem: key => update(key, null),
    async flush() {
      if (!await ready || failed) return false;
      if (committed >= revision) return true;
      return new Promise(resolve => { waiters.add({ revision, resolve }); void drain(); });
    },
  };
}
