import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * A lost send's answer (MessagesSection: reconcileSends, deliverQueuedMessage,
 * loadThread).
 *
 * Owner window A (8B round 3): the send's answer was cut after the server's
 * 201; the doorbell's reread brought the server's copy while the pending row
 * waited out the 1.5 s retry delay, so the message showed twice for about
 * 2.2 s (the server held one). A hung answer could keep both for up to the
 * 30 s request limit, and a send that settled while another conversation was
 * open left its greyed copy in that conversation's memory. The fix asks the
 * server by the send's operation ID as soon as a load shows one of our
 * messages, never by text: two deliberate identical messages stay two.
 * peek's own behaviour is tested in src/platform/recovery.test.mjs; these are
 * source-text assertions because the decisions live inside the component.
 *
 * Run: node --test src/main/contracts/messagesSendReconcile.test.mjs
 */

const section = readFileSync(new URL("../messages/MessagesSection.jsx", import.meta.url), "utf8");
const between = (from, to) => {
  const start = section.indexOf(from);
  assert.ok(start > 0, `${from} is where this file says it is`);
  return section.slice(start, section.indexOf(to, start));
};
const reconcile = between("const reconcileSends = useCallback(", "reconcileSendsRef.current = reconcileSends;");
const deliver = between("const deliverQueuedMessage = useCallback(", "deliverJobRef.current = deliverQueuedMessage;");
const queues = readFileSync(new URL("../messages/lib/sendQueues.js", import.meta.url), "utf8");
const reliableHook = readFileSync(new URL("../../platform/useReliableAction.js", import.meta.url), "utf8");
const sendMain = between("const sendMainMessage = useCallback(async () => {", "const repickFilesFor = useCallback(");
const loadThread = between("const loadThread = useCallback(async (", "}, []);");

test("a load showing one of ours asks by operation ID, never by text", () => {
  assert.match(reconcile, /job\.actions\.peek\(\)/);
  assert.match(reconcile, /settleSentMessage\(job\.optimisticId, payload\)/);
  assert.doesNotMatch(reconcile, /\.body\b|\.text\b|createdAt/, "no matching by words or time");
});

test("only a send that has started (or waits to retry), or one stopped unconfirmed, is asked about", () => {
  // In flight: every conversation's started head and every send waiting out a
  // retry (media-safety: one queue per conversation, waits off the queue).
  assert.match(reconcile, /sendQueuesRef\.current\.inFlight\(\)/);
  assert.match(queues, /inFlight: \(\) => \[\.\.\.\[\.\.\.queues\.values\(\)\]\.map\(\(queue\) => queue\[0\]\)\.filter\(\(job\) => job\?\.started\), \.\.\.waiting\.keys\(\)\]/);
  assert.match(reconcile, /filter\(\(job\) => job\.recovering && !job\.needsFiles\)/);
});

test("found committed: a waiting retry wakes, a hung request is let go, a stopped send finishes its journal", () => {
  assert.match(reconcile, /\} else if \(job\.wake\) \{\s*job\.wake\(\);/);
  assert.match(reconcile, /job\.confirmed = true;\s*job\.actions\.cancel\?\.\(\);/);
  // (A kept "Not sent" copy of it is forgotten on the way: it was sent after all.)
  assert.match(reconcile, /failedSendsRef\.current\.delete\(String\(job\.optimisticId\)\);\s*if \(job\.refused\) unsentSends\.drop\(user\?\.id, job\.threadId, job\.optimisticId\);\s*sendQueuesRef\.current\.enqueue\(/);
});

test("the retry wait can be cut short, and a confirmed send retries once at once (the retry checks first)", () => {
  // The wait is a timer of the conversation's queue (lib/sendQueues.js); waking
  // it clears the timer and puts the send back at the front.
  assert.match(queues, /job\.wake = \(\) => \{\s*if \(!waiting\.has\(job\)\) return;\s*clearTimer\(waiting\.get\(job\)\);/);
  assert.match(queues, /enqueue\(job, \{ front: true \}\);/);
  assert.match(deliver, /if \(job\.confirmed\) \{\s*job\.confirmed = false;\s*continue;\s*\}/);
  assert.match(deliver, /if \(job\.arrivalSeen\) reconcileSendsRef\.current\?\.\(job\.threadId\);\s*return \{ retryInMs: decision\.delayMs \};/);
});

test("loads report our newly shown messages, and a full load keeps only live pending rows", () => {
  assert.match(loadThread, /Number\(row\.senderId\) === Number\(viewerIdRef\.current\) && !shown\.has\(String\(row\.id\)\)/);
  assert.match(loadThread, /if \(arrived\.length > 0\) reconcileSendsRef\.current\?\.\(threadId\);/);
  assert.match(loadThread, /\(row\.pending \|\| row\.failed\) && String\(row\.threadId\) === String\(threadId\) && sendLive\(row\)/);
  assert.match(loadThread, /sendQueuesRef\.current\.has\(\(job\) => String\(job\.optimisticId\) === String\(row\.id\)\)\s*\|\| failedSendsRef\.current\.has\(String\(row\.id\)\)/);
});

test("every send's actions carry peek and cancel (one journal entry per submission)", () => {
  // A new message gets its own submission handle; a leftover one, and a kept
  // "Not sent" message adopted again whose operation the journal still holds
  // (failedSendsPersist.test.mjs), the handle of its saved scope (including
  // C5's one-slot row). Every handle carries peek and cancel.
  assert.match(sendMain, /const actions = mainSubmissions\.forSubmission\(optimisticId\);/);
  assert.match(section, /const actions = mainSubmissions\.forScope\(scope\);/);
  assert.match(section, /const actions = recovering \? mainSubmissions\.forScope\(scope\) : null;/);
  assert.match(section, /owned: recoveryOwner\(user\.id\),\s*actions,\s*row: shown,/);
  assert.match(reliableHook, /peek: \(\) => actions\.peek\(account, scope\),\s*cancel: \(\) => actions\.cancel\(account, scope\),/);
});

test("the composer is cleared only after the submission is saved; an unsaved one keeps the draft", () => {
  const prepared = sendMain.indexOf("await actions.prepare(payload, composing);");
  const cleared = sendMain.indexOf("setSavedDraft((old) =>");
  assert.ok(prepared > 0 && cleared > prepared, "saved first, cleared after");
  assert.match(sendMain, /catch \(error\) \{\s*setMessages\(\(prev\) => prev\.filter\(\(shown\) => String\(shown\.id\) !== String\(optimisticId\)\)\);\s*toast\.error/);
});
