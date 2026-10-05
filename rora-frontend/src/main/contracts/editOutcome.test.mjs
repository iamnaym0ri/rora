import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  EDIT_IN_REVIEW,
  EDIT_IN_REVIEW_NOTICE,
  EDIT_OUTCOME,
  EDIT_REFUSED_NOTICE,
  editErrorOutcome,
  editResponseOutcome,
  storedPostText,
} from "./editOutcome.js";
import { readerErrorMessage } from "../../blocks/features/reader/readerRuntimeModel.js";

/**
 * Saving an edit through the publication gate (8B follow-up): visible, held
 * for review (200 with `review.status === "in_review"`), or refused (422
 * `content_refused`). The classifier is tested directly; the surfaces that use
 * it are held to it by source-text assertions, because the decisions live
 * inside components (the same approach as messagesLoading.test.mjs).
 *
 * Run: node --test src/main/contracts/editOutcome.test.mjs
 */

const refused = { response: { status: 422, data: { ok: false, error: "This cannot be posted because it appears to break Rora's rules.", code: "content_refused" } } };

test("a held edit is in review, never reported as saved or published", () => {
  const held = editResponseOutcome({ ok: true, postId: 7, post: { id: 7 }, review: { status: "in_review", reason: "uncertain_result" } });
  assert.equal(held.outcome, EDIT_OUTCOME.HELD);
  assert.ok(held.notice.startsWith(EDIT_IN_REVIEW));
  assert.equal(EDIT_IN_REVIEW, "Your edit is in review");
  assert.doesNotMatch(held.notice, /\bsaved\b|\bpublished\b|\bposted\b/i);
});

test("a 200 without review is visible; only the contract's status is held", () => {
  assert.deepEqual(editResponseOutcome({ ok: true, postId: 7 }), { outcome: EDIT_OUTCOME.VISIBLE, notice: null });
  assert.equal(editResponseOutcome({ ok: true, review: null }).outcome, EDIT_OUTCOME.VISIBLE);
  assert.equal(editResponseOutcome({ ok: true, review: { status: "approved" } }).outcome, EDIT_OUTCOME.VISIBLE);
  assert.equal(editResponseOutcome(undefined).outcome, EDIT_OUTCOME.VISIBLE);
});

test("a refusal by the rules keeps the draft and says what to do", () => {
  const out = editErrorOutcome(refused);
  assert.equal(out.outcome, EDIT_OUTCOME.REFUSED);
  assert.equal(out.keepDraft, true);
  assert.equal(out.notice, EDIT_REFUSED_NOTICE);
  assert.match(out.notice, /Change it and try again\.$/);
});

test("a 422 for another reason is an ordinary failure, not a refusal by the rules", () => {
  for (const error of [
    { response: { status: 422, data: { ok: false, error: "Invalid", code: "COLLECTION_ATLAS_METADATA_INVALID" } } },
    { response: { status: 422, data: { ok: false, error: "This cannot be posted because it appears to break Rora's rules." } } },
    { response: { status: 400, data: { ok: false, error: "x", code: "content_refused" } } },
    { response: { status: 500, data: {} } },
    { code: "ERR_NETWORK", message: "Network Error" },
    undefined,
  ]) {
    const out = editErrorOutcome(error);
    assert.equal(out.outcome, EDIT_OUTCOME.FAILED, JSON.stringify(error));
    assert.equal(out.notice, null);
    assert.equal(out.keepDraft, true, "nothing was written either way: the draft stays");
  }
});

test("a re-save sends back exactly the stored caption", () => {
  assert.equal(storedPostText({ text_content: "  Coastal notes  ", text: "other" }), "Coastal notes");
  assert.equal(storedPostText({ text_content: null, caption: "From caption" }), "From caption");
  assert.equal(storedPostText({ textContent: "camel" }), "camel");
  assert.equal(storedPostText({ text_content: "" , caption: "not this" }), "", "an empty stored caption stays empty");
  assert.equal(storedPostText({}), "");
  assert.equal(storedPostText(null), "");
});

test("Reader words a refusal in its own copy table, never as a raw server line", () => {
  assert.equal(readerErrorMessage(refused, "fallback"), EDIT_REFUSED_NOTICE);
  // Another 422 keeps Reader's previous wording path.
  assert.notEqual(readerErrorMessage({ response: { status: 422, data: { code: "READER_BODY_INVALID" } } }, "fallback"), EDIT_REFUSED_NOTICE);
});

// ── The surfaces ──────────────────────────────────────────────────────────

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const between = (source, from, to) => {
  const start = source.indexOf(from);
  assert.ok(start >= 0, `${from} is where this test says it is`);
  const end = source.indexOf(to, start + from.length);
  assert.ok(end > start, `${to} follows ${from}`);
  return source.slice(start, end);
};

const phone = read("../../verses/aestheticPhone/AestheticPhoneComposer.jsx");
const curation = read("../../blocks/features/overlays/postCuration.jsx");
const atlasComposer = read("../../blocks/features/collection-atlas/AtlasComposer.jsx");
const loopComposer = read("../../blocks/features/discovery-loop/DiscoveryLoopComposer.jsx");
const atlasBlock = read("../../blocks/features/collectionAtlasBlock.jsx");
const loopBlock = read("../../blocks/features/discoveryLoopBlock.jsx");
const reader = read("../../blocks/features/reader/useReaderRuntime.js");

test("phone composer: a held edit stays in place with its notice, and leaves only on Done or close", () => {
  const submit = between(phone, "const submit = useCallback(async () => {", "const retryFailedSubmit");
  const held = between(submit, "if (accepted?.outcome === EDIT_OUTCOME.HELD) {", "emitIntent(");
  assert.match(held, /setInReview\(/);
  assert.match(held, /return;\s*\}/);
  assert.ok(submit.indexOf("EDIT_OUTCOME.HELD") < submit.indexOf('type: "POST_CREATED"'), "held is decided before the feed is told");
  assert.match(phone, /if \(inReview\) \{\s*finishReview\(\);\s*return;\s*\}/, "closing after a held edit goes back the same way as Done");
  assert.match(phone, /data-role="composer-review-done"/);
});

test("phone composer: a refused edit keeps the draft and offers no Retry of the same content", () => {
  const submit = between(phone, "const submit = useCallback(async () => {", "const retryFailedSubmit");
  const failure = between(submit, "} catch (err) {", "return;");
  assert.match(failure, /editErrorOutcome\(err\)/);
  assert.doesNotMatch(failure, /discardSavedDraft|emitIntent|goBackToFeed/, "nothing in the refusal path drops the draft or leaves");
  assert.match(phone, /\{uploadRefused \? null : \(/, "no Retry for a refusal");
});

test("desktop composer: a held edit stays open with its notice; a refusal does not close", () => {
  const submit = between(curation, "const submit = useCallback(async () => {", "if (booting) {");
  const held = between(submit, "if (accepted?.outcome === EDIT_OUTCOME.HELD) {", "emitIntent(");
  assert.match(held, /setInReview\(/);
  assert.match(held, /return;\s*\}/);
  const failure = submit.slice(submit.indexOf("} catch (e) {"), submit.indexOf("} finally {"));
  assert.match(failure, /editErrorOutcome\(e\)/);
  assert.doesNotMatch(failure, /closeImmediately|emitIntent|removeItem/);
  assert.match(curation, /\{EDIT_IN_REVIEW\}/);
});

for (const [name, source] of [["Atlas", atlasComposer], ["Discovery Loop", loopComposer]]) {
  test(`${name} composer: tells its block the edit's outcome; a refusal keeps the fields`, () => {
    assert.match(source, /outcome: isEdit \? editResponseOutcome\(res\?\.data\)\.outcome : null/);
    const failure = source.slice(source.indexOf("} catch (err) {"));
    assert.match(failure, /if \(failure\?\.outcome === EDIT_OUTCOME\.REFUSED\) \{ setError\(failure\.notice\); return; \}/);
    assert.doesNotMatch(failure.slice(0, failure.indexOf("};")), /recovery\.discard|onSaved|onCancel/);
  });
}

test("Atlas and Discovery Loop: a held edit is never announced as saved or posted", () => {
  assert.match(atlasBlock, /const savedMsg = outcome === EDIT_OUTCOME\.HELD \? EDIT_IN_REVIEW_NOTICE : "Entry saved";/);
  assert.match(loopBlock, /const savedMsg = outcome === EDIT_OUTCOME\.HELD \? EDIT_IN_REVIEW\s*: outcome === EDIT_OUTCOME\.VISIBLE \? "Post updated" : "Posted to the loop";/);
  for (const source of [atlasBlock, loopBlock]) {
    assert.doesNotMatch(source, /showToast\("Entry saved"\)|showToast\("Posted to the loop"\)/, "no fixed success line bypasses the outcome");
  }
});

test("Atlas and Discovery Loop: a pin or feature re-save sends the stored caption, and says when it is held", () => {
  for (const [source, from] of [[atlasBlock, "const patchEntryMeta = useCallback("], [loopBlock, "const patchSignalMeta = useCallback("]]) {
    const patch = between(source, from, "}, [canManage");
    assert.match(patch, /caption: storedPostText\((entry|signal)\.rawPost\),/);
    assert.match(patch, /if \(editResponseOutcome\(res\?\.data\)\.outcome === EDIT_OUTCOME\.HELD\) showToast\(/);
  }
});

test("Reader: a held edit says it is in review, and only a visible one says Changes saved", () => {
  const save = between(reader, "const saveDraft = useCallback(async () => {", "const mutateWork = useCallback(");
  assert.match(save, /accepted = editResponseOutcome\(response\.data\);/);
  assert.match(save, /if \(accepted\?\.outcome === EDIT_OUTCOME\.HELD\) raiseNotice\(accepted\.notice, "review"\);\s*else raiseNotice\(compose\.mode === "edit" \? "Changes saved\." : "Work published\.", "success"\);/);
  assert.equal((reader.match(/Changes saved\./g) || []).length, 1, "no other path says it");
  const failure = save.slice(save.indexOf("} catch (err) {"), save.indexOf("} finally {"));
  assert.match(failure, /setDraftError\(/);
  assert.doesNotMatch(failure, /setCompose\(null\)|setDraft\(null\)|draftCache\.delete/, "a refusal keeps the draft");
});

test("the in-app rule holds: these edit surfaces raise no toasts of their own", () => {
  for (const source of [phone, curation, atlasComposer, loopComposer, reader]) {
    assert.doesNotMatch(source, /from ["']react-hot-toast["']/);
  }
});
