// App-origin private drafts and submission metadata. Never credentials, file
// bytes, signed media URLs, conversations, or feed snapshots.
export const RECOVERY_KEY = 'rora.recovery.v1';
export const RECOVERY_TTL = 7 * 86400_000;
export function attachRecoveryBoundary(store, boundary) {
  return boundary.onReset(({ previousAccount, nextAccount }) => {
    if (!nextAccount || (previousAccount && String(previousAccount) !== String(nextAccount))) store.clear();
    else store.retainAccount(nextAccount);
  });
}
export function createRecoveryStore({ storage, now = Date.now, maxBytes = 768 * 1024, maxRows = 50 } = {}) {
  let blocked = false;
  const read = () => {
    try {
      const raw = storage?.getItem(RECOVERY_KEY);
      if (!raw) return [];
      if (raw.length * 2 > maxBytes) { blocked = true; return []; }
      const parsed = JSON.parse(raw);
      if (parsed.v !== 1) { blocked = true; return []; }
      if (!Array.isArray(parsed.rows)) throw new Error('corrupt');
      return parsed.rows.filter(row => row && typeof row.key === 'string' && Number(row.account) > 0
        && Number.isFinite(row.at) && row.at <= now() && row.at + RECOVERY_TTL > now()).slice(-maxRows);
    } catch { return []; }
  };
  const write = rows => {
    if (blocked || !storage) return false;
    try {
      let raw = JSON.stringify({ v: 1, rows });
      // Draft LRU eviction only. Never evict an unresolved submission to admit
      // another send: storage must succeed before network dispatch.
      while (rows.length > maxRows || raw.length * 2 > maxBytes) {
        const index = rows.findIndex(row => row.type === 'draft');
        if (index < 0) return false;
        rows.splice(index, 1);
        raw = JSON.stringify({ v: 1, rows });
      }
      storage.setItem(RECOVERY_KEY, raw);
      return true;
    } catch { return false; }
  };
  return {
    // Synchronous reads are a working copy, not a disk acknowledgement.
    flush: () => storage?.flush ? storage.flush() : Promise.resolve(true),
    get(account, key) { return read().find(row => String(row.account) === String(account) && row.key === key)?.value ?? null; },
    // Every saved row of this account whose key starts with the prefix (oldest
    // first), so one conversation can hold several independent submissions.
    entries(account, prefix) {
      return read().filter(row => String(row.account) === String(account) && row.key.startsWith(prefix))
        .map(row => ({ key: row.key, at: row.at, value: row.value }));
    },
    put(account, key, value, type = 'draft') {
      if (!Number.isSafeInteger(Number(account)) || Number(account) <= 0 || !key) return false;
      const rows = read().filter(row => !(String(row.account) === String(account) && row.key === key));
      const row = { account: Number(account), key, type, at: now(), value };
      if (JSON.stringify(row).length > 300 * 1024) return false;
      rows.push(row);
      return write(rows) && read().some(saved => saved.account === row.account && saved.key === key);
    },
    remove(account, key) { return write(read().filter(row => !(String(row.account) === String(account) && row.key === key))); },
    clearAccount(account) { return write(read().filter(row => String(row.account) !== String(account))); },
    retainAccount(account) { return write(read().filter(row => String(row.account) === String(account))); },
    clear() { blocked = false; try { storage?.removeItem(RECOVERY_KEY); } catch { /* no private state is read */ } },
  };
}
