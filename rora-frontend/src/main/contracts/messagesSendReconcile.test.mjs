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
const deliver = between("const deliverQueuedMessage = useCallback(", "const drainSendQueue = useCallback(");
const loadThread = between("const loadThread = useCallback(async (", "}, []);");

test("a load showing one of ours asks by operation ID, never by text", () => {
  assert.match(reconcile, /job\.actions\.peek\(\)/);
  assert.match(reconcile, /settleSentMessage\(job\.optimisticId, payload\)/);
  assert.doesNotMatch(reconcile, /\.body\b|\.text\b|createdAt/, "no matching by words or time");
});

test("only a send that has started, or one stopped unconfirmed, is asked about", () => {
  assert.match(reconcile, /head\?\.started \? \[head\] : \[\]/);
  assert.match(reconcile, /filter\(\(job\) => job\.recovering\)/);
});

test("found committed: a waiting retry wakes, a hung request is let go, a stopped send finishes its journal", () => {
  assert.match(reconcile, /\} else if \(job\.wake\) \{\s*job\.wake\(\);/);
  assert.match(reconcile, /job\.confirmed = true;\s*job\.actions\.cancel\?\.\(\);/);
  assert.match(reconcile, /failedSendsRef\.current\.delete\(String\(job\.optimisticId\)\);\s*sendQueueRef\.current\.push\(/);
});

test("the retry wait can be cut short, and a confirmed send retries once at once (the retry checks first)", () => {
  assert.match(deliver, /job\.wake = \(\) => \{ window\.clearTimeout\(timer\); job\.wake = null; resolve\(\); \};/);
  assert.match(deliver, /if \(job\.confirmed\) \{\s*job\.confirmed = false;\s*continue;\s*\}/);
  assert.match(deliver, /if \(job\.arrivalSeen\) reconcileSendsRef\.current\?\.\(job\.threadId\);\s*await pause\(decision\.delayMs\);/);
});

test("loads report our newly shown messages, and a full load keeps only live pending rows", () => {
  assert.match(loadThread, /Number\(row\.senderId\) === Number\(viewerIdRef\.current\) && !shown\.has\(String\(row\.id\)\)/);
  assert.match(loadThread, /if \(arrived\.length > 0\) reconcileSendsRef\.current\?\.\(threadId\);/);
  assert.match(loadThread, /\(row\.pending \|\| row\.failed\) && String\(row\.threadId\) === String\(threadId\) && sendLive\(row\)/);
  assert.match(loadThread, /sendQueueRef\.current\.some\(\(job\) => String\(job\.optimisticId\) === String\(row\.id\)\)\s*\|\| failedSendsRef\.current\.has\(String\(row\.id\)\)/);
});

test("every send's actions carry peek and cancel", () => {
  const withPeek = section.match(/peek: reliableMessage\.peek/g) || [];
  const withCancel = section.match(/cancel: reliableMessage\.cancel/g) || [];
  // enqueueMainMessage, a kept "Not sent" message adopted again
  // (failedSendsPersist.test.mjs), and the leftover submission.
  assert.equal(withPeek.length, 3, "enqueueMainMessage, the adopted kept message and the leftover submission");
  assert.equal(withCancel.length, 3);
});
