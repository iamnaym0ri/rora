import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CREATE_IN_REVIEW, EDIT_OUTCOME, createResponseOutcome } from "./editOutcome.js";

/**
 * A Main post held by the publication gate (8B Main acceptance, §7.2 item 2).
 *
 * The Main composer said "Content published to Main." for every create; a held
 * create answered 201 with no marker, so it could not know. Server S-next adds
 * the same additive `review: { status: "in_review" }` the Verse routes use;
 * with it the composer stays open, says the post is in review, and offers
 * Done. Without it (an older server) a create reads as published, as before.
 * Source-text assertions for the wiring, which lives inside the component.
 *
 * Run: node --test src/main/contracts/mainCreateReview.test.mjs
 */

const overlay = readFileSync(new URL("../composer/MainComposerOverlay.jsx", import.meta.url), "utf8");
const publish = overlay.slice(overlay.indexOf("const handlePublish = useCallback("), overlay.indexOf("const onAddFiles = useCallback("));

test("a held Main create is in review, a plain 201 row is published", () => {
  assert.equal(createResponseOutcome({ id: 9, review: { status: "in_review", reason: "uncertain_result" } }).outcome, EDIT_OUTCOME.HELD);
  assert.equal(createResponseOutcome({ id: 9, author: { userId: 30 } }).outcome, EDIT_OUTCOME.VISIBLE, "today's answer");
  assert.equal(CREATE_IN_REVIEW, "Your post is in review");
});

test("the composer checks for a hold before it says published", () => {
  const held = publish.indexOf("createResponseOutcome(response).outcome === EDIT_OUTCOME.HELD");
  const published = publish.indexOf('toast.success("Content published to Main.")');
  assert.ok(held > 0 && published > held, "the hold is checked first");
  assert.match(publish, /setHeldPost\(\{ response, openProfile: Boolean\(composer\.state\.openProfileAfterPublish\) \}\);\s*return;/);
});

test("held: in place, Done focused, closing never asks to discard the saved post", () => {
  assert.match(overlay, /data-role="composer-create-review"/);
  assert.match(overlay, /ref=\{heldDoneRef\}[^>]*onClick=\{finishHeld\}/);
  assert.match(overlay, /if \(heldPost\) heldDoneRef\.current\?\.focus\(\);/);
  const guard = overlay.slice(overlay.indexOf("const closeWithGuard = useCallback("), overlay.indexOf("const currentValidation"));
  assert.ok(guard.indexOf("if (heldPost)") < guard.indexOf("if (dirty)"), "a held post is not a draft to discard");
});
