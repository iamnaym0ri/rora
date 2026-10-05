import { test } from "node:test";
import assert from "node:assert/strict";
import { withoutCachedDmReadPositions } from "../verseArch/contracts/dmThreadCachePrivacy.js";

test("old cache: every member alias loses raw marks without changing identity, unread or caller-owned input", () => {
  const self = { id: 10, userId: 1, lastReadAt: "self-position", profiledata: { name: "Self" } };
  const peer = { id: 20, userId: 2, lastReadAt: "peer-position", last_read_at: "older-peer-position", role: "member" };
  const thread = { id: "thread", unreadCount: 7, title: "A conversation", members: [self, peer], other: peer, others: [peer] };
  const row = { id: 10, user_id: 1, acc_settings: { following: [20], dm_threads: [thread] } };
  const original = structuredClone(row);
  const clean = withoutCachedDmReadPositions(row);
  assert.doesNotMatch(JSON.stringify(clean), /self-position|peer-position|lastReadAt|last_read_at/);
  const expected = structuredClone(original);
  for (const member of [...expected.acc_settings.dm_threads[0].members, expected.acc_settings.dm_threads[0].other, ...expected.acc_settings.dm_threads[0].others]) {
    delete member.lastReadAt;
    delete member.last_read_at;
  }
  assert.deepEqual(clean, expected);
  assert.deepEqual(row, original, "projection must not mutate stored/caller data");
});

test("unidentified and malformed member caches cannot preserve raw positions", () => {
  const clean = withoutCachedDmReadPositions({ acc_settings: { dm_threads: [
    { members: [{ lastReadAt: "unknown-owner" }, null, 2], other: { last_read_at: null }, others: { lastReadAt: "malformed" } },
    { members: { last_read_at: "malformed" }, other: null },
  ] } });
  assert.deepEqual(clean.acc_settings.dm_threads, [
    { members: [{}, null, 2], other: {}, others: [] },
    { members: [], other: null },
  ]);
  assert.deepEqual(withoutCachedDmReadPositions({ acc_settings: { dm_threads: { members: [{ lastReadAt: "bad" }] } } }),
    { acc_settings: { dm_threads: [] } });
});

test("legacy JSON string settings are projected; unrelated settings/text and absent caches stay untouched", () => {
  const settings = { theme: "dark", notes: "lastReadAt is a word here", dm_threads: [{ members: [{ id: 1, lastReadAt: "hidden" }] }] };
  const row = { acc_settings: JSON.stringify(settings) };
  const clean = withoutCachedDmReadPositions(row);
  assert.equal(typeof clean.acc_settings, "string");
  assert.deepEqual(JSON.parse(clean.acc_settings), { ...settings, dm_threads: [{ members: [{ id: 1 }] }] });
  for (const untouched of [null, {}, { acc_settings: { theme: "dark" } }, { acc_settings: "invalid JSON" }]) {
    assert.equal(withoutCachedDmReadPositions(untouched), untouched);
  }
});
