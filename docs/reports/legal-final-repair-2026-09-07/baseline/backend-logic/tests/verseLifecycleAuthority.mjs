#!/usr/bin/env node
// Translation Layer V2 — workstream A. The Verse lifecycle authority's whole
// guard matrix, proven offline with fakes.
//
// The live certification (A5) creates and archives real Verses; this suite
// proves everything deterministic first, so the live run exercises integration
// and not arithmetic. Same posture as `translationResolverDry.mjs`.
//
// No network, no database, no writes.

import assert from "node:assert/strict";

import {
  makeVerseLifecycleService,
  LIFECYCLE_ERROR,
  DISCARD_ORIGIN,
  httpStatusForLifecycleError,
} from "../verseArch/lifecycle/verseLifecycleService.js";
import {
  VERSE_STATUS,
  TERMINAL_VERSE_STATUSES,
  TERMINAL_STATUS_IN_LIST,
  HIDDEN_BIRTH_STATUSES,
  isTerminalVerseStatus,
  isActiveVerseStatus,
} from "../verseArch/lifecycle/verseLifecycleStatus.js";

let passed = 0;
let failed = 0;
const queue = [];
function test(name, fn) {
  queue.push(async () => {
    try {
      await fn();
      passed += 1;
    } catch (error) {
      failed += 1;
      console.error(`FAIL ${name}\n  ${error.message}`);
    }
  });
}

const OWNER = 50;
const STRANGER = 99;

/**
 * Build a service over a one-row fake world. `calls` records every effect so a
 * test can assert that a rejected operation wrote NOTHING.
 */
function harness({
  verse = {},
  pinnedLegacy = false,
  statusWriteThrows = false,
  loadThrows = false,
  builderStateThrows = false,
  auditThrows = false,
  owned = [],
} = {}) {
  const row = {
    verse_id: 300,
    slug: "a-verse",
    template_key: "aesthetic_club",
    owner_user_id: OWNER,
    is_predefined: false,
    status: VERSE_STATUS.ACTIVE,
    ...verse,
  };
  const calls = { statuses: [], audits: [], reads: [], ownedQueries: [] };

  const service = makeVerseLifecycleService({
    async fetchVerseById(id, opts) {
      calls.reads.push({ id: Number(id), opts });
      if (loadThrows) throw new Error("load boom");
      return Number(id) === Number(row.verse_id) ? { ...row } : null;
    },
    async setVerseStatus(id, status) {
      if (statusWriteThrows) throw new Error("status boom");
      calls.statuses.push({ id: Number(id), status });
      row.status = status;
      return { verse_id: Number(id), status };
    },
    async fetchOwnedVersesByStatus(ownerId, statuses) {
      calls.ownedQueries.push({ ownerId: Number(ownerId), statuses });
      return owned;
    },
    async readVerseBuilderState() {
      if (builderStateThrows) throw new Error("builder boom");
      return { pinnedLegacy };
    },
    async recordOwnerAuditEvent(event) {
      if (auditThrows) throw new Error("audit boom");
      calls.audits.push(event);
      return { id: calls.audits.length };
    },
    logger: { warn() {}, error() {} },
  });

  return { service, calls, row };
}

const wroteNothing = (calls, why) => {
  assert.equal(calls.statuses.length, 0, `${why}: must not write a status`);
  assert.equal(calls.audits.length, 0, `${why}: must not write an audit row`);
};

// ------------------------------------------------------ status vocabulary --

test("terminal set names every non-servable status and excludes the birth statuses", () => {
  assert.deepEqual([...TERMINAL_VERSE_STATUSES], ["archived", "discarded", "deleted", "removed"]);
  for (const birth of HIDDEN_BIRTH_STATUSES) {
    assert.equal(TERMINAL_VERSE_STATUSES.includes(birth), false,
      `${birth} is a BIRTH status — filtering it at the model layer breaks ID-first creation`);
  }
});

test("the PostgREST filter literal is derived from the vocabulary, not hand-written", () => {
  assert.equal(TERMINAL_STATUS_IN_LIST, `(${TERMINAL_VERSE_STATUSES.map((s) => `"${s}"`).join(",")})`);
  assert.match(TERMINAL_STATUS_IN_LIST, /^\("archived","discarded",/);
});

test("status predicates are case- and whitespace-insensitive", () => {
  assert.equal(isTerminalVerseStatus("  ARCHIVED "), true);
  assert.equal(isTerminalVerseStatus("Discarded"), true);
  assert.equal(isTerminalVerseStatus("active"), false);
  assert.equal(isTerminalVerseStatus(null), false);
  assert.equal(isActiveVerseStatus(" Active"), true);
  assert.equal(isActiveVerseStatus("archived"), false);
});

test("archived and discarded are distinct values — the whole point of not needing a migration", () => {
  assert.notEqual(VERSE_STATUS.ARCHIVED, VERSE_STATUS.DISCARDED);
  assert.equal(isTerminalVerseStatus(VERSE_STATUS.ARCHIVED), true);
  assert.equal(isTerminalVerseStatus(VERSE_STATUS.DISCARDED), true);
});

// ------------------------------------------------------------ construction --

test("the factory refuses to build without every effectful dependency", () => {
  assert.throws(() => makeVerseLifecycleService({}), /missing dep/);
  assert.throws(() => makeVerseLifecycleService({
    fetchVerseById: () => {}, setVerseStatus: () => {},
    fetchOwnedVersesByStatus: () => {}, readVerseBuilderState: () => {},
  }), /recordOwnerAuditEvent/);
});

// -------------------------------------------------------------- archive OK --

test("owner archives an active Verse", async () => {
  const { service, calls } = harness();
  const result = await service.archiveVerse({ verseId: 300, actorUserId: OWNER });
  assert.equal(result.ok, true);
  assert.equal(result.status, VERSE_STATUS.ARCHIVED);
  assert.equal(result.previousStatus, VERSE_STATUS.ACTIVE);
  assert.equal(result.changed, true);
  assert.deepEqual(calls.statuses, [{ id: 300, status: "archived" }]);
});

test("archive records exactly one owner-audit row carrying before and after", async () => {
  const { service, calls } = harness();
  await service.archiveVerse({ verseId: 300, actorUserId: OWNER, traceId: "t-1" });
  assert.equal(calls.audits.length, 1);
  const [audit] = calls.audits;
  assert.equal(audit.actionType, "owner.lifecycle.archived");
  assert.equal(audit.verseId, 300);
  assert.equal(audit.actorUserId, OWNER);
  assert.deepEqual(audit.beforeState, { status: "active" });
  assert.deepEqual(audit.afterState, { status: "archived" });
  assert.equal(audit.traceId, "t-1");
  assert.equal(audit.metadata.slug, "a-verse");
});

test("archive loads the row with includeTerminal so an already-terminal Verse is recognisable", async () => {
  const { service, calls } = harness();
  await service.archiveVerse({ verseId: 300, actorUserId: OWNER });
  assert.equal(calls.reads[0].opts.includeTerminal, true);
});

test("archive is an idempotent no-op on an already-archived Verse", async () => {
  const { service, calls } = harness({ verse: { status: VERSE_STATUS.ARCHIVED } });
  const result = await service.archiveVerse({ verseId: 300, actorUserId: OWNER });
  assert.equal(result.ok, true);
  assert.equal(result.changed, false);
  assert.equal(result.status, VERSE_STATUS.ARCHIVED);
  wroteNothing(calls, "idempotent archive");
});

test("a truthy reason is recorded and clamped", async () => {
  const { service, calls } = harness();
  await service.archiveVerse({ verseId: 300, actorUserId: OWNER, reason: "x".repeat(500) });
  assert.equal(calls.audits[0].metadata.reason.length, 200);
});

// ----------------------------------------------------------- archive DENY ---

test("a non-owner cannot archive, and writes nothing", async () => {
  const { service, calls } = harness();
  const result = await service.archiveVerse({ verseId: 300, actorUserId: STRANGER });
  assert.equal(result.ok, false);
  assert.equal(result.code, LIFECYCLE_ERROR.NOT_OWNER);
  assert.equal(result.httpStatus, 403);
  wroteNothing(calls, "non-owner archive");
});

test("an unauthenticated actor cannot archive", async () => {
  for (const actor of [undefined, null, 0, -1, "", "abc", {}, NaN]) {
    const { service, calls } = harness();
    const result = await service.archiveVerse({ verseId: 300, actorUserId: actor });
    assert.equal(result.ok, false, `actor ${JSON.stringify(actor)} must fail`);
    assert.equal(result.code, LIFECYCLE_ERROR.INVALID_ACTOR);
    assert.equal(result.httpStatus, 401);
    wroteNothing(calls, `actor ${JSON.stringify(actor)}`);
  }
});

test("a predefined Verse is rejected outright", async () => {
  const { service, calls } = harness({ verse: { is_predefined: true } });
  const result = await service.archiveVerse({ verseId: 300, actorUserId: OWNER });
  assert.equal(result.code, LIFECYCLE_ERROR.PREDEFINED);
  assert.equal(result.httpStatus, 403);
  wroteNothing(calls, "predefined archive");
});

test("an ownerless legacy Verse is rejected before the predefined check can be fooled", async () => {
  const { service, calls } = harness({ verse: { owner_user_id: null } });
  const result = await service.archiveVerse({ verseId: 300, actorUserId: OWNER });
  assert.equal(result.ok, false);
  assert.equal(result.code, LIFECYCLE_ERROR.NOT_OWNER);
  wroteNothing(calls, "ownerless archive");
});

test("a pinned-legacy Verse is rejected outright", async () => {
  const { service, calls } = harness({ pinnedLegacy: true });
  const result = await service.archiveVerse({ verseId: 300, actorUserId: OWNER });
  assert.equal(result.code, LIFECYCLE_ERROR.PINNED_LEGACY);
  assert.equal(result.httpStatus, 409);
  wroteNothing(calls, "pinned-legacy archive");
});

test("an unreadable pinned-legacy guard fails CLOSED rather than assuming healthy", async () => {
  const { service, calls } = harness({ builderStateThrows: true });
  const result = await service.archiveVerse({ verseId: 300, actorUserId: OWNER });
  assert.equal(result.ok, false);
  assert.equal(result.code, LIFECYCLE_ERROR.WRITE_FAILED);
  wroteNothing(calls, "guard read failure");
});

test("a missing Verse is a clean not-found", async () => {
  const { service, calls } = harness();
  const result = await service.archiveVerse({ verseId: 9999, actorUserId: OWNER });
  assert.equal(result.code, LIFECYCLE_ERROR.NOT_FOUND);
  assert.equal(result.httpStatus, 404);
  wroteNothing(calls, "missing verse");
});

test("a non-numeric verse id is rejected before any read", async () => {
  for (const id of [undefined, null, 0, -3, "", "abc", "12; DROP TABLE verses", {}]) {
    const { service, calls } = harness();
    const result = await service.archiveVerse({ verseId: id, actorUserId: OWNER });
    assert.equal(result.code, LIFECYCLE_ERROR.INVALID_VERSE_ID, `id ${JSON.stringify(id)}`);
    assert.equal(calls.reads.length, 0, `id ${JSON.stringify(id)} must not reach the database`);
    wroteNothing(calls, `id ${JSON.stringify(id)}`);
  }
});

test("archiving a DISCARDED Verse answers not-found — the concept never leaks", async () => {
  const { service, calls } = harness({ verse: { status: VERSE_STATUS.DISCARDED } });
  const result = await service.archiveVerse({ verseId: 300, actorUserId: OWNER });
  assert.equal(result.code, LIFECYCLE_ERROR.NOT_FOUND);
  assert.equal(/discard/i.test(result.message), false, "the message must not name discarding");
  wroteNothing(calls, "archive of discarded");
});

test("a failed status write reports failure and never claims success", async () => {
  const { service, calls } = harness({ statusWriteThrows: true });
  const result = await service.archiveVerse({ verseId: 300, actorUserId: OWNER });
  assert.equal(result.ok, false);
  assert.equal(result.code, LIFECYCLE_ERROR.WRITE_FAILED);
  assert.equal(result.httpStatus, 500);
  assert.equal(calls.audits.length, 0, "no audit row for a write that did not happen");
});

test("a failed AUDIT write does not fail a transition that already succeeded", async () => {
  const { service, calls, row } = harness({ auditThrows: true });
  const result = await service.archiveVerse({ verseId: 300, actorUserId: OWNER });
  assert.equal(result.ok, true);
  assert.equal(row.status, VERSE_STATUS.ARCHIVED);
  assert.equal(calls.statuses.length, 1);
});

// -------------------------------------------------------------- restore ----

test("owner restores an archived Verse to active", async () => {
  const { service, calls } = harness({ verse: { status: VERSE_STATUS.ARCHIVED } });
  const result = await service.restoreVerse({ verseId: 300, actorUserId: OWNER });
  assert.equal(result.ok, true);
  assert.equal(result.status, VERSE_STATUS.ACTIVE);
  assert.equal(result.changed, true);
  assert.deepEqual(calls.statuses, [{ id: 300, status: "active" }]);
  assert.equal(calls.audits[0].actionType, "owner.lifecycle.restored");
});

test("restore is an idempotent no-op on an active Verse", async () => {
  const { service, calls } = harness();
  const result = await service.restoreVerse({ verseId: 300, actorUserId: OWNER });
  assert.equal(result.ok, true);
  assert.equal(result.changed, false);
  wroteNothing(calls, "idempotent restore");
});

test("a DISCARDED Verse is NOT restorable", async () => {
  const { service, calls } = harness({ verse: { status: VERSE_STATUS.DISCARDED } });
  const result = await service.restoreVerse({ verseId: 300, actorUserId: OWNER });
  assert.equal(result.ok, false);
  assert.equal(result.code, LIFECYCLE_ERROR.NOT_ARCHIVED);
  wroteNothing(calls, "restore of discarded");
});

test("the never-written legacy terminal statuses are not restorable either", async () => {
  for (const status of ["deleted", "removed"]) {
    const { service, calls } = harness({ verse: { status } });
    const result = await service.restoreVerse({ verseId: 300, actorUserId: OWNER });
    assert.equal(result.code, LIFECYCLE_ERROR.NOT_ARCHIVED, status);
    wroteNothing(calls, `restore of ${status}`);
  }
});

test("a non-owner cannot restore", async () => {
  const { service, calls } = harness({ verse: { status: VERSE_STATUS.ARCHIVED } });
  const result = await service.restoreVerse({ verseId: 300, actorUserId: STRANGER });
  assert.equal(result.code, LIFECYCLE_ERROR.NOT_OWNER);
  wroteNothing(calls, "non-owner restore");
});

// -------------------------------------------------------------- discard ----

test("discard puts a Verse into its own terminal status, not archived", async () => {
  const { service, calls } = harness();
  const result = await service.discardVerse({ verseId: 300, actorUserId: OWNER, origin: DISCARD_ORIGIN.REROLL });
  assert.equal(result.ok, true);
  assert.equal(result.status, VERSE_STATUS.DISCARDED);
  assert.deepEqual(calls.statuses, [{ id: 300, status: "discarded" }]);
  assert.equal(calls.audits[0].actionType, "owner.lifecycle.discarded");
  assert.equal(calls.audits[0].metadata.origin, "reroll");
});

test("discard SKIPS the pinned-legacy guard — half-created litter is exactly its job", async () => {
  const { service, calls } = harness({ pinnedLegacy: true });
  const result = await service.discardVerse({ verseId: 300, actorUserId: OWNER });
  assert.equal(result.ok, true, "a Verse with no recipe identity must still be discardable");
  assert.deepEqual(calls.statuses, [{ id: 300, status: "discarded" }]);
});

test("discard still refuses a non-owner and a predefined Verse", async () => {
  const stranger = harness();
  const r1 = await stranger.service.discardVerse({ verseId: 300, actorUserId: STRANGER });
  assert.equal(r1.code, LIFECYCLE_ERROR.NOT_OWNER);
  wroteNothing(stranger.calls, "non-owner discard");

  const predefined = harness({ verse: { is_predefined: true } });
  const r2 = await predefined.service.discardVerse({ verseId: 300, actorUserId: OWNER });
  assert.equal(r2.code, LIFECYCLE_ERROR.PREDEFINED);
  wroteNothing(predefined.calls, "predefined discard");
});

test("discard is idempotent", async () => {
  const { service, calls } = harness({ verse: { status: VERSE_STATUS.DISCARDED } });
  const result = await service.discardVerse({ verseId: 300, actorUserId: OWNER });
  assert.equal(result.ok, true);
  assert.equal(result.changed, false);
  wroteNothing(calls, "idempotent discard");
});

test("discarding an ARCHIVED Verse is allowed — an operator cleaning up beats a stuck row", async () => {
  const { service, calls } = harness({ verse: { status: VERSE_STATUS.ARCHIVED } });
  const result = await service.discardVerse({
    verseId: 300, actorUserId: OWNER, origin: DISCARD_ORIGIN.OPERATOR_CLEANUP, detail: "verse 217 cleanup",
  });
  assert.equal(result.ok, true);
  assert.equal(result.status, VERSE_STATUS.DISCARDED);
  assert.equal(calls.audits[0].metadata.detail, "verse 217 cleanup");
});

// --------------------------------------------------------- archived list ---

test("the archived list is owner-scoped and asks for ARCHIVED only", async () => {
  const { service, calls } = harness({ owned: [{ verse_id: 1, status: "archived" }] });
  const result = await service.listArchivedVerses({ actorUserId: OWNER });
  assert.equal(result.ok, true);
  assert.equal(result.verses.length, 1);
  assert.deepEqual(calls.ownedQueries, [{ ownerId: OWNER, statuses: ["archived"] }]);
  assert.equal(calls.ownedQueries[0].statuses.includes("discarded"), false,
    "a discarded Verse must never appear in the owner's archived list");
});

test("the archived list refuses an unauthenticated actor", async () => {
  const { service, calls } = harness();
  const result = await service.listArchivedVerses({ actorUserId: null });
  assert.equal(result.ok, false);
  assert.equal(result.code, LIFECYCLE_ERROR.INVALID_ACTOR);
  assert.equal(calls.ownedQueries.length, 0);
});

// ------------------------------------------------------------- http map ----

test("every declared error code maps to a deliberate HTTP status", () => {
  const expected = {
    invalid_verse_id: 400, invalid_actor: 401, verse_not_found: 404,
    not_verse_owner: 403, predefined_verse: 403, pinned_legacy_verse: 409,
    verse_not_archived: 409, lifecycle_write_failed: 500,
  };
  for (const code of Object.values(LIFECYCLE_ERROR)) {
    assert.equal(httpStatusForLifecycleError(code), expected[code], code);
  }
  assert.equal(httpStatusForLifecycleError("something_new"), 500);
});

// ---------------------------------------------------------------- run ------

for (const run of queue) await run();
console.log(`\nverseLifecycleAuthority: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
