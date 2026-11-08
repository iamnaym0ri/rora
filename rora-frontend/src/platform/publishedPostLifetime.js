import { publishedPostKey } from './publishedPostRecovery.js';
import { notifyRestoredDraft } from './restoredDraft.js';

const terminal = state => ['removed', 'unavailable'].includes(state);
const matches = (row, scope) => row.kind === (scope.kind || 'post') && String(row.verseId) === String(scope.verseId)
  && row.personaId && String(row.personaId) === String(scope.persona);
const failure = () => Error('This post could not be loaded. Your draft is kept.');

export function createPublishedPostLifetime({ store, boundary, jobs, read, project = async () => true, settle = () => {}, interval = 60000,
  visible = () => true, schedule = setInterval, cancel = clearInterval }) {
  const leases = new Map(), flights = new Map();
  const owned = account => String(boundary.account()) === String(account);
  const current = lease => lease.active && owned(lease.scope.account) && boundary.current(lease.generation) && visible();
  const save = async (account, key, row, live) => {
    if (!live() || !store.put(account, key, row, row.state === 'posted' ? 'draft' : 'action') || !await store.flush() || !live()) throw failure();
  };
  const restore = async (account, key) => {
    const row = store.get(account, key), generation = boundary.capture();
    if (!owned(account) || !row || !terminal(row.state) || !row.draftSnapshot) throw failure();
    const draftKey = `draft:${row.scope}`;
    if (store.get(account, draftKey) != null) throw Error('Another draft is already saved. Finish it before restoring this draft.');
    let draft = JSON.parse(row.draftSnapshot);
    if (row.kind === 'showcase') draft = { draft: { ...draft, coverResourceId: null },
      attemptId: crypto.randomUUID(), uploadId: crypto.randomUUID(), uploadState: 'selected',
      stagedMedia: null, attempt: null, missingFile: row.fileName || 'Choose the image again' };
    if (!store.put(account, draftKey, draft, 'draft') || !await store.flush() || !boundary.current(generation)) throw failure();
    notifyRestoredDraft(account, draftKey);
  };
  const show = (account, key, row) => {
    if (!owned(account) || row.state === 'posted' || row.dismissed === row.state) return;
    jobs.problem({ key: `${account}:${key}`, account, outcome: row.state,
      restore: terminal(row.state) && row.draftSnapshot ? () => restore(account, key) : null,
      check: async () => {
        const lease = [...leases.values()].find(value => current(value) && String(value.scope.account) === String(account) && matches(row, value.scope));
        if (!lease) throw failure();
        const result = await check(lease, key);
        if (result !== 'posted') throw Object.assign(failure(), { postingOutcome: terminal(result) ? result : undefined, postingLater: true });
      },
      dismiss: () => {
        const saved = store.get(account, key);
        if (owned(account) && saved) { store.put(account, key, { ...saved, dismissed: saved.state }, 'action'); void store.flush(); }
      },
    });
  };
  async function check(lease, key) {
    const account = lease.scope.account, flightKey = `${account}:${key}`;
    if (flights.has(flightKey)) return flights.get(flightKey);
    const task = (async () => {
      const row = store.get(account, key), live = () => current(lease) && store.get(account, key)?.id === row?.id;
      if (!row || !matches(row, lease.scope) || !live()) return 'unknown';
      show(account, key, row);
      let outcome = await read(row, account, live).catch(() => 'unknown');
      if (!terminal(outcome) && live()) {
        const projection = await project(row, account, live).catch(() => false);
        if (terminal(projection)) outcome = projection;
        else if (!projection) outcome = 'unloaded';
      }
      if (!live()) return 'unknown';
      const latest = store.get(account, key);
      // A late readable response cannot erase a terminal notice or a user's
      // dismissal. Unknown leaves the last affirmative server outcome intact.
      const state = terminal(latest.state) ? latest.state : outcome === 'unloaded' ? 'unknown'
        : outcome === 'unknown' ? latest.state : outcome;
      const next = { ...latest, state };
      // Do not renew the ordinary backup's retention clock on every read.
      if (state !== latest.state) await save(account, key, next, live);
      if (terminal(state)) settle({ account, verseId: row.verseId }, row.id, { id: row.postId,
        moderation: { moderationState: 'removed', viewerVisibility: 'removed_notice' } });
      show(account, key, next);
      if (state === 'posted') jobs.resolveProblem(`${account}:${key}`);
      return ['unknown', 'unloaded'].includes(outcome) && !terminal(state) ? 'unknown' : state;
    })().finally(() => { if (flights.get(flightKey) === task) flights.delete(flightKey); });
    flights.set(flightKey, task); return task;
  }
  const sweep = async lease => {
    if (!current(lease) || lease.running) return;
    lease.running = true;
    try {
      const rows = store.entries(lease.scope.account, 'published-post:').filter(({ value }) => matches(value, lease.scope))
        .sort((a, b) => a.key.localeCompare(b.key));
      for (const { key, value } of rows) if (terminal(value.state)) show(lease.scope.account, key, value);
      const pending = rows.filter(({ value }) => !terminal(value.state));
      const offset = (lease.offset || 0) % (pending.length || 1);
      const batch = [...pending.slice(offset), ...pending.slice(0, offset)].slice(0, 4);
      lease.offset = offset + batch.length;
      for (const { key } of batch) {
        if (!current(lease)) break;
        await check(lease, key).catch(() => {});
      }
    } finally { lease.running = false; }
  };
  const clear = () => { for (const lease of leases.values()) { lease.active = false; cancel(lease.timer); } leases.clear(); };
  boundary.onReset(clear);
  return {
    watch(scope) {
      if (!owned(scope.account) || !scope.verseId || !scope.persona) return () => {};
      const identity = JSON.stringify([scope.account, scope.verseId, scope.persona, scope.kind || 'post'].map(String));
      let lease = leases.get(identity);
      if (!lease) {
        lease = { scope, generation: boundary.capture(), active: true, users: 0 };
        lease.timer = schedule(() => void sweep(lease), interval); leases.set(identity, lease);
        void sweep(lease);
      }
      lease.users++;
      return () => { if (!--lease.users) { lease.active = false; cancel(lease.timer); if (leases.get(identity) === lease) leases.delete(identity); } };
    },
    refresh() { return Promise.all([...leases.values()].map(sweep)); },
    async cacheRetired({ coordinate, post, reason }) {
      if (!coordinate || !owned(coordinate.account) || !post.composerOperationId) return;
      const account = coordinate.account, generation = boundary.capture();
      for (const { key, value } of store.entries(account, 'published-post:')) {
        if (value.id !== post.composerOperationId || !matches(value, coordinate)) continue;
        const live = () => owned(account) && boundary.current(generation);
        const state = terminal(value.state) ? value.state : reason === 'removed' ? 'removed' : 'unknown';
        show(account, key, { ...value, state });
        await save(account, key, { ...value, state }, live);
      }
    },
    restore: (account, scope, id) => restore(account, publishedPostKey(scope, id)),
  };
}
