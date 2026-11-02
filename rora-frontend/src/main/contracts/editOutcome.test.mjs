import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  EDIT_OUTCOME,
  EDIT_REFUSED_NOTICE,
  createResponseOutcome,
  editErrorOutcome,
  editResponseOutcome,
  storedPostText,
} from "./editOutcome.js";
import { readerErrorMessage } from "../../blocks/features/reader/readerRuntimeModel.js";
import { showcaseSaveOutcome, showcaseFailureNotice } from '../../blocks/features/showcase/showcaseOperations.js';

/**
 * Saving through the publication gate (8B follow-up and server checkpoint S):
 * visible, held for review (200 with `review.status === "in_review"`, on edits
 * and, since S, on generic Verse creates and Showcase creates/edits), or
 * refused (422 `content_refused`, now also for prohibited recipe metadata).
 * The classifier is tested directly; the surfaces that use it are held to it
 * by source-text assertions, because the decisions live inside components (the
 * same approach as messagesLoading.test.mjs).
 *
 * Run: node --test src/main/contracts/editOutcome.test.mjs
 */

const refused = { response: { status: 422, data: { ok: false, error: "This cannot be posted because it appears to break Rora's rules.", code: "content_refused" } } };
const heldBody = { ok: true, postId: 7, post: { id: 7 }, review: { status: "in_review", reason: "uncertain_result" } };

// Retired: #286 removes this review/Done journey; postReviewResponse exercises accepted callbacks.


// Retired: #286 removes this review/Done journey; postReviewResponse exercises accepted callbacks.


test("a 200 without review is visible; only the contract's status is held", () => {
  for (const classify of [editResponseOutcome, createResponseOutcome]) {
    assert.deepEqual(classify({ ok: true, postId: 7 }), { outcome: EDIT_OUTCOME.VISIBLE, notice: null });
    assert.equal(classify({ ok: true, review: null }).outcome, EDIT_OUTCOME.VISIBLE);
    assert.equal(classify({ ok: true, review: { status: "approved" } }).outcome, EDIT_OUTCOME.VISIBLE);
    assert.equal(classify(undefined).outcome, EDIT_OUTCOME.VISIBLE);
  }
  // Showcase's runtime hands over `{ work, review }`: the same reading applies.
  assert.equal(createResponseOutcome({ work: { id: "9" }, review: heldBody.review }).outcome, EDIT_OUTCOME.VISIBLE);
  assert.equal(editResponseOutcome({ work: { id: "9" }, review: null }).outcome, EDIT_OUTCOME.VISIBLE);
});

test("a refusal by the rules keeps the draft and says what to do", () => {
  const out = editErrorOutcome(refused);
  assert.equal(out.outcome, EDIT_OUTCOME.REFUSED);
  assert.equal(out.keepDraft, true);
  assert.equal(out.notice, EDIT_REFUSED_NOTICE);
  assert.match(out.notice, /Change it and try again\.$/);
  assert.doesNotMatch(out.notice, /\bedit\b/i, "the same words fit a refused new post");
});

test("a 422 for another reason is an ordinary failure, not a refusal by the rules", () => {
  for (const error of [
    { response: { status: 422, data: { ok: false, error: "Invalid", code: "COLLECTION_ATLAS_METADATA_INVALID" } } },
    { response: { status: 422, data: { ok: false, error: "This cannot be posted because it appears to break Rora's rules." } } },
    { response: { status: 400, data: { ok: false, error: "x", code: "content_refused" } } },
    { response: { status: 409, data: { ok: false, code: "SHOWCASE_STALE_WRITE" } } },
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
const showcaseComposer = read("../../blocks/features/showcase/ShowcaseComposer.jsx");
const showcaseRuntime = read("../../blocks/features/showcase/useShowcaseRuntime.js");
const showcaseHost = read("../../blocks/features/showcase/ShowcaseHost.jsx");

// Retired: #286 removes this review/Done journey; postReviewResponse exercises accepted callbacks.


test("phone composer: a refused post or edit keeps the draft; no Retry or Save until it changes", () => {
  const submit = between(phone, "const submit = useCallback(async () => {", "const retryFailedSubmit");
  // Inspect the whole catch: file refusals and retired sessions return earlier.
  const failure = between(submit, "} catch (err) {", "}, [canPost");
  assert.match(failure, /const failure = editErrorOutcome\(err\);/, "creates and edits alike");
  assert.match(failure, /setRefusedFingerprint\(failure\.outcome === EDIT_OUTCOME\.REFUSED \? currentFingerprint : null\);/);
  assert.doesNotMatch(failure, /discardSavedDraft|emitIntent|goBackToFeed/, "nothing in the refusal path drops the draft or leaves");
  assert.match(phone, /if \(refusedFingerprint !== null && refusedFingerprint === currentFingerprint\) return false;/, "Save waits for a change");
  assert.match(phone, /refusedFingerprint !== null \? null : \(/, "no Retry for a refusal");
});

// Retired: #286 removes this review/Done journey; postReviewResponse exercises accepted callbacks.


for (const [name, source] of [["Atlas", atlasComposer], ["Discovery Loop", loopComposer]]) {
  test(`${name} composer: tells its block the outcome of a post or edit; a refusal keeps the fields and waits for a change`, () => {
    assert.match(source, /const accepted = isEdit \? editResponseOutcome\(res\?\.data\) : createResponseOutcome\(res\?\.data\);/);
    assert.match(source, /outcome: accepted\.outcome, mode: isEdit \? "edit" : "create"/);
    const failure = source.slice(source.indexOf("} catch (err) {"));
    assert.match(failure, /const failure = editErrorOutcome\(err\);/, "creates and edits alike");
    assert.match(failure, /if \(failure\.outcome === EDIT_OUTCOME\.REFUSED\) \{ setRefusedKey\(contentKey\); setError\(failure\.notice\); return; \}/);
    assert.doesNotMatch(failure.slice(0, failure.indexOf("};")), /recovery\.discard|onSaved|onCancel/);
    assert.match(source, /refusedKey !== null && refusedKey === contentKey/, "Save waits for a change");
  });
}

// #286: review-only notices removed; storedPostText and accepted-callback tests replace this assertion.


// #286: review-only notices removed; storedPostText and accepted-callback tests replace this assertion.


// Retired: #286 removes this review/Done journey; postReviewResponse exercises accepted callbacks.


test("Showcase: the runtime hands the composer the answer's review, not just the work", () => {
  for (const name of ["const createWork = useCallback(", "const editWork = useCallback("]) {
    const action = between(showcaseRuntime, name, "}, [base");
    assert.match(action, /return \{ work, review: res\.data\?\.review \|\| null \};/);
  }
});

test("Showcase: a held work or edit is announced as in review, never as saved", () => {
  const submit = between(showcaseComposer, "const submit = async () => {", "const cancel = () => {");
  assert.match(submit, /onSaved\?\.\(result\.work, showcaseSaveOutcome\(result, isEdit\)\)/);
  for (const editing of [false, true]) {
    assert.equal(showcaseSaveOutcome({ review: { status: 'in_review' } }, editing).outcome, 'visible');
    assert.doesNotMatch(showcaseSaveOutcome({ review: { status: 'in_review' } }, editing).notice, /in review/);
    assert.equal(showcaseSaveOutcome({ review: { status: 'unknown' } }, editing).outcome, 'visible');
    assert.equal(showcaseSaveOutcome({}, editing).outcome, 'visible');
  }
  assert.match(showcaseHost, /accepted\?\.notice/);
  assert.equal((showcaseHost.match(/"Work saved"/g) || []).length, 1, "no other path says it");
});

test("Showcase: a refusal keeps the draft and the staged image, says what to do, and waits for a change", () => {
  const submit = between(showcaseComposer, "const submit = async () => {", "const cancel = () => {");
  const failure = submit.slice(submit.lastIndexOf("} catch (err) {"));
  assert.match(failure, /if \(err\?\.response\?\.data\?\.code === 'content_refused'\) setRefusedKey\(contentKey\);/);
  assert.match(failure, /setError\(showcaseFailureNotice\(err\)\)/);
  assert.doesNotMatch(failure, /recovery\.discard|discardMedia|setStagedMedia|onSaved|onCancel/, "the draft and the staged image stay");
  assert.match(showcaseComposer, /if \(refusedKey !== null && refusedKey === contentKey\) return false;/, "Save waits for a change");
  assert.match(showcaseFailureNotice({ response: { data: { code: 'SHOWCASE_STALE_WRITE' } } }), /changed elsewhere.*draft is kept/);
  assert.match(showcaseFailureNotice({ response: { data: { code: 'content_refused' } } }), /wasn’t saved/);
});

test("the in-app rule holds: these surfaces raise no toasts of their own", () => {
  for (const source of [phone, curation, atlasComposer, loopComposer, reader, showcaseComposer, showcaseHost, showcaseRuntime]) {
    assert.doesNotMatch(source, /from ["']react-hot-toast["']/);
  }
});
