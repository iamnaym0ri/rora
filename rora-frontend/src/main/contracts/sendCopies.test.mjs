import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isSendCopy, newestShown, withoutSendCopies } from "../messages/lib/sendCopies.js";

/**
 * One send, one row (sendCopies.js; MessagesSection's send queue and loads).
 *
 * W-A on the Galaxy A16 (C5, 6 Oct): in a conversation open on screen, a send
 * whose answer was cut after the server's 201 (or held 4 s) showed the
 * message twice for about 0.9 s: the doorbell's reread brought the server's
 * copy while the pending row waited for the operation check that settles it
 * by ID. The thread's rows carry no operation ID. These cases replay the
 * component's own state changes (copied below, and pinned by the wiring tests
 * at the end) and count copies the way the device script did: rows of ours
 * with the cue's exact text, in order, "pending", "failed" or "sent".
 *
 * Run: node --test src/main/contracts/sendCopies.test.mjs
 */

const ME = 7;
const PEER = 9;
const THREAD = 2;

// A server row as toMainMessage holds it; `at` is the server's stamp.
const server = (id, body, at, { sender = ME, meta = {}, attachments = [] } = {}) => ({
  id, threadId: THREAD, senderId: sender, body, meta, attachments, createdAt: `2026-10-06T${at}.000Z`, editedAt: null, pending: false,
});
// A pending row as sendMainMessage adds it (its time is the phone's).
let typed = 0;
const pending = (body, meta = {}) => ({
  id: `tmp_${++typed}`, threadId: THREAD, senderId: ME, body, createdAt: new Date().toISOString(), pending: true, meta,
});

// MessagesSection's state changes, as they are (see the wiring tests below).
function mergeById(rows) {
  const map = new Map();
  for (const row of rows) map.set(String(row.id ?? row.messageId), row);
  return [...map.values()];
}
// loadThread's full reread: the snapshot, then this conversation's pending or
// stopped rows whose send is live.
const fullReread = (prev, snapshot, live) => mergeById([
  ...snapshot,
  ...prev.filter((row) => (row.pending || row.failed) && String(row.threadId) === String(THREAD) && live.includes(row.id)),
]);
const sinceMerge = (prev, rows) => mergeById([...prev, ...rows]);
const settle = (prev, optimisticId, payload) => (
  prev.some((row) => String(row.id) === String(payload.id))
    ? prev.filter((row) => String(row.id) !== String(optimisticId))
    : prev.map((row) => (String(row.id) === String(optimisticId) ? { ...payload, pending: false } : row))
);
// deliverQueuedMessage's markPosted, in a conversation that has loaded.
const markPosted = (prev, optimisticId) => prev.map((row) => (
  String(row.id) === String(optimisticId) ? { ...row, postedAfter: newestShown(prev, THREAD) } : row
));
const stop = (prev, optimisticId, released) => prev.map((row) => (
  String(row.id) === String(optimisticId)
    ? { ...row, pending: false, failed: true, failLabel: "Not confirmed · Tap to retry", ...(released ? { postedAfter: null } : {}) }
    : row
));

const states = (rows, text) => rows
  .filter((row) => Number(row.senderId) === ME && row.body === text)
  .map((row) => (row.failed ? "failed" : row.pending ? "pending" : "sent"));
const copies = (rows, text) => states(withoutSendCopies(rows, ME), text);
const shownIds = (rows) => withoutSendCopies(rows, ME).map((row) => row.id);

// An earlier identical message (the device runs reused cues), a reply, and the newest.
const HISTORY = Object.freeze([
  server(229, "cue", "15:15:12"),
  server(230, "hello", "15:16:00", { sender: PEER }),
  server(252, "other", "15:31:00"),
]);

test("a lost answer: the reread's copy is not shown beside the pending row, which keeps its place and state", () => {
  const send = pending("cue");
  let rows = [...HISTORY, send];
  rows = markPosted(rows, send.id);
  // The answer is cut after the 201; the doorbell's reread brings the copy.
  const copy = server(253, "cue", "15:32:34");
  rows = fullReread(rows, [...HISTORY, copy], [send.id]);
  // Negative control: the list as loaded is what the A16 showed.
  assert.deepEqual(states(rows, "cue"), ["sent", "sent", "pending"]);
  assert.deepEqual(copies(rows, "cue"), ["sent", "pending"], "one row for the send; the earlier identical message is its own");
  assert.deepEqual(shownIds(rows), [229, 230, 252, send.id], "the pending row keeps its place");
  assert.equal(withoutSendCopies(rows, ME).at(-1), rows.at(-1), "and is the same row: words, attachments, state");
  assert.equal(rows.some((row) => row.id === 253), true, "the copy stays in the list");
  // The operation check answers: settled by ID, in one change.
  rows = settle(rows, send.id, copy);
  assert.deepEqual(copies(rows, "cue"), ["sent", "sent"]);
  assert.deepEqual(shownIds(rows), [229, 230, 252, 253]);
});

test("a late answer: one row while it is held, after the check settles it, and after the answer lands", () => {
  const send = pending("late cue");
  let rows = markPosted([...HISTORY, send], send.id);
  rows = fullReread(rows, HISTORY, [send.id]); // read before the server stored it
  assert.deepEqual(copies(rows, "late cue"), ["pending"]);
  const copy = server(254, "late cue", "15:32:48");
  rows = fullReread(rows, [...HISTORY, copy], [send.id]);
  assert.deepEqual(states(rows, "late cue"), ["sent", "pending"], "negative control");
  assert.deepEqual(copies(rows, "late cue"), ["pending"]);
  rows = settle(rows, send.id, copy); // the operation check
  assert.deepEqual(copies(rows, "late cue"), ["sent"]);
  rows = settle(rows, send.id, copy); // the held answer, released
  rows = fullReread(rows, [...HISTORY, copy], []);
  assert.deepEqual(copies(rows, "late cue"), ["sent"]);
});

test("since loads and the stream add the copy after the pending row: still one row, in the pending row's place", () => {
  const send = pending("cue");
  let rows = markPosted([...HISTORY, send], send.id);
  const copy = server(253, "cue", "15:32:34");
  rows = sinceMerge(rows, [copy]);
  assert.deepEqual(copies(rows, "cue"), ["sent", "pending"]);
  assert.deepEqual(shownIds(rows), [229, 230, 252, send.id]);
  rows = sinceMerge(rows, [copy]); // the stream's insert, deduplicated
  assert.deepEqual(copies(rows, "cue"), ["sent", "pending"]);
});

test("twins (two operations, both answered) stay two at every step", () => {
  const first = pending("twin");
  const second = pending("twin");
  let rows = markPosted([...HISTORY, first, second], first.id);
  const one = server(253, "twin", "15:32:19");
  rows = settle(rows, first.id, one);
  assert.deepEqual(copies(rows, "twin"), ["sent", "pending"]);
  // One submission per conversation: the second is posted once the first settled.
  rows = markPosted(rows, second.id);
  const two = server(254, "twin", "15:32:20");
  rows = fullReread(rows, [...HISTORY, one, two], [second.id]);
  assert.deepEqual(copies(rows, "twin"), ["sent", "pending"]);
  rows = settle(rows, second.id, two);
  assert.deepEqual(copies(rows, "twin"), ["sent", "sent"]);
});

test("twins with the first answer lost: the queued twin stands for nothing, and never hides the first", () => {
  const first = pending("twin");
  const second = pending("twin");
  let rows = markPosted([...HISTORY, first, second], first.id);
  const one = server(253, "twin", "15:33:11");
  rows = fullReread(rows, [...HISTORY, one], [first.id, second.id]);
  assert.deepEqual(states(rows, "twin"), ["sent", "pending", "pending"], "negative control (the A16's twins-rst)");
  assert.deepEqual(copies(rows, "twin"), ["pending", "pending"]);
  rows = settle(rows, first.id, one); // the operation check
  assert.deepEqual(copies(rows, "twin"), ["sent", "pending"]);
  rows = markPosted(rows, second.id);
  assert.deepEqual(copies(rows, "twin"), ["sent", "pending"], "the first is older than what the second was posted after");
  // The second answer is lost too.
  const two = server(254, "twin", "15:33:14");
  rows = fullReread(rows, [...HISTORY, one, two], [second.id]);
  assert.deepEqual(copies(rows, "twin"), ["sent", "pending"]);
  rows = settle(rows, second.id, two);
  assert.deepEqual(copies(rows, "twin"), ["sent", "sent"]);
  // Negative control: a mark taken when the second was typed, not posted,
  // hid the first twin behind it. That is why it is taken at posting.
  const early = { ...second, postedAfter: newestShown(HISTORY, THREAD) };
  assert.deepEqual(copies([...HISTORY, one, early], "twin"), ["pending"]);
});

test("an attachment message: one row, and the row shown keeps its own attachment until the send settles", () => {
  const local = { name: "IMG_0412.jpg", type: "image/jpeg", url: "blob:local-preview", size: 48213 };
  const send = pending("[attachment]", { attachments: [local] });
  let rows = markPosted([...HISTORY, send], send.id);
  const stored = { name: "IMG_0412.jpg", type: "image/jpeg", size: 48213, url: "https://media.example/m/1" };
  const copy = server(255, "[attachment]", "15:34:05", { meta: { attachments: [stored] }, attachments: [stored] });
  rows = fullReread(rows, [...HISTORY, copy], [send.id]);
  assert.deepEqual(copies(rows, "[attachment]"), ["pending"]);
  assert.equal(withoutSendCopies(rows, ME).at(-1).meta.attachments[0].url, "blob:local-preview");
  rows = settle(rows, send.id, copy);
  assert.deepEqual(copies(rows, "[attachment]"), ["sent"]);
  assert.equal(withoutSendCopies(rows, ME).at(-1).attachments[0].url, "https://media.example/m/1");
  // The same words with another number of attachments are another message.
  const marked = markPosted([...HISTORY, send], send.id).at(-1);
  assert.equal(isSendCopy(server(256, "[attachment]", "15:34:06", { attachments: [stored, stored] }), marked, ME), false);
});

test("only a message of ours with the same words and reply, newer than the posting, stands in", () => {
  const send = { ...pending("cue", { replyToMessageId: 230 }), postedAfter: newestShown(HISTORY, THREAD) };
  const reply = { replyToMessageId: "230" };
  const at = "15:32:34";
  assert.equal(isSendCopy(server(253, "cue", at, { meta: reply }), send, ME), true, "the server stores the reply id as text");
  assert.equal(isSendCopy(server(253, "cue", at, { meta: reply, sender: PEER }), send, ME), false, "someone else's");
  assert.equal(isSendCopy(server(253, "cue", at), send, ME), false, "no reply");
  assert.equal(isSendCopy(server(253, "cue ", at, { meta: reply }), send, ME), false, "other words");
  assert.equal(isSendCopy(server(253, "cue", at, { meta: { ...reply, forwarded: true } }), send, ME), false, "forwarded");
  assert.equal(isSendCopy(server(253, "cue", at, { meta: { ...reply, type: "shared_content" } }), send, ME), false, "shared");
  assert.equal(isSendCopy({ ...server(253, "cue", at, { meta: reply }), threadId: 3 }, send, ME), false, "another conversation");
  assert.equal(isSendCopy(server(251, "cue", "15:30:59", { meta: reply }), send, ME), false, "older than the posting");
  assert.equal(isSendCopy(server(253, "cue", at, { meta: reply }), { ...send, postedAfter: null }, ME), false, "released");
  assert.equal(isSendCopy(server(253, "cue", at, { meta: reply }), { ...send, postedAfter: undefined }, ME), false, "not posted");
  assert.equal(isSendCopy(server(253, "cue", at, { meta: reply }), send, null), false, "no viewer");
});

test("nothing is dropped: a send refused outright stands for nothing, and one settled as another message shows both", () => {
  const send = pending("cue");
  let rows = markPosted([...HISTORY, send], send.id);
  const elsewhere = server(253, "cue", "15:32:34"); // the same words from another device
  rows = fullReread(rows, [...HISTORY, elsewhere], [send.id]);
  assert.deepEqual(copies(rows, "cue"), ["sent", "pending"]);
  // Refused outright, the journal released: the other message shows at once.
  assert.deepEqual(copies(stop(rows, send.id, true), "cue"), ["sent", "sent", "failed"]);
  // Stopped unconfirmed, the journal still holding it: once, failed.
  assert.deepEqual(copies(stop(rows, send.id, false), "cue"), ["sent", "failed"]);
  // Settled by ID as a different message: both are shown.
  rows = settle(rows, send.id, server(254, "cue", "15:32:35"));
  assert.deepEqual(shownIds(rows), [229, 230, 252, 253, 254]);
});

test("a row stands in for one copy at most, oldest first; without a posting the list is as it is", () => {
  const base = newestShown(HISTORY, THREAD);
  const a = { ...pending("cue"), postedAfter: base };
  const b = { ...pending("cue"), postedAfter: base };
  const one = server(253, "cue", "15:32:34");
  const two = server(254, "cue", "15:32:35");
  assert.deepEqual(shownIds([...HISTORY, one, a, b]), [229, 230, 252, a.id, b.id]);
  assert.deepEqual(shownIds([...HISTORY, one, two, a, b]), [229, 230, 252, a.id, b.id]);
  const rows = [...HISTORY, one, pending("cue")];
  assert.equal(withoutSendCopies(rows, ME), rows);
});

test("what a send is posted after: the newest server row of its conversation, in the server's order", () => {
  assert.deepEqual(newestShown([], THREAD), { createdAt: null, id: null });
  assert.deepEqual(newestShown([HISTORY[2], HISTORY[0], HISTORY[1], pending("x")], THREAD), { createdAt: HISTORY[2].createdAt, id: 252 });
  const sameInstant = [{ ...HISTORY[0], id: 300 }, { ...HISTORY[0], id: 299 }];
  assert.equal(newestShown(sameInstant, THREAD).id, 300);
  assert.deepEqual(newestShown([{ ...HISTORY[0], threadId: 3 }], THREAD), { createdAt: null, id: null });
  assert.equal(newestShown([{ ...HISTORY[0], createdAt: null }], THREAD), null, "rows it cannot order: nothing stands in");
  // Microseconds, as the database writes them, order like milliseconds here.
  const micro = { ...HISTORY[2], createdAt: "2026-10-06T15:31:00.000123+00:00" };
  assert.equal(isSendCopy(server(253, "cue", "15:32:34"), { ...pending("cue"), postedAfter: newestShown([micro], THREAD) }, ME), true);
});

test("twins on their way at once (a text goes on while the first waits out a retry): a copy settled to its own send is never taken by the other", () => {
  // Integration with the media-safety queues: each submission has its own
  // journal entry and one queue per conversation, so the second can be posted
  // while the first waits out a retry after a lost answer.
  const first = pending("twin2");
  const second = pending("twin2");
  let rows = markPosted([...HISTORY, first, second], first.id);
  rows = markPosted(rows, second.id);
  const settled = new Set();
  const copiesNow = () => states(withoutSendCopies(rows, ME, { settled }), "twin2");
  // The second commits first; its answer settles it by ID.
  const b = server(254, "twin2", "15:32:40");
  rows = settle(rows, second.id, b);
  settled.add(String(b.id));
  // Negative control: without the settled ids the waiting first row took the
  // second's copy, and the second message vanished while the first waited.
  assert.deepEqual(states(withoutSendCopies(rows, ME), "twin2"), ["pending"]);
  assert.deepEqual(copiesNow(), ["pending", "sent"], "the first still waits; the second shows as sent");
  // The first's retry posts it (its first POST never committed); its copy comes later.
  const a = server(255, "twin2", "15:32:52");
  rows = sinceMerge(rows, [a]);
  assert.deepEqual(copiesNow(), ["pending", "sent"], "the first's own copy is hidden behind its row, not the second's");
  rows = settle(rows, first.id, a);
  settled.add(String(a.id));
  assert.deepEqual(copiesNow(), ["sent", "sent"]);
  assert.equal(isSendCopy(b, { ...first, postedAfter: newestShown(HISTORY, THREAD) }, ME, { settled }), false);
});

// The wiring lives inside the component; these stop a later edit quietly
// undoing it.
const section = readFileSync(new URL("../messages/MessagesSection.jsx", import.meta.url), "utf8");
const between = (from, to) => {
  const start = section.indexOf(from);
  assert.ok(start > 0, `${from} is where this file says it is`);
  return section.slice(start, section.indexOf(to, start));
};
const deliver = between("const deliverQueuedMessage = useCallback(", "deliverJobRef.current = deliverQueuedMessage;");
const settleSource = between("const settleSentMessage = useCallback(", "}, []);");

test("the conversation renders without send copies; its count and newest row are what it shows", () => {
  assert.match(section, /const shownMessages = useMemo\(\(\) => withoutSendCopies\(messages, user\?\.id, \{ settled: settledSendIdsRef\.current \}\), \[messages, user\?\.id\]\);/);
  assert.match(section, /return mergeCallTimeline\(shownMessages, callHistory\.cards\)\.map\(\(\{ message, call: card \}\) => \{/);
  assert.doesNotMatch(section, /return messages\.map\(\(message\) => \{/);
  assert.match(section, /const activeMessageCount = activeMode === "main" \? shownMessages\.length/);
  assert.match(section, /const lastActiveMessage = activeMode === "main" \? shownMessages\[shownMessages\.length - 1\]/);
});

test("a new submission is marked as it is posted, a retry of it keeps the mark, and a released stop clears it", () => {
  // Each submission's first POST (attempt 0 of a job that is not resuming an
  // operation); every later try of the same operation keeps the mark.
  assert.match(deliver, /if \(!job\.owned\(\)\) return undefined;\s*(\/\/[^\n]*\n\s*)*if \(!job\.recovering && job\.attempt === 0\) markPosted\(\);/);
  assert.match(deliver, /result = job\.actions\.get\?\.\(\)\?\.state === 'confirmed'\s*\? await job\.actions\.check\(\)\s*: await job\.actions\.retry\(/);
  assert.match(deliver, /if \(loadedThreadRef\.current !== String\(job\.threadId\)\) return;/);
  assert.match(deliver, /postedAfter: newestShown\(prev, job\.threadId\)/);
  assert.match(deliver, /\.\.\.\(released \? \{ postedAfter: null \} : \{\}\)/);
  assert.equal((section.match(/postedAfter/g) || []).length, 2, "set once, cleared once, nowhere else");
});

test("settleSentMessage records the copy it settled, so no other send stands for it", () => {
  assert.match(settleSource, /if \(payload\?\.id != null\) settledSendIdsRef\.current\.add\(String\(payload\.id\)\);/);
});

test("settleSentMessage and the full reread are the state changes these cases replay", () => {
  assert.match(settleSource, /prev\.some\(\(row\) => String\(row\.id\) === String\(payload\.id\)\)\s*\? prev\.filter\(\(row\) => String\(row\.id\) !== String\(optimisticId\)\)\s*: prev\.map\(\(row\) => \(String\(row\.id\) === String\(optimisticId\) \? \{ \.\.\.payload, pending: false \} : row\)\)/);
  assert.match(section, /\.\.\.prev\.filter\(\(row\) => \(row\.pending \|\| row\.failed\) && String\(row\.threadId\) === String\(threadId\) && sendLive\(row\)\),/);
});
