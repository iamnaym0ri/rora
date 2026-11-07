import { expect, test, type Page } from '@playwright/test';

// Actual storage/action modules in a blank same-origin page. No application
// bootstrap, authentication, Rora API traffic, phone or native plugin calls.
async function openProbe(page: Page) {
  await page.route('**/__journal_probe', route => route.fulfill({ contentType: 'text/html', body: `<!doctype html><title>Journal fixture</title><script type="module">
    import {createRecoveryStore,attachRecoveryBoundary,RECOVERY_KEY} from '/src/platform/recoveryStore.js';
    import {createDurableRecoveryStorage} from '/src/platform/durableRecoveryStorage.js';
    import {createReliableActions} from '/src/platform/reliableActions.js';
    import {createSessionBoundary} from '/src/platform/sessionBoundary.js';
    window.journalModules={createRecoveryStore,attachRecoveryBoundary,RECOVERY_KEY,createDurableRecoveryStorage,createReliableActions,createSessionBoundary};
  </script>` }));
  await page.goto('/__journal_probe');
  await page.waitForFunction(() => Boolean((window as any).journalModules));
}

async function initialize(page: Page, seed = true, timeoutMs = 10_000) {
  return page.evaluate(async ({ seed, timeoutMs }) => {
    const w = window as any, m = w.journalModules;
    if (seed) localStorage.setItem(m.RECOVERY_KEY, JSON.stringify({ v: 1, rows: [
      { account: 1, key: 'draft:thread', type: 'draft', at: Date.now(), value: { text: 'synthetic caption', files: [{ name: 'fixture.jpg', size: 123 }] } },
    ] }));
    const storage = m.createDurableRecoveryStorage({ storage: localStorage, indexedDB, timeoutMs });
    const ready = await storage.ready;
    const store = m.createRecoveryStore({ storage });
    const boundary = m.createSessionBoundary();
    m.attachRecoveryBoundary(store, boundary); boundary.reset(1);
    w.posts = 0; w.cancels = 0; w.outcome = 'cancelled';
    const actions = m.createReliableActions({ store, boundary, uuid: () => 'synthetic-operation',
      notify: () => { if (w.watchLate) w.lateRows.push(store.get(1, 'action:thread')); }, http: {
      get: async () => { if (w.blockCheck) return new Promise((_, reject) => { w.rejectCheck = reject; }); throw { response: { status: 404, data: { code: 'operation_not_found' } } }; },
      post: async (url: string) => {
        if (url.endsWith('/cancel')) {
          w.cancels++;
          if (w.outcome === 'unknown') throw new Error('synthetic offline');
          return { status: 200, data: { state: w.outcome, result: w.outcome === 'committed' ? { id: 'accepted-result' } : undefined } };
        }
        w.posts++; return { data: { id: 'synthetic-result' } };
      },
    } });
    w.journal = { storage, store, boundary, actions };
    await store.flush();
    return ready;
  }, { seed, timeoutMs });
}

async function prepare(page: Page, attempts = 0) {
  return page.evaluate(async attempts => {
    const { store, actions } = (window as any).journal;
    const row = actions.prepare(1, 'thread', { kind: 'main_message', endpoint: '/synthetic',
      snapshot: { fields: { text: 'synthetic caption' }, files: [{ name: 'fixture.jpg', digest: 'synthetic-digest' }] } });
    if (attempts) store.put(1, 'action:thread', { ...row, attempts, state: 'unknown' }, 'action');
    await actions.persist(1);
    store.put(1, 'draft:thread', { text: '', files: [] }); await store.flush();
    return actions.get(1, 'thread');
  }, attempts);
}

// Fault the real transaction, after its put request succeeds. Holding complete
// simulates an acknowledgement lost/late at the controller boundary; the DB
// has committed, so reopening must reconcile that result without resurrection.
async function fault(page: Page, phase: 'intent' | 'terminal' | 'deletion' | 'attempt', mode: 'abort' | 'hold' = 'abort') {
  await page.evaluate(({ phase, mode }) => {
    const w = window as any, original = IDBObjectStore.prototype.put;
    w.acks = []; w.faults = 0;
    const held = new WeakSet<IDBTransaction>(), transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args: any[]) {
      const tx = transaction.apply(this, args as any);
      // Register before the adapter sets oncomplete. A listener added from
      // put() runs too late to prevent the actual acknowledgement.
      tx.addEventListener('complete', event => {
        if (held.has(tx)) { event.stopImmediatePropagation(); w.acks.push(() => tx.oncomplete?.call(tx, event)); }
      });
      return tx;
    } as any;
    IDBObjectStore.prototype.put = function (...args: any[]) {
      const request = original.apply(this, args as any);
      const raw = args[0]?.raw;
      const row = raw ? JSON.parse(raw).rows.find((r: any) => r.key === 'action:thread')?.value : null;
      const match = phase === 'deletion' ? !row : phase === 'attempt' ? row?.state === 'sending' : phase === 'intent'
        ? ['requested', 'unattempted'].includes(row?.removal) : ['cancelled', 'committed'].includes(row?.removal);
      if (!w.disableFault && match) {
        w.faults++;
        const tx = this.transaction;
        if (mode === 'abort') request.addEventListener('success', () => tx.abort());
        else held.add(tx);
      }
      return request;
    } as any;
  }, { phase, mode });
}

async function removeResult(page: Page) {
  return page.evaluate(async () => {
    const w = window as any, { actions } = w.journal;
    try { return { outcome: await actions.cancelOperation(1, 'thread') }; }
    catch (error) { const e = error as any; return { code: e.code, state: e.removalState, result: e.result, message: e.message }; }
  });
}

for (const outcome of ['unattempted', 'cancelled', 'committed'] as const) {
  test(`real delete abort retains ${outcome} operation and repeated removal never reports none`, async ({ page }) => {
    await openProbe(page); await initialize(page);
    const original = await prepare(page, outcome === 'unattempted' ? 0 : 1);
    await page.evaluate(outcome => { (window as any).outcome = outcome; }, outcome);
    await fault(page, 'deletion');
    const first = await removeResult(page), second = await removeResult(page);
    expect(first.code).toBe('operation_storage_unavailable'); expect(second).toEqual(first);
    expect(first.state).toBe(outcome);
    expect(first.message).toMatch(outcome === 'committed' ? /already received/ : outcome === 'cancelled' ? /cancelled.*will not be sent again/ : /not sent/);
    expect(await page.evaluate(async () => {
      const w = window as any, { actions, store } = w.journal;
      let retry; try { await actions.run(1, 'thread'); } catch (e) { retry = (e as any).code; }
      return { row: actions.get(1, 'thread'), listed: actions.list(1, 'thread').length,
        retry, clear: actions.clear(1, 'thread'), discard: actions.discard(1, 'thread'),
        posts: w.posts, cancels: w.cancels, faults: w.faults, draft: store.get(1, 'draft:thread') };
    })).toMatchObject({ row: { id: original.id, snapshot: original.snapshot, attempts: original.attempts, removal: outcome },
      listed: 1, retry: 'operation_removal_pending', clear: false, discard: false, posts: 0,
      cancels: outcome === 'unattempted' ? 0 : 1, faults: 1, draft: { text: '', files: [] } });
    await openProbe(page); await initialize(page, false);
    expect(await page.evaluate(() => (window as any).journal.actions.get(1, 'thread')))
      .toMatchObject({ id: original.id, snapshot: original.snapshot, removal: outcome });
    if (outcome === 'committed') {
      await page.evaluate(() => { (window as any).outcome = 'unknown'; });
      expect(await removeResult(page)).toMatchObject({ code: 'operation_storage_unavailable', state: 'committed', message: expect.stringMatching(/already received/) });
      expect(await page.evaluate(() => (window as any).journal.actions.get(1, 'thread').removal)).toBe('committed');
    }
    await page.evaluate(outcome => { (window as any).outcome = outcome; }, outcome);
    expect((await removeResult(page)).outcome?.state).toBe(outcome === 'committed' ? 'committed' : 'cancelled');
    // Replay a stale localStorage copy deliberately. The committed empty IDB
    // journal is authoritative; migration must not import it again.
    await page.evaluate(row => localStorage.setItem('rora.recovery.v1', JSON.stringify({ v: 1, rows: [
      { account: 1, key: 'action:thread', type: 'action', at: Date.now(), value: row },
    ] })), original);
    await openProbe(page); await initialize(page, false);
    expect(await page.evaluate(() => (window as any).journal.actions.get(1, 'thread'))).toBeNull();
  });
}

for (const phase of ['intent', 'terminal'] as const) {
  test(`aborted ${phase} checkpoint preserves identity and orders server cancellation`, async ({ page }) => {
    await openProbe(page); await initialize(page); const original = await prepare(page, 1);
    await fault(page, phase);
    expect((await removeResult(page)).code).toBe('operation_storage_unavailable');
    expect((await removeResult(page)).code).toBe('operation_storage_unavailable');
    expect(await page.evaluate(() => ({ row: (window as any).journal.actions.get(1, 'thread'),
      cancels: (window as any).cancels, posts: (window as any).posts })))
      .toMatchObject({ row: { id: original.id, snapshot: original.snapshot, removal: phase === 'intent' ? 'requested' : 'cancelled' }, cancels: phase === 'intent' ? 0 : 1, posts: 0 });
    await openProbe(page); await initialize(page, false);
    const restored = await page.evaluate(() => (window as any).journal.actions.get(1, 'thread'));
    expect(restored).toMatchObject({ id: original.id, snapshot: original.snapshot, attempts: 1 });
    expect(restored.removal).toBe(phase === 'intent' ? undefined : 'requested');
    expect((await removeResult(page)).outcome?.state).toBe('cancelled');
  });
}

test('unknown server cancellation remains actionable and never dispatches a send', async ({ page }) => {
  await openProbe(page); await initialize(page); await prepare(page, 1);
  await page.evaluate(() => { (window as any).outcome = 'unknown'; });
  expect((await removeResult(page)).outcome).toEqual({ state: 'remove_pending' });
  await openProbe(page); await initialize(page, false);
  expect(await page.evaluate(async () => {
    const w = window as any; let code;
    try { await w.journal.actions.run(1, 'thread'); } catch (e) { code = (e as any).code; }
    return { code, posts: w.posts, id: w.journal.actions.get(1, 'thread').id };
  })).toEqual({ code: 'operation_removal_pending', posts: 0, id: 'synthetic-operation' });
  expect((await removeResult(page)).outcome?.state).toBe('cancelled');
});

test('deletion timeout retains the snapshot; late completion reconciles on reopen without resurrection', async ({ page }) => {
  await openProbe(page); await initialize(page, true, 250); const original = await prepare(page);
  await fault(page, 'deletion', 'hold');
  expect((await removeResult(page)).code).toBe('operation_storage_unavailable');
  expect((await removeResult(page)).code).toBe('operation_storage_unavailable');
  expect(await page.evaluate(() => (window as any).journal.actions.get(1, 'thread')))
    .toMatchObject({ id: original.id, snapshot: original.snapshot });
  expect(await page.evaluate(async () => {
    const w = window as any; w.acks.shift()();
    return { flush: await w.journal.store.flush(), visible: w.journal.actions.list(1, 'thread').length, posts: w.posts };
  })).toEqual({ flush: false, visible: 1, posts: 0 });
  await openProbe(page); await initialize(page, false);
  expect(await page.evaluate(() => (window as any).journal.actions.get(1, 'thread'))).toBeNull();
});

test('concurrent removals share ownership and newer draft writes cannot resurrect the retained row', async ({ page }) => {
  await openProbe(page); await initialize(page); await prepare(page, 1); await fault(page, 'deletion', 'hold');
  await page.evaluate(() => {
    const w = window as any, { actions } = w.journal;
    const first = actions.cancelOperation(1, 'thread'), second = actions.cancelOperation(1, 'thread');
    w.samePromise = first === second;
    w.removed = Promise.all([first, second]);
  });
  await expect.poll(() => page.evaluate(() => (window as any).acks.length)).toBe(1);
  expect(await page.evaluate(() => {
    const w = window as any; w.disableFault = true;
    w.journal.store.put(1, 'draft:new', { text: 'newer draft' });
    const pending = w.journal.actions.get(1, 'thread');
    w.acks.shift()(); return { same: w.samePromise, id: pending.id, cancels: w.cancels };
  })).toEqual({ same: true, id: 'synthetic-operation', cancels: 1 });
  expect(await page.evaluate(async () => {
    const w = window as any; await w.removed; return w.journal.store.flush();
  })).toBe(true);
  await openProbe(page); await initialize(page, false);
  expect(await page.evaluate(() => ({ row: (window as any).journal.actions.get(1, 'thread'), draft: (window as any).journal.store.get(1, 'draft:new') })))
    .toEqual({ row: null, draft: { text: 'newer draft' } });
});

test('account reset while delete acknowledgement waits clears the retained operation and rejects the old owner', async ({ page }) => {
  await openProbe(page); await initialize(page); await prepare(page); await fault(page, 'deletion', 'hold');
  await page.evaluate(() => {
    const w = window as any;
    w.removed = w.journal.actions.cancelOperation(1, 'thread').catch((e: any) => e.code);
  });
  await expect.poll(() => page.evaluate(() => (window as any).acks.length)).toBe(1);
  expect(await page.evaluate(async () => {
    const w = window as any, { boundary, store, actions } = w.journal;
    w.disableFault = true; boundary.reset(2); store.put(2, 'draft:new', { text: 'new account' }); w.acks.shift()();
    const code = await w.removed; await store.flush();
    return { code, old: actions.get(1, 'thread'), draft: store.get(2, 'draft:new'), posts: w.posts };
  })).toEqual({ code: 'account_changed', old: null, draft: { text: 'new account' }, posts: 0 });
  await openProbe(page);
  expect(await page.evaluate(async () => {
    const m = (window as any).journalModules;
    const storage = m.createDurableRecoveryStorage({ storage: localStorage, indexedDB }); await storage.ready;
    const store = m.createRecoveryStore({ storage });
    return { old: store.get(1, 'action:thread'), draft: store.get(2, 'draft:new') };
  })).toEqual({ old: null, draft: { text: 'new account' } });
});

test('cancellation during the attempt checkpoint aborts dispatch before POST and durably removes the same operation', async ({ page }) => {
  await openProbe(page); await initialize(page); await prepare(page);
  await fault(page, 'attempt', 'hold');
  await page.evaluate(() => {
    const w = window as any;
    w.sending = w.journal.actions.run(1, 'thread').catch((e: any) => e.code);
  });
  await expect.poll(() => page.evaluate(() => (window as any).acks.length)).toBe(1);
  expect(await page.evaluate(async () => {
    const w = window as any; const removal = w.journal.actions.cancelOperation(1, 'thread');
    w.acks.shift()();
    return { code: await w.sending, removed: await removal, posts: w.posts, cancels: w.cancels, row: w.journal.actions.get(1, 'thread') };
  })).toMatchObject({ code: 'operation_interrupted', removed: { state: 'cancelled' }, posts: 0, cancels: 1, row: null });
  await openProbe(page); await initialize(page, false);
  expect(await page.evaluate(() => (window as any).journal.actions.get(1, 'thread'))).toBeNull();
});

test('late cancelled status cannot recreate a removed operation or change a newer draft', async ({ page }) => {
  await openProbe(page); await initialize(page); await prepare(page, 1);
  await page.evaluate(() => {
    const w = window as any; w.blockCheck = true;
    w.checking = w.journal.actions.run(1, 'thread', { checkOnly: true }).catch((e: any) => e.code);
  });
  await page.waitForFunction(() => Boolean((window as any).rejectCheck));
  expect((await removeResult(page)).outcome?.state).toBe('cancelled');
  expect(await page.evaluate(async () => {
    const w = window as any, { store, actions } = w.journal;
    store.put(1, 'draft:thread', { text: 'newer draft' }); await store.flush();
    w.watchLate = true; w.lateRows = [];
    w.rejectCheck({ response: { status: 404, data: { code: 'operation_cancelled' } } });
    const code = await w.checking;
    return { code, transitions: w.lateRows, row: actions.get(1, 'thread'), draft: store.get(1, 'draft:thread'), posts: w.posts };
  })).toEqual({ code: 'operation_interrupted', transitions: [], row: null, draft: { text: 'newer draft' }, posts: 0 });
  await openProbe(page); await initialize(page, false);
  expect(await page.evaluate(() => (window as any).journal.actions.get(1, 'thread'))).toBeNull();
});
