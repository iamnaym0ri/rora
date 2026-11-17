import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  canDeleteMainPost, deleteMainPost, isMainPostRecord, MAIN_POST_DELETE_OUTCOME, mainPostDeleteCopy, mainPostDeleteOutcome,
} from "./mainPostDelete.js";

/**
 * Deleting one's own Main post (8B Main acceptance §7.2 item 1).
 *
 * Only the author is offered it, only for a Main post (never a Verse post or
 * recipe work), only after a confirmation, and the post leaves the screen
 * only once the server says it is gone: DELETE /rora/main/content/:id answers
 * 200, or 404 when there is no such own Main post any more (a retry after a
 * lost answer). Behaviour is tested on the pure module; the wiring inside the
 * components by source-text assertions (as messagesLoading.test.mjs does).
 *
 * Run: node --test src/main/contracts/mainPostDelete.test.mjs
 */

const http = (answer) => {
  const calls = [];
  return {
    calls,
    delete: async (url) => {
      calls.push(url);
      if (answer instanceof Error) throw answer;
      if (answer?.status && answer.status >= 400) throw Object.assign(new Error(`status ${answer.status}`), { response: { status: answer.status, data: {} } });
      return { data: { deleted: true } };
    },
  };
};

test("only the author of a Main post is offered Delete", () => {
  const main = { id: 42, author: { userId: 30 } };
  assert.equal(canDeleteMainPost({ viewerUserId: 30, authorUserId: 30, isMainPost: isMainPostRecord(main) }), true);
  assert.equal(canDeleteMainPost({ viewerUserId: "30", authorUserId: 30, isMainPost: true }), true, "ids compare as numbers");
  assert.equal(canDeleteMainPost({ viewerUserId: 28, authorUserId: 30, isMainPost: true }), false, "another member's post");
  assert.equal(canDeleteMainPost({ viewerUserId: null, authorUserId: 30, isMainPost: true }), false, "signed out");
  assert.equal(canDeleteMainPost({ viewerUserId: 30, authorUserId: null, isMainPost: true }), false, "author unknown");
  assert.equal(canDeleteMainPost({ viewerUserId: 30, authorUserId: 30, isMainPost: false }), false, "a Verse post");
});

test("a Verse post or recipe work is never a Main post", () => {
  assert.equal(isMainPostRecord({ id: 1, verseType: null }), true);
  assert.equal(isMainPostRecord({ id: 1, verseType: "aesthetics" }), false);
  assert.equal(isMainPostRecord({ id: 1, verse_id: 306 }), false);
  assert.equal(isMainPostRecord({ content: { verseType: "showcase_wall" } }), false);
  assert.equal(isMainPostRecord(null), false);
});

test("a 200 removes it, by the Main route", async () => {
  const fake = http({ status: 200 });
  assert.deepEqual(await deleteMainPost(fake, 42), { outcome: MAIN_POST_DELETE_OUTCOME.REMOVED, removed: true });
  assert.deepEqual(fake.calls, ["/rora/main/content/42"]);
});

test("a 404 after a lost answer is gone, not a failure", async () => {
  // Negative control: reading every 4xx as "not deleted" would keep a deleted
  // post on screen and offer a retry that can never succeed.
  const result = await deleteMainPost(http({ status: 404 }), 42);
  assert.equal(result.removed, true);
  assert.equal(result.outcome, MAIN_POST_DELETE_OUTCOME.GONE);
});

test("anything else keeps the post, with words to act on", async () => {
  for (const [answer, outcome] of [
    [{ status: 401 }, MAIN_POST_DELETE_OUTCOME.AUTH],
    [{ status: 429 }, MAIN_POST_DELETE_OUTCOME.RATE],
    [{ status: 500 }, MAIN_POST_DELETE_OUTCOME.FAILED],
    [new Error("Network Error"), MAIN_POST_DELETE_OUTCOME.FAILED],
  ]) {
    await assert.rejects(deleteMainPost(http(answer), 42), (failure) => {
      assert.equal(failure.outcome, outcome);
      assert.equal(failure.removed, false);
      assert.equal(failure.message, mainPostDeleteCopy[outcome]);
      return true;
    });
  }
  assert.equal(mainPostDeleteOutcome({ response: { status: 503 } }).removed, false);
});

test("no id, no request", async () => {
  const fake = http({ status: 200 });
  await assert.rejects(deleteMainPost(fake, "not-an-id"));
  await assert.rejects(deleteMainPost(fake, 0));
  assert.deepEqual(fake.calls, []);
});

// ── Wiring ──────────────────────────────────────────────────────────────────
const confirmSource = readFileSync(new URL("../components/MainPostDeleteConfirm.jsx", import.meta.url), "utf8");
const composer = readFileSync(new URL("../composer/MainComposerOverlay.jsx", import.meta.url), "utf8");
const modalFocus = readFileSync(new URL("../mobile/useModalFocus.js", import.meta.url), "utf8");
const slice = (source, from, to) => {
  const start = source.indexOf(from);
  assert.ok(start >= 0, `${from} is where this test says it is`);
  return source.slice(start, source.indexOf(to, start + from.length));
};

test("the confirmation removes only after the server, and cannot be dismissed halfway", () => {
  const confirm = slice(confirmSource, "const confirm = useCallback(", "}, [http, onDeleted, postId]);");
  assert.ok(confirm.indexOf("await deleteMainPost(http, postId)") < confirm.indexOf("onDeleted?.(postId, result)"));
  assert.doesNotMatch(confirm.slice(confirm.indexOf("catch")), /onDeleted/, "a failure never removes");
  assert.match(confirmSource, /if \(busyRef\.current\) return;\s*onCancel\?\.\(\);/);
  assert.match(confirmSource, /dismissible=\{!busy\}/);
  // Desktop dismissal is explicit; the backdrop no longer cancels the dialog.
  const backdrop = confirmSource.match(/<div className="rora-mod-overlay main-post-delete-overlay"[^>]*>/)?.[0];
  assert.ok(backdrop);
  assert.doesNotMatch(backdrop, /onMouseDown|onClick/);
  assert.match(confirmSource, /role: "alertdialog"/);
  // Release 2.2.19h (owner): the failure is a 5-second error toast (ErrorToast), not a line in the dialog; the dialog
  // stays open with its retry.
  assert.doesNotMatch(confirmSource, /role="alert"/, "no static error banner in the dialog");
  assert.match(confirmSource, /<ErrorToast message=\{error\} id="main-post-delete-error" \/>/);
  assert.match(confirmSource, /error \? mainPostDeleteCopy\.retry/, "the dialog still offers the retry");
});

// Retired by owner #286: the composer completion sheet is removed; profile deletion remains covered.


// Retired by owner #286: the composer completion sheet is removed; profile deletion remains covered.


// Retired by owner #286: the composer completion sheet is removed; profile deletion remains covered.


test("a modal under another one leaves Tab and Escape to the top one", () => {
  // Without it the composer's handler found nothing focusable (inert), prevented
  // the Tab, and the confirmation's own Tab did nothing.
  const onKeyDown = slice(modalFocus, "const onKeyDown = (event) => {", 'if (event.key !== "Tab") return;');
  const guard = onKeyDown.indexOf('if (container.closest("[inert]")) return;');
  assert.ok(guard > onKeyDown.indexOf("if (event.defaultPrevented) return;"));
  assert.ok(guard >= 0 && guard < onKeyDown.indexOf('if (event.key === "Escape")'));
});
