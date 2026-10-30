import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * Saved submissions left by an earlier session (MessagesSection's recovery
 * effect, media-safety contract §3/§4).
 *
 * 8B C6 (re-pick after a restart, Chromium and WebKit): the re-picked send was
 * answered before the effect of the render that saw it "sending" ran. That
 * effect still held the render's snapshot; the job had left the queue and the
 * journal row was already cleared, so the send counted as a leftover and its
 * "Pick the same file again" row came back beside the delivered message, for
 * good (its check found no saved row). The effect now reads the journal as it
 * is and leaves a row that is gone or has moved on to the next render.
 * Source-text assertions; the end-to-end case is
 * tests/visual/messages-repick-attached.spec.ts.
 *
 * Run: node --test src/main/contracts/savedSubmissionsLive.test.mjs
 */

const section = readFileSync(new URL("../messages/MessagesSection.jsx", import.meta.url), "utf8");
const start = section.indexOf("const savedSubmissionsKey = savedSubmissions.map(");
assert.ok(start > 0, "the recovery effect is where this file says it is");
const effect = section.slice(start, section.indexOf("}, [savedSubmissionsKey, selectedThreadId]);", start));

test("each saved submission is read from the journal as it is now", () => {
  assert.match(effect, /for \(const \{ scope, row: seen \} of savedSubmissions\)/);
  assert.match(effect, /const row = mainSubmissions\.forScope\(scope\)\.get\(\);/);
});

test("one that is gone or has moved on since the render is left alone", () => {
  assert.match(effect, /if \(!row \|\| row\.state !== seen\.state \|\| row\.attempts !== seen\.attempts\) continue;/);
  const guard = effect.indexOf("if (!row || row.state !== seen.state");
  assert.ok(guard > 0 && guard < effect.indexOf("const owned ="), "before anything is decided about it");
});

test("the decisions after it still use the live row", () => {
  // Confirmed rows now enter receipt-first recovery, without requiring files.
  assert.match(effect, /const needsFiles = entry\.files\.length > 0 && row\.state !== 'confirmed';/);
  const delivery = section.slice(section.indexOf('const deliverQueuedMessage ='));
  assert.match(delivery, /job\.actions\.get\?\.\(\)\?\.state === 'confirmed'\s*\? await job\.actions\.check\(\)/);
  assert.match(effect, /if \(row\.removal \|\| row\.state === "remove_pending"\)/);
  assert.match(effect, /if \(row\.state === "failed"\)/);
});
