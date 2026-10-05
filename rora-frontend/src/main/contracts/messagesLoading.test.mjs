import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * The open conversation's loading state (MessagesSection's loadThread).
 *
 * Only the newest full load of a conversation lands; one superseded on its way
 * (a doorbell's reread started meanwhile) is dropped. It also used to end the
 * loading state, so the conversation said "No messages yet." until the newer
 * load landed: 0.7 s of a false empty state after a cold tap on a notification
 * (8B round 3, recorded frame by frame). A cold open also painted it before
 * its opening load began. These are source-text assertions because the
 * decisions live inside the component; they stop a later edit quietly undoing
 * them.
 *
 * Run: node --test src/main/contracts/messagesLoading.test.mjs
 */

const section = readFileSync(new URL("../messages/MessagesSection.jsx", import.meta.url), "utf8");
const start = section.indexOf("const loadThread = useCallback(async (");
const loadThread = section.slice(start, section.indexOf("}, []);", start));

test("loadThread is where this file says it is", () => {
  assert.ok(start > 0 && loadThread.length > 0);
});

test("a superseded full load's answer is dropped", () => {
  assert.match(loadThread, /\(full && seq !== threadLoadRef\.current\.seq\)\) return \[\];/);
});

test("only the newest full load ends the conversation's loading state", () => {
  assert.match(loadThread, /\} else if \(full && seq === threadLoadRef\.current\.seq\) \{(?:\s*\/\/[^\n]*)*\s*setLoadingThread\(false\);/);
  assert.equal((loadThread.match(/setLoadingThread\(false\)/g) || []).length, 1, "no other path ends it");
});

test("a conversation opened with nothing remembered is loading from its first paint", () => {
  // Its opening load starts in an effect, after the first paint; the cold open
  // painted "No messages yet." for 0.3 s before it (three runs of three).
  assert.match(section, /if \(!remembered\?\.length\) \{(?:\s*\/\/[^\n]*)*\s*setLoadingThread\(true\);\s*return;\s*\}/);
});

test("a superseded full load shows no error over the newer one", () => {
  assert.match(loadThread, /if \(!since && !silent && \(!full \|\| seq === threadLoadRef\.current\.seq\)\) \{\s*setThreadError\(/);
});
