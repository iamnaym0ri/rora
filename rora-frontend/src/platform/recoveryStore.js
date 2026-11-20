// App-origin private drafts and submission metadata. Never credentials, file
// bytes, signed media URLs, conversations, or feed snapshots.
export const RECOVERY_KEY = 'rora.recovery.v1';
export const RECOVERY_TTL = 7 * 86400_000;
// 2.2.19n addendum (owner, 20 Nov: "yes keep drafts per account"): with several accounts on one device (the account
// switch), each keeps its own unsent work here. Every row already carries its account and every read is of the
// signed-in account, so switching accounts erases nothing: the account left keeps its drafts for when it comes back,
// and the account shown sees only its own. Leaving an account with none taking its place (Log out, a session that
// ended, an account that is gone) erases that account's rows only. Before, any change of account erased everything,
// and each launch erased every other account's rows.
export function attachRecoveryBoundary(store, boundary) {
  return boundary.onReset(({ previousAccount, nextAccount }) => {
    if (!nextAccount && previousAccount) store.clearAccount(previousAccount);
  });
}
export function createRecoveryStore({ storage, now = Date.now, maxBytes = 768 * 1024, maxRows = 50 } = {}) {
  let blocked = false;
  // A deletion is visible as pending until its checkpoint is acknowledged.
  // These rows are never merged into later writes: a late commit must not be
  // undone by restoring an old whole-journal snapshot.
  const removals = new Map();
  const identity = (account, key) => `${account}:${key}`;
  const read = () => {
    try {
      const raw = storage?.getItem(RECOVERY_KEY);
      if (!raw) return [];
      if (raw.length * 2 > maxBytes) { blocked = true; return []; }
      const parsed = JSON.parse(raw);
      if (parsed.v !== 1) { blocked = true; return []; }
      if (!Array.isArray(parsed.rows)) throw new Error('corrupt');
      return parsed.rows.filter(row => row && typeof row.key === 'string' && Number(row.account) > 0
        && Number.isFinite(row.at) && row.at <= now() && (['action', 'mutation'].includes(row.type) || row.at + RECOVERY_TTL > now())).slice(-maxRows);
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
  const visible = () => {
    const rows = read().filter(row => !removals.has(identity(row.account, row.key)));
    return [...rows, ...removals.values()];
  };
  const flush = () => storage?.flush ? storage.flush() : Promise.resolve(true);
  return {
    // Synchronous reads are a working copy, not a disk acknowledgement.
    flush,
    get(account, key) { return visible().find(row => String(row.account) === String(account) && row.key === key)?.value ?? null; },
    // Every saved row of this account whose key starts with the prefix (oldest
    // first), so one conversation can hold several independent submissions.
    entries(account, prefix) {
      return visible().filter(row => String(row.account) === String(account) && row.key.startsWith(prefix))
        .map(row => ({ key: row.key, at: row.at, value: row.value }));
    },
    put(account, key, value, type = 'draft') {
      if (!Number.isSafeInteger(Number(account)) || Number(account) <= 0 || !key) return false;
      if (removals.has(identity(account, key))) return false;
      const rows = read().filter(row => !(String(row.account) === String(account) && row.key === key));
      const row = { account: Number(account), key, type, at: now(), value };
      if (JSON.stringify(row).length > 300 * 1024) return false;
      rows.push(row);
      return write(rows) && read().some(saved => saved.account === row.account && saved.key === key);
    },
    remove(account, key) {
      return !removals.has(identity(account, key)) && write(read().filter(row => !(String(row.account) === String(account) && row.key === key)));
    },
    async removeAndFlush(account, key) {
      const id = identity(account, key);
      const row = visible().find(row => String(row.account) === String(account) && row.key === key);
      if (row) removals.set(id, row);
      if (!write(read().filter(row => !(String(row.account) === String(account) && row.key === key))) || !await flush()) return false;
      if (removals.get(id) === row) removals.delete(id);
      return true;
    },
    clearAccount(account) {
      for (const [id, row] of removals) if (String(row.account) === String(account)) removals.delete(id);
      return write(read().filter(row => String(row.account) !== String(account)));
    },
    retainAccount(account) {
      for (const [id, row] of removals) if (String(row.account) !== String(account)) removals.delete(id);
      return write(read().filter(row => String(row.account) === String(account)));
    },
    clear() { blocked = false; removals.clear(); try { storage?.removeItem(RECOVERY_KEY); } catch { /* no private state is read */ } },
  };
}
