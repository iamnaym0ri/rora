// Prepared instrumentation, not enabled by importing this module. Installed
// app use requires the named physical window and a fresh, isolated operation.
// No storage/network writes. gate=true holds the application's completion
// callback after real strict commit, so the controller can stop before POST.
export function observeCheckpoint({ origin, account, scopePrefix, operationId = null, phase = 'pending', gate = false, emit }) {
  if (location.origin !== origin || !Number.isSafeInteger(account) || !scopePrefix || typeof emit !== 'function') throw Error('Explicit origin/account/scope/receiver required');
  const forbidden = /^(0947aa67|20dcb1ce|7cd04a94)/;
  if (operationId && forbidden.test(operationId)) throw Error('Historical operation excluded');
  const initialRows = JSON.parse(localStorage.getItem('rora.recovery.v1') || '{"rows":[]}').rows || [];
  const baseline = new Set(initialRows.map(r => r.value?.id).filter(Boolean));
  const transaction = IDBDatabase.prototype.transaction, put = IDBObjectStore.prototype.put;
  const checkpoints = new WeakMap(), held = new Map(); let enabled = true, selected = operationId, serial = 0;
  let lastAction = initialRows.find(r => r.type === 'action' && Number(r.account) === account && r.key.startsWith(`action:${scopePrefix}`) && r.value?.id === selected)?.value;
  const stamp = () => ({ utc: new Date().toISOString(), epochMs: performance.timeOrigin + performance.now() });
  const digest = async value => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))].map(v => v.toString(16).padStart(2, '0')).join('');
  const wrappedTransaction = function (...args) {
    const tx = transaction.apply(this, args);
    if (this.name !== 'rora.recovery.durable.v1' || args[1] !== 'readwrite') return tx;
    const finished = (outcome, event) => {
      const item = checkpoints.get(tx);
      if (!enabled || !item) return;
      const completed = stamp(), gated = outcome === 'complete' && gate && item.state === phase && tx.durability === 'strict';
      if (gated) { event.stopImmediatePropagation(); held.set(item.serial, () => tx.oncomplete?.call(tx, event)); }
      void item.hash.then(snapshotSha256 => emit({ serial: item.serial, outcome, strict: tx.durability === 'strict', gated,
        operationId: item.id, account, state: item.state, attempts: item.attempts, snapshotSha256,
        putAt: item.putAt, requestSuccessAt: item.requestSuccessAt || null, completedAt: completed, emittedAt: stamp() }));
    };
    // Must be registered before the application's oncomplete assignment.
    tx.addEventListener('complete', event => finished('complete', event));
    tx.addEventListener('abort', event => finished('abort', event));
    return tx;
  };
  const wrappedPut = function (...args) {
    const request = put.apply(this, args);
    if (!enabled || this.name !== 'journal' || this.transaction.db.name !== 'rora.recovery.durable.v1') return request;
    const rows = args[0]?.raw ? JSON.parse(args[0].raw).rows || [] : [];
    const candidates = rows.filter(r => r.type === 'action' && Number(r.account) === account && r.key.startsWith(`action:${scopePrefix}`)
      && !forbidden.test(r.value?.id || '') && (selected ? r.value?.id === selected : !baseline.has(r.value?.id)));
    // Ambiguity never gates an unrelated action. Scope must identify one new operation.
    if (candidates.length > 1) return request;
    let row = candidates[0]?.value;
    if (!row) {
      // Removal acknowledgement is the transaction that commits absence,
      // after the same operation's no-send marker was observed. An unrelated
      // draft write or legacy action absence does not qualify.
      if (!selected || !lastAction?.removal || rows.some(r => r.value?.id === selected)) return request;
      row = { ...lastAction, state: 'deleted' }; lastAction = null;
    } else lastAction = row;
    selected = row.id;
    const item = { serial: ++serial, id: row.id, state: row.state, attempts: row.attempts, putAt: stamp(), hash: digest(JSON.stringify(row.snapshot)) };
    checkpoints.set(this.transaction, item);
    request.addEventListener('success', () => { item.requestSuccessAt = stamp(); });
    return request;
  };
  IDBDatabase.prototype.transaction = wrappedTransaction;
  IDBObjectStore.prototype.put = wrappedPut;
  return {
    // Explicit release only: releasing a held completion may let a send run.
    release(serialNumber) { const resume = held.get(serialNumber); if (resume) { held.delete(serialNumber); resume(); } },
    stop() { enabled = false; if (IDBDatabase.prototype.transaction === wrappedTransaction) IDBDatabase.prototype.transaction = transaction; if (IDBObjectStore.prototype.put === wrappedPut) IDBObjectStore.prototype.put = put; },
  };
}
