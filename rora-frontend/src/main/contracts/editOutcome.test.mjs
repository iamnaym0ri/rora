import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  CREATE_IN_REVIEW,
  CREATE_IN_REVIEW_NOTICE,
  EDIT_IN_REVIEW,
  EDIT_IN_REVIEW_NOTICE,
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

test("a held edit is in review, never reported as saved or published", () => {
  const held = editResponseOutcome(heldBody);
  assert.equal(held.outcome, EDIT_OUTCOME.HELD);
  assert.ok(held.notice.startsWith(EDIT_IN_REVIEW));
  assert.equal(EDIT_IN_REVIEW, "Your edit is in review");
  assert.doesNotMatch(held.notice, /\bsaved\b|\bpublished\b|\bposted\b/i);
});

test("a held new post is in review in its own words, not called an edit", () => {
  const held = createResponseOutcome(heldBody);
  assert.equal(held.outcome, EDIT_OUTCOME.HELD);
  assert.equal(CREATE_IN_REVIEW, "Your post is in review");
  assert.equal(held.notice, CREATE_IN_REVIEW_NOTICE);
  assert.ok(held.notice.startsWith(CREATE_IN_REVIEW));
  assert.doesNotMatch(held.notice, /\bedit\b|\bsaved\b|\bpublished\b|\bposted\b/i);
  // And an edit is never worded as a new post.
  assert.doesNotMatch(editResponseOutcome(heldBody).notice, /your post is/i);
  // Both say who can see it meanwhile, in the same words.
  assert.equal(CREATE_IN_REVIEW_NOTICE.slice(CREATE_IN_REVIEW.length), EDIT_IN_REVIEW_NOTICE.slice(EDIT_IN_REVIEW.length));
});

test("a 200 without review is visible; only the contract's status is held", () => {
  for (const classify of [editResponseOutcome, createResponseOutcome]) {
    assert.deepEqual(classify({ ok: true, postId: 7 }), { outcome: EDIT_OUTCOME.VISIBLE, notice: null });
    assert.equal(classify({ ok: true, review: null }).outcome, EDIT_OUTCOME.VISIBLE);
    assert.equal(classify({ ok: true, review: { status: "approved" } }).outcome, EDIT_OUTCOME.VISIBLE);
    assert.equal(classify(undefined).outcome, EDIT_OUTCOME.VISIBLE);
  }
  // Showcase's runtime hands over `{ work, review }`: the same reading applies.
  assert.equal(createResponseOutcome({ work: { id: "9" }, review: heldBody.review }).outcome, EDIT_OUTCOME.HELD);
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

test("phone composer: a held post or edit stays in place with its notice, and leaves only on Done or close", () => {
  const submit = between(phone, "const submit = useCallback(async () => {", "const retryFailedSubmit");
  assert.match(submit, /const accepted = isEdit \? editResponseOutcome\(res\?\.data\) : createResponseOutcome\(res\?\.data\);/);
  const held = between(submit, "if (accepted.outcome === EDIT_OUTCOME.HELD) {", "emitIntent(");
  assert.match(held, /setInReview\(\{ notice: accepted\.notice, postId: respPostId, mode: isEdit \? "edit" : "create" \}\);/);
  assert.match(held, /return;\s*\}/);
  assert.ok(submit.indexOf("EDIT_OUTCOME.HELD") < submit.indexOf('type: "POST_CREATED"'), "held is decided before the feed is told");
  assert.match(phone, /if \(inReview\) \{\s*finishReview\(\);\s*return;\s*\}/, "closing after a held save goes back the same way as Done");
  assert.match(phone, /mode: inReview\?\.mode \|\| "edit"/, "Done reports what was saved, a post or an edit");
  assert.match(phone, /data-role="composer-review-done"/);
});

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

test("desktop composer: a held post or edit stays open with its notice; a refusal does not close", () => {
  const submit = between(curation, "const submit = useCallback(async () => {", "if (booting) {");
  assert.match(submit, /const accepted = isEdit \? editResponseOutcome\(res\?\.data\) : createResponseOutcome\(res\?\.data\);/);
  const held = between(submit, "if (accepted.outcome === EDIT_OUTCOME.HELD) {", "emitIntent(");
  assert.match(held, /setInReview\(\{ postId, create: !isEdit \}\);/);
  assert.match(held, /return;\s*\}/);
  const failure = submit.slice(submit.indexOf("} catch (e) {"), submit.indexOf("} finally {"));
  assert.match(failure, /const failure = editErrorOutcome\(e\);/, "creates and edits alike");
  assert.match(failure, /setRefusedFingerprint\(failure\.outcome === EDIT_OUTCOME\.REFUSED \? draftFingerprint : null\);/);
  assert.doesNotMatch(failure, /closeImmediately|emitIntent|removeItem/);
  assert.match(curation, /if \(refusedFingerprint !== null && refusedFingerprint === draftFingerprint\) return false;/, "Save waits for a change");
  assert.match(curation, /\{inReview\.create \? CREATE_IN_REVIEW : EDIT_IN_REVIEW\}/);
  assert.match(curation, /<div className="pc-body" ref=\{bodyScrollRef\} style=\{inReview \? \{ display: "none" \} : undefined\}>/, "nothing left to edit after a held save");
  assert.match(between(curation, "const finishReview = useCallback(", "}, [closeImmediately"), /localStorage\.removeItem\(draftKey\)/, "no saved post left behind as a draft");
});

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

test("Atlas and Discovery Loop: a held post or edit is never announced as saved or posted", () => {
  assert.match(atlasBlock, /const savedMsg = outcome === EDIT_OUTCOME\.HELD\s*\? \(mode === "edit" \? EDIT_IN_REVIEW_NOTICE : CREATE_IN_REVIEW_NOTICE\)\s*: "Entry saved";/);
  assert.match(loopBlock, /const savedMsg = outcome === EDIT_OUTCOME\.HELD\s*\? \(mode === "edit" \? EDIT_IN_REVIEW : CREATE_IN_REVIEW\)\s*: mode === "edit" \? "Post updated" : "Posted to the loop";/);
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

test("Reader: a held work or edit says it is in review; only visible ones say Changes saved or Work published", () => {
  const save = between(reader, "const saveDraft = useCallback(async () => {", "const mutateWork = useCallback(");
  assert.match(save, /accepted = editResponseOutcome\(response\.data\);/);
  assert.match(save, /accepted = response\.data\?\.review\?\.status === "unknown"[\s\S]*?: createResponseOutcome\(response\.data\);/);
  assert.match(save, /if \(accepted\?\.outcome === EDIT_OUTCOME\.HELD \|\| accepted\?\.outcome === "review_unknown"\) raiseNotice\(accepted\.notice, "review"\);/);
  assert.match(save, /else raiseNotice\(compose\.mode === "edit" \? "Changes saved\." : accepted\?\.outcome === "recovered" \? "Publication confirmed\." : "Work published\.", "success"\);/);
  assert.equal((reader.match(/Changes saved\./g) || []).length, 1, "no other path says it");
  assert.equal((reader.match(/Work published\./g) || []).length, 2, "normal publication and explicit unknown-review notice only");
  const failure = save.slice(save.indexOf("} catch (err) {"), save.indexOf("} finally {"));
  assert.match(failure, /setDraftError\(/);
  assert.doesNotMatch(failure, /setCompose\(null\)|setDraft\(null\)|draftCache\.delete/, "a refusal keeps the draft");
});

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
    assert.equal(showcaseSaveOutcome({ review: { status: 'in_review' } }, editing).outcome, 'held');
    assert.match(showcaseSaveOutcome({ review: { status: 'in_review' } }, editing).notice, /in review/);
    assert.equal(showcaseSaveOutcome({ review: { status: 'unknown' } }, editing).outcome, 'review_unknown');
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
