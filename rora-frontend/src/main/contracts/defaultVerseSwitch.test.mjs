// Release 2.2.18 (owner item 10): the default Verse is an inset switch; off means no default at all.
import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SWITCH_ERROR, DEFAULT_VERSE_PATH, createDefaultSwitch, sendDefaultVerse } from "../utils/defaultVerse.js";

const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };

test("on is POST with the Verse, off is DELETE of the default", async () => {
  const calls = [];
  const client = { post: async (...args) => calls.push(["post", ...args]), delete: async (...args) => calls.push(["delete", ...args]) };
  await sendDefaultVerse(client, true, { verseType: "aesthetics", verseId: 12 });
  await sendDefaultVerse(client, true, { verseType: "music", verseId: "nope" });
  await sendDefaultVerse(client, false, { verseType: "aesthetics", verseId: 12 });
  assert.deepEqual(calls, [
    ["post", DEFAULT_VERSE_PATH, { verseType: "aesthetics", verseId: 12 }],
    ["post", DEFAULT_VERSE_PATH, { verseType: "music" }],
    ["delete", DEFAULT_VERSE_PATH],
  ]);
});

test("the switch moves at once and keeps the answer until the subaccounts carry it", async () => {
  const states = [], gate = deferred(), sync = deferred(), sent = [];
  const control = createDefaultSwitch({ send: async (on) => { sent.push(on); await gate.promise; }, afterSuccess: () => sync.promise, publish: (s) => states.push(s) });
  const done = control.toggle(false, false);
  assert.deepEqual(states.at(-1), { wanted: true, pending: true, error: "" });
  gate.resolve(); await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(states.at(-1), { wanted: true, pending: true, error: "" }, "still on while the subaccounts are re-read");
  sync.resolve(); assert.deepEqual(await done, { ok: true, value: true });
  assert.deepEqual(states.at(-1), { wanted: null, pending: false, error: "" });
  assert.deepEqual(sent, [true]);
});

test("until the server ships the DELETE, turning it off reverts cleanly with the reason in place", async () => {
  const states = [];
  const control = createDefaultSwitch({ send: async (on) => { if (!on) throw Object.assign(Error("404"), { response: { status: 404 } }); },
    publish: (s) => states.push(s) });
  const result = await control.toggle(true, true);
  assert.equal(result.ok, false);
  assert.deepEqual(states[0], { wanted: false, pending: true, error: "" }, "it moved at once");
  assert.deepEqual(states.at(-1), { wanted: null, pending: false, error: DEFAULT_SWITCH_ERROR }, "and fell back to the server's answer (on)");
});

test("a change of mind while a request is out sends one more, never more", async () => {
  const gate = deferred(), sent = [];
  const control = createDefaultSwitch({ send: async (on) => { sent.push(on); if (sent.length === 1) await gate.promise; }, publish: () => {} });
  const done = control.toggle(false, false);
  control.toggle(true, false);
  control.toggle(false, false);
  gate.resolve();
  assert.deepEqual(await done, { ok: true, value: true });
  assert.deepEqual(sent, [true], "on, off, on again before the answer: only the first request was needed");
  const back = createDefaultSwitch({ send: async (on) => { sent.push(on); }, publish: () => {} });
  const flip = back.toggle(false, false); back.toggle(true, false);
  assert.deepEqual(await flip, { ok: true, value: false });
  assert.deepEqual(sent.slice(1), [true, false]);
});
