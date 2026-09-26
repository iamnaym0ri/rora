/**
 * The recovery sweep's arithmetic, against injected dependencies.
 *
 * The database proof next door (`pushFairRecovery.pgproof.mjs`) shows the read
 * really does filter before it limits. This file checks what the sweep does
 * with what it gets back: how it spends a budget, where it resumes, what it
 * refuses to do, and whether the list it hands the database still matches the
 * policy that decides what is worth pushing.
 *
 * Run: node --test tests/pushRecoveryContract.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { reconcileMissedEvents } from "../pushArch/pushDispatchService.js";
import {
  PUSHABLE_EVENT_TYPES, PUSH_EVENT_POLICY, isPushableEvent, TTL_SECONDS_BY_CATEGORY,
} from "../pushArch/pushContract.js";

const NOW = Date.parse("2026-09-23T12:00:00Z");
const minutesAgo = (n) => new Date(NOW - n * 60_000).toISOString();

/**
 * A stand-in for the database that behaves like the RPC: it holds events, and
 * it answers with the ones that still need work, in keyset order, after the
 * cursor. Coverage is a set, exactly as the anti-join treats it.
 */
function store(events) {
  const covered = new Set();
  const reads = [];
  return {
    covered, reads,
    cover: (id) => covered.add(id),
    deliveryModel: {
      isPushStoreMissing: () => false,
      findRecoverableEvents: async ({ sinceIso, untilIso, eventTypes, limit, after }) => {
        reads.push({ limit, after });
        const candidates = events
          .filter((e) => e.created_at >= sinceIso && e.created_at < untilIso)
          .filter((e) => eventTypes.includes(e.event_type))
          .filter((e) => !covered.has(e.id))
          // The keyset comparison the RPC expresses as `(created_at, id) > (…)`.
          .filter((e) => !after || e.created_at > after.createdAt
            || (e.created_at === after.createdAt && e.id > after.id))
          .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id - b.id));
        return candidates.slice(0, limit);
      },
    },
  };
}

function deps(backing, { enabled = true } = {}) {
  return {
    db: null,
    now: () => NOW,
    providerStatus: () => ({ enabled, environment: "development", apns: { ready: true }, fcm: { ready: true } }),
    deliveryModel: backing.deliveryModel,
    installationModel: {
      // One device, attached before every event these cases write.
      listDispatchable: async () => [{
        installation_id: "9f1c7c22-0000-4000-8000-00000000abcd",
        attachment_revision: 1,
        attached_at: minutesAgo(600),
      }],
    },
    authority: { getSettingsRow: async () => ({ settings: { notifications: { push: { enabled: true } } } }) },
  };
}

/** Records what the sweep tried to enqueue, and marks it covered as the index would. */
function writer(backing, { accept = () => true } = {}) {
  const written = [];
  return {
    written,
    enqueueDeliveries: async (rows) => {
      const fresh = rows.filter((row) => accept(row) && !backing.covered.has(row.event_id));
      for (const row of fresh) { backing.covered.add(row.event_id); written.push(row.event_id); }
      return fresh.length;
    },
  };
}

function sweepDeps(backing, options = {}) {
  const base = deps(backing, options);
  const w = writer(backing, options);
  base.deliveryModel = { ...backing.deliveryModel, enqueueDeliveries: w.enqueueDeliveries };
  return { deps: base, written: w.written, reads: backing.reads };
}

/** `count` events inside the window, oldest first, one second apart. */
function window(count, { type = "friend_request_received", startMinutesAgo = 12 } = {}) {
  return Array.from({ length: count }, (_, i) => ({
    id: 1000 + i,
    user_id: 11,
    event_type: type,
    created_at: new Date(NOW - startMinutesAgo * 60_000 + i * 1000).toISOString(),
    nav_target: {},
  }));
}

test("the list handed to the database is exactly the policy's pushable set", () => {
  // The whole fix depends on the database being asked about the right types.
  // A type in the list that the policy refuses would come back every sweep and
  // hold a place forever; a type missing from it is a notification recovery
  // can never reach.
  for (const type of Object.keys(PUSH_EVENT_POLICY)) {
    assert.equal(
      PUSHABLE_EVENT_TYPES.includes(type), isPushableEvent(type),
      `${type} disagrees between PUSHABLE_EVENT_TYPES and isPushableEvent`,
    );
  }
  assert.ok(PUSHABLE_EVENT_TYPES.length > 0, "the pushable set must not be empty");
  assert.ok(!PUSHABLE_EVENT_TYPES.includes("friend_request_rejected"), "a refusal must never be recoverable");
});

test("a hole past the old 200-row limit is reached, because covered work never enters the budget", async () => {
  // The defect, reproduced as data: 250 events in the window, the oldest 240
  // already queued inline, one genuine hole at position 241. The old read
  // would have spent its whole limit on the first 200 and returned nothing.
  const events = window(250);
  const backing = store(events);
  for (const event of events.slice(0, 240)) backing.cover(event.id);
  const hole = events[240];

  const { deps: d, written } = sweepDeps(backing);
  const result = await reconcileMissedEvents({ pageSize: 200 }, d);

  assert.deepEqual(written.includes(hole.id), true, "the hole behind the covered prefix must be recovered");
  assert.equal(result.recovered, 10, "the ten uncovered events, and nothing already done");
  assert.equal(result.scanned, 10, "covered work must not be scanned at all");
  assert.equal(result.exhausted, false);
});

test("a second pass over the same window writes nothing and costs nothing", async () => {
  const events = window(30);
  const backing = store(events);
  const { deps: d } = sweepDeps(backing);

  const first = await reconcileMissedEvents({ pageSize: 200 }, d);
  assert.equal(first.recovered, 30);

  const second = await reconcileMissedEvents({ pageSize: 200 }, d);
  assert.equal(second.recovered, 0);
  assert.equal(second.scanned, 0, "work completed by the first pass is not a candidate for the second");
  assert.equal(second.queued, 0);
});

test("a pass that runs out of budget resumes where it stopped instead of restarting", async () => {
  const events = window(500);
  const backing = store(events);
  // Nothing ever becomes covered, so without a cursor every pass would redo
  // the same prefix and the tail would never be reached.
  const { deps: d } = sweepDeps(backing, { accept: () => false });

  const first = await reconcileMissedEvents({ pageSize: 100, maxEvents: 200 }, d);
  assert.equal(first.scanned, 200);
  assert.equal(first.exhausted, true, "the budget stopped the pass before the window ended");
  assert.ok(first.resumeAfter, "an exhausted pass must hand back a resume point");
  assert.equal(first.resumeAfter.id, events[199].id);

  const second = await reconcileMissedEvents({ pageSize: 100, maxEvents: 200, resumeAfter: first.resumeAfter }, d);
  assert.equal(second.scanned, 200);
  assert.equal(second.resumeAfter.id, events[399].id, "the second pass covered the NEXT 200, not the same 200");

  const third = await reconcileMissedEvents({ pageSize: 100, maxEvents: 200, resumeAfter: second.resumeAfter }, d);
  assert.equal(third.scanned, 100, "the window has 500; the third pass finds the last hundred");
  assert.equal(third.exhausted, false);
  assert.equal(third.resumeAfter, null, "a finished window clears the cursor so the next pass starts over");
});

test("a cursor older than the window is dropped rather than used to skip", async () => {
  // A worker that idled: its resume point has aged out of the lookback. Using
  // it would step over everything written since.
  const events = window(5);
  const backing = store(events);
  const { deps: d, written } = sweepDeps(backing);

  const stale = { createdAt: minutesAgo(400), id: 1 };
  const result = await reconcileMissedEvents({ pageSize: 200, resumeAfter: stale }, d);

  assert.equal(result.recovered, 5, "every event in the window is still reachable");
  assert.equal(written.length, 5);
  assert.equal(backing.reads[0].after, null, "the stale cursor must not be passed to the read");
});

test("events sharing a timestamp are walked, not looped on", async () => {
  // A fan-out writes many notifications in the same microsecond. A cursor on
  // created_at alone either repeats the tie forever or steps over the rest of
  // it; the id is the tiebreak that makes the walk total.
  const at = minutesAgo(8);
  const events = Array.from({ length: 6 }, (_, i) => ({
    id: 2000 + i, user_id: 11, event_type: "mention", created_at: at, nav_target: {},
  }));
  const backing = store(events);
  const { deps: d } = sweepDeps(backing, { accept: () => false });

  const first = await reconcileMissedEvents({ pageSize: 2, maxEvents: 2 }, d);
  assert.equal(first.resumeAfter.id, 2001);
  const second = await reconcileMissedEvents({ pageSize: 2, maxEvents: 2, resumeAfter: first.resumeAfter }, d);
  assert.equal(second.scanned, 2);
  assert.equal(second.resumeAfter.id, 2003, "the tie is walked in id order");
});

test("recovered, still pending and expired are counted apart", async () => {
  // `directMessages` has the shortest TTL in the contract. An event past it
  // will never get a delivery row, so it is a loss to report rather than a
  // backlog to keep retrying — and it must not be counted as recovered.
  const ttlMinutes = TTL_SECONDS_BY_CATEGORY.directMessages / 60;
  const events = [
    { id: 3001, user_id: 11, event_type: "direct_message_received", created_at: new Date(NOW - (ttlMinutes + 10) * 60_000).toISOString(), nav_target: {} },
    { id: 3002, user_id: 11, event_type: "mention", created_at: minutesAgo(9), nav_target: {} },
    { id: 3003, user_id: 11, event_type: "mention", created_at: minutesAgo(8), nav_target: {} },
  ];
  const backing = store(events);
  // 3003 is taken by a concurrent inline enqueue between the read and the
  // write: the unique index absorbs it and this pass writes nothing for it.
  const { deps: d } = sweepDeps(backing, { accept: (row) => row.event_id !== 3003 });

  const result = await reconcileMissedEvents({
    lookbackMs: (ttlMinutes + 30) * 60_000, pageSize: 200,
  }, d);

  assert.equal(result.expired, 1, "past its own TTL");
  assert.equal(result.recovered, 1);
  assert.equal(result.pending, 1, "raced by the inline path, and still a candidate next pass");
  assert.equal(result.queued, 1);
});

test("a device that attached after the notification is not handed the backlog", async () => {
  const events = window(3);
  const backing = store(events);
  const base = sweepDeps(backing);
  // The only device attached one minute ago; every event here is older.
  base.deps.installationModel.listDispatchable = async () => [{
    installation_id: "9f1c7c22-0000-4000-8000-00000000abcd",
    attachment_revision: 1,
    attached_at: minutesAgo(1),
  }];

  const result = await reconcileMissedEvents({ pageSize: 200 }, base.deps);

  assert.equal(result.queued, 0, "recovery may only queue what the inline path would have queued");
  assert.equal(base.written.length, 0);
  assert.equal(result.pending, 3);
});

test("the sweep does no work at all while push delivery is off", async () => {
  const backing = store(window(50));
  const { deps: d, reads } = sweepDeps(backing, { enabled: false });

  const result = await reconcileMissedEvents({}, d);

  assert.equal(result.skipped, "push_disabled");
  assert.equal(reads.length, 0, "no candidate read is worth making when nothing can be sent");
});

test("a missing recovery read is reported, not silently treated as an empty window", async () => {
  // Recovery quietly doing nothing is the failure mode that produced this fix
  // in the first place. An unapplied migration must say so.
  const backing = store(window(5));
  const { deps: d } = sweepDeps(backing);
  d.deliveryModel = {
    ...d.deliveryModel,
    isPushStoreMissing: () => true,
    findRecoverableEvents: async () => { throw Object.assign(new Error("no function"), { code: "42883" }); },
  };

  const result = await reconcileMissedEvents({}, d);
  assert.equal(result.unavailable, "recovery_read_missing");
  assert.equal(result.queued, 0);
});
