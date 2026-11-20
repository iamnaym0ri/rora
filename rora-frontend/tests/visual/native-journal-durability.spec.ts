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
    w.posts = 0;
    const actions = m.createReliableActions({ store, boundary, uuid: () => 'synthetic-operation', http: {
      get: async () => { throw { response: { status: 404, data: { code: 'operation_not_found' } } }; },
      post: async () => { w.posts++; return { data: { id: 'synthetic-result' } }; },
    } });
    w.journal = { storage, store, boundary, actions };
    await store.flush();
    return ready;
  }, { seed, timeoutMs });
}

test('imports the legacy draft, then restores the committed operation over stale localStorage', async ({ page }) => {
  await openProbe(page); expect(await initialize(page)).toBe(true);
  await page.evaluate(async () => {
    const { store, actions } = (window as any).journal;
    actions.prepare(1, 'thread', { kind: 'main_message', endpoint: '/synthetic', snapshot: { fields: { text: 'synthetic caption' }, files: [{ digest: 'synthetic-digest' }] } });
    await actions.persist(1);
    store.put(1, 'draft:thread', { text: '', files: [] });
    await store.flush();
    localStorage.setItem('rora.recovery.v1', JSON.stringify({ v: 1, rows: [] }));
  });
  await openProbe(page); expect(await initialize(page, false)).toBe(true);
  expect(await page.evaluate(() => {
    const { store, actions } = (window as any).journal;
    return { id: actions.get(1, 'thread')?.id, digest: actions.get(1, 'thread')?.snapshot?.files?.[0]?.digest, draft: store.get(1, 'draft:thread') };
  })).toEqual({ id: 'synthetic-operation', digest: 'synthetic-digest', draft: { text: '', files: [] } });
});

test('readback cannot release the prepare checkpoint or POST before transaction acknowledgement', async ({ page }) => {
  await openProbe(page); await initialize(page);
  await page.evaluate(() => {
    const w = window as any, original = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args: any[]) {
      const tx = original.apply(this, args as any);
      if (args[1] === 'readwrite') tx.addEventListener('complete', event => {
        event.stopImmediatePropagation(); w.commitAcknowledgements.push(() => tx.oncomplete?.call(tx, event));
      });
      return tx;
    } as any;
    w.commitAcknowledgements = []; w.prepareFinished = false; w.sendFinished = false;
    const { actions } = w.journal;
    actions.prepare(1, 'thread', { snapshot: { fields: { text: 'synthetic caption' } }, kind: 'main_message', endpoint: '/synthetic' });
    void actions.persist(1).then(() => { w.prepareFinished = true; });
    void actions.run(1, 'thread').then(() => { w.sendFinished = true; });
  });
  await expect.poll(() => page.evaluate(() => (window as any).commitAcknowledgements.length)).toBe(1);
  expect(await page.evaluate(() => ({ readback: Boolean((window as any).journal.actions.get(1, 'thread')), prepared: (window as any).prepareFinished, posts: (window as any).posts })))
    .toEqual({ readback: true, prepared: false, posts: 0 });
  await page.evaluate(() => (window as any).commitAcknowledgements.shift()());
  await expect.poll(() => page.evaluate(() => (window as any).commitAcknowledgements.length)).toBe(1);
  expect(await page.evaluate(() => (window as any).posts)).toBe(0);
  await page.evaluate(() => (window as any).commitAcknowledgements.shift()());
  await expect.poll(() => page.evaluate(() => (window as any).posts)).toBe(1);
  await expect.poll(() => page.evaluate(() => (window as any).commitAcknowledgements.length)).toBe(1);
  expect(await page.evaluate(() => (window as any).sendFinished)).toBe(false);
  await page.evaluate(() => (window as any).commitAcknowledgements.shift()());
  await expect.poll(() => page.evaluate(() => (window as any).sendFinished)).toBe(true);
});

test('an aborted native write refuses dispatch and retains the composer draft', async ({ page }) => {
  await openProbe(page); await initialize(page);
  const result = await page.evaluate(async () => {
    const w = window as any, original = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args: any[]) {
      const tx = original.apply(this, args as any);
      if (args[1] === 'readwrite') queueMicrotask(() => tx.abort());
      return tx;
    } as any;
    const { store, actions } = w.journal;
    let code;
    try { await actions.run(1, 'thread', { snapshot: { fields: { text: 'synthetic caption' } }, kind: 'main_message', endpoint: '/synthetic' }); }
    catch (error) { code = (error as any).code; }
    return { code, posts: w.posts, text: store.get(1, 'draft:thread').text, flushed: await store.flush() };
  });
  expect(result).toEqual({ code: 'operation_storage_unavailable', posts: 0, text: 'synthetic caption', flushed: false });
});

// 2.2.19n addendum (owner, 20 Nov: "keep drafts per account"): a switch never sends the account left's work and never
// shows it to the account switched to; it is kept, unsent, for its own account (checked or retried there later under
// the same submission ID).
test('account reset during a pending checkpoint cannot dispatch it or show it to the next account; it stays its own account\'s', async ({ page }) => {
  await openProbe(page); await initialize(page);
  const result = await page.evaluate(async () => {
    const w = window as any, { store, actions, boundary } = w.journal;
    const sending = actions.run(1, 'thread', { snapshot: { fields: { text: 'synthetic caption' } }, kind: 'main_message', endpoint: '/synthetic' });
    boundary.reset(2); store.put(2, 'draft:new', { text: 'second synthetic account' });
    let code; try { await sending; } catch (error) { code = (error as any).code; }
    await store.flush();
    const old = store.get(1, 'action:thread');
    return { code, posts: w.posts, old: old && { state: old.state, id: typeof old.id }, crossed: store.get(2, 'action:thread'), next: store.get(2, 'draft:new') };
  });
  expect(result).toEqual({ code: 'account_changed', posts: 0, old: { state: 'pending', id: 'string' }, crossed: null, next: { text: 'second synthetic account' } });
  await openProbe(page);
  expect(await page.evaluate(async () => {
    const m = (window as any).journalModules;
    const storage = m.createDurableRecoveryStorage({ storage: localStorage, indexedDB }); await storage.ready;
    const store = m.createRecoveryStore({ storage });
    const old = store.get(1, 'action:thread');
    return { old: old && old.state, crossed: store.get(2, 'action:thread'), next: store.get(2, 'draft:new') };
  })).toEqual({ old: 'pending', crossed: null, next: { text: 'second synthetic account' } });
});

test('an acknowledged empty journal prevents stale legacy data from resurrecting', async ({ page }) => {
  await openProbe(page); await initialize(page);
  await page.evaluate(async () => {
    const { store, boundary } = (window as any).journal;
    const stale = localStorage.getItem('rora.recovery.v1')!;
    boundary.reset(null); await store.flush();
    localStorage.setItem('rora.recovery.v1', stale);
  });
  await openProbe(page);
  expect(await initialize(page, false)).toBe(true);
  expect(await page.evaluate(() => (window as any).journal.store.get(1, 'draft:thread'))).toBeNull();
});

test('unsupported strict durability leaves legacy data intact and refuses native saves', async ({ page }) => {
  await openProbe(page);
  expect(await page.evaluate(async () => {
    const w = window as any, m = w.journalModules;
    const raw = JSON.stringify({ v: 1, rows: [] }); localStorage.setItem(m.RECOVERY_KEY, raw);
    const original = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args: any[]) {
      const tx = original.apply(this, args as any);
      Object.defineProperty(tx, 'durability', { value: 'relaxed' }); return tx;
    } as any;
    const storage = m.createDurableRecoveryStorage({ storage: localStorage, indexedDB });
    const ready = await storage.ready;
    const store = m.createRecoveryStore({ storage });
    return { ready, sameLegacy: localStorage.getItem(m.RECOVERY_KEY) === raw, put: store.put(1, 'draft:test', { text: 'keep' }), flush: await store.flush() };
  })).toEqual({ ready: false, sameLegacy: true, put: false, flush: false });
});

test('future-format legacy journal is preserved without a lossy import', async ({ page }) => {
  await openProbe(page);
  expect(await page.evaluate(async () => {
    const m = (window as any).journalModules;
    const raw = JSON.stringify({ v: 99, rows: ['opaque future data'] }); localStorage.setItem(m.RECOVERY_KEY, raw);
    const storage = m.createDurableRecoveryStorage({ storage: localStorage, indexedDB });
    return { ready: await storage.ready, unchanged: localStorage.getItem(m.RECOVERY_KEY) === raw };
  })).toEqual({ ready: false, unchanged: true });
});

test('quota failure cannot clear the draft or dispatch', async ({ page }) => {
  await openProbe(page); await initialize(page);
  expect(await page.evaluate(async () => {
    IDBObjectStore.prototype.put = function () { throw new DOMException('Synthetic full disk', 'QuotaExceededError'); };
    const w = window as any, { actions, store } = w.journal;
    let code;
    try { await actions.run(1, 'thread', { snapshot: { fields: { text: 'synthetic caption' } }, kind: 'main_message', endpoint: '/synthetic' }); }
    catch (error) { code = (error as any).code; }
    return { code, posts: w.posts, caption: store.get(1, 'draft:thread').text };
  })).toEqual({ code: 'operation_storage_unavailable', posts: 0, caption: 'synthetic caption' });
});

test('a missing commit acknowledgement times out without sending; reopening retains the same committed ID', async ({ page }) => {
  await openProbe(page); await initialize(page, true, 100);
  expect(await page.evaluate(async () => {
    const original = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args: any[]) {
      const tx = original.apply(this, args as any);
      if (args[1] === 'readwrite') tx.addEventListener('complete', event => event.stopImmediatePropagation());
      return tx;
    } as any;
    const w = window as any, { actions, store } = w.journal;
    let code;
    try { await actions.run(1, 'thread', { snapshot: { fields: { text: 'synthetic caption' } }, kind: 'main_message', endpoint: '/synthetic' }); }
    catch (error) { code = (error as any).code; }
    return { code, posts: w.posts, caption: store.get(1, 'draft:thread').text };
  })).toEqual({ code: 'operation_storage_unavailable', posts: 0, caption: 'synthetic caption' });
  await openProbe(page); await initialize(page, false);
  expect(await page.evaluate(() => (window as any).journal.actions.get(1, 'thread').id)).toBe('synthetic-operation');
});

for (const outcome of ['blocked', 'silent'] as const) {
  test(`database open ${outcome} preserves legacy and fails closed within its bound`, async ({ page }) => {
    await openProbe(page);
    expect(await page.evaluate(async outcome => {
      const m = (window as any).journalModules;
      const raw = JSON.stringify({ v: 1, rows: [] }); localStorage.setItem(m.RECOVERY_KEY, raw);
      const factory = { open() {
        const request: any = {};
        if (outcome === 'blocked') queueMicrotask(() => request.onblocked());
        return request;
      } };
      const storage = m.createDurableRecoveryStorage({ storage: localStorage, indexedDB: factory, timeoutMs: 50 });
      return { ready: await storage.ready, flush: await storage.flush(), intact: localStorage.getItem(m.RECOVERY_KEY) === raw };
    }, outcome)).toEqual({ ready: false, flush: false, intact: true });
  });
}

test('serialized overlapping draft and action checkpoints cannot overwrite newer operations', async ({ page }) => {
  await openProbe(page); await initialize(page);
  await page.evaluate(async () => {
    const { store, actions } = (window as any).journal;
    actions.prepare(1, 'first', { snapshot: { text: 'first' }, kind: 'main_message', endpoint: '/synthetic' });
    const first = actions.persist(1);
    // Cross a microtask while the first transaction is still in progress.
    await Promise.resolve();
    store.put(1, 'draft:thread', { text: 'newer caption' });
    actions.prepare(1, 'second', { snapshot: { text: 'second' }, kind: 'main_message', endpoint: '/synthetic' });
    await Promise.all([first, actions.persist(1)]);
  });
  await openProbe(page); await initialize(page, false);
  expect(await page.evaluate(() => {
    const { store, actions } = (window as any).journal;
    return { first: actions.get(1, 'first').snapshot.text, second: actions.get(1, 'second').snapshot.text, draft: store.get(1, 'draft:thread').text };
  })).toEqual({ first: 'first', second: 'second', draft: 'newer caption' });
});

test('native root gate mounts journal readers only after migration transaction completion', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem('rora.recovery.v1', JSON.stringify({ v: 1, rows: [] }));
    const original = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args: any[]) {
      const tx = original.apply(this, args as any);
      if (args[1] === 'readwrite') tx.addEventListener('complete', event => {
        event.stopImmediatePropagation(); (window as any).releaseMigration = () => tx.oncomplete?.call(tx, event);
      });
      return tx;
    } as any;
  });
  await page.route('**/src/platform/native.js', route => route.fulfill({ contentType: 'text/javascript', body: 'export const isNativeTrial = () => true;' }));
  await page.route('**/__native_gate', route => route.fulfill({ contentType: 'text/html', body: `<!doctype html><div id="root"></div>
    <script type="module">
      import RefreshRuntime from '/@react-refresh';
      RefreshRuntime.injectIntoGlobalHook(window); window.$RefreshReg$=()=>{}; window.$RefreshSig$=()=>type=>type; window.__vite_plugin_react_preamble_installed__=true;
      const {default: React} = await import('/node_modules/.vite/deps/react.js');
      const {default: ReactDOM} = await import('/node_modules/.vite/deps/react-dom_client.js');
      const {default: Gate} = await import('/src/platform/RecoveryStorageGate.jsx');
      ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(Gate, null, React.createElement('p', null, 'Journal readers mounted')));
    </script>` }));
  await page.goto('/__native_gate');
  await page.waitForFunction(() => Boolean((window as any).releaseMigration));
  expect(pageErrors).toEqual([]);
  await expect(page.getByRole('status', { name: 'Opening Rora' })).toBeVisible();
  await expect(page.getByText('Journal readers mounted')).toHaveCount(0);
  await page.evaluate(() => (window as any).releaseMigration());
  await expect(page.getByText('Journal readers mounted')).toBeVisible();
  expect(pageErrors).toEqual([]);
});
