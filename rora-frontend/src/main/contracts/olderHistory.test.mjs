import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { anchorMoved, NEAR_TOP_MIN_PX, nearTopDistance, shouldLoadOlder } from "../messages/lib/olderHistory.js";

/**
 * Older messages load by themselves as the reader nears the top of a
 * conversation (owner, 2026-10-05: no "Load older" button). The decisions are
 * olderHistory.js; useMessageScroll asks and keeps the message being read in
 * place; MessagesSection answers with the next page. The whole journey runs in
 * Chromium and WebKit in tests/visual/messages-profile-return-history.spec.ts.
 */

const here = dirname(fileURLToPath(import.meta.url));
const source = (path) => readFileSync(join(here, "..", path), "utf8");

const ask = (overrides = {}) => shouldLoadOlder({
  canLoadOlder: true, asking: false, settling: false, scrollTop: 100, clientHeight: 700, ...overrides,
});

test("within about a screen of the top, the next older page is asked for", () => {
  assert.equal(nearTopDistance(700), 700, "a phone's view: a screen");
  assert.equal(nearTopDistance(300), NEAR_TOP_MIN_PX, "a short view still asks early enough");
  assert.equal(nearTopDistance(undefined), NEAR_TOP_MIN_PX);
  assert.equal(ask({ scrollTop: 0 }), true, "at the top");
  assert.equal(ask({ scrollTop: 700 }), true, "a screen below it");
  assert.equal(ask({ scrollTop: 701 }), false, "further down: nothing yet");
  assert.equal(ask({ scrollTop: 2000 }), false);
});

test("never twice at once, never while the view is held, never when there is nothing older", () => {
  assert.equal(ask({ asking: true }), false, "a page already on its way");
  assert.equal(ask({ settling: true }), false, "opening, a restore or the previous page still settling");
  assert.equal(ask({ canLoadOlder: false }), false, "the start of the conversation, or after a failed page");
  assert.equal(ask({ scrollTop: Number.NaN }), false);
});

test("the message being read is put back only when it actually moved", () => {
  const anchor = { messageId: "5161", offset: -12 };
  assert.equal(anchorMoved(-12, anchor), false, "where the browser anchored by itself (Chrome)");
  assert.equal(anchorMoved(-12.4, anchor), false, "sub-pixel rounding");
  assert.equal(anchorMoved(2388, anchor), true, "WebKit: pushed down by the page that landed above");
  assert.equal(anchorMoved(null, anchor), false, "not in the list");
  assert.equal(anchorMoved(10, null), false);
});

test("no Load older button in a conversation", () => {
  const section = source("messages/MessagesSection.jsx");
  assert.doesNotMatch(section, /Load older messages/);
  assert.doesNotMatch(section, /onClick=\{loadOlderMessages\}/);
  // A note in place of the button: loading, and Try again after a failure.
  assert.match(section, /className="main-chat-older" role="status" aria-live="polite"/);
  assert.match(section, /Loading older messages…/);
  assert.match(section, /Couldn’t load older messages\./);
  assert.match(section, /onReachTop: askOlderPage/);
});

test("an older page that fails keeps the conversation on screen", () => {
  const section = source("messages/MessagesSection.jsx");
  const failure = section.slice(section.indexOf("} catch (error) {", section.indexOf("const loadThread = useCallback")));
  const olderBranch = failure.indexOf("if (appendOlder) {");
  const threadError = failure.indexOf("setThreadError(");
  assert.ok(olderBranch >= 0 && olderBranch < threadError, "the older page's failure is handled before the conversation's error");
  assert.match(failure.slice(olderBranch, threadError), /setOlderError\(true\);\s*return \[\];/);
});

test("the hook asks with the message being read remembered, and puts it back when the page lands", () => {
  const hook = source("messages/hooks/useMessageScroll.js");
  const loadOlder = hook.slice(hook.indexOf("const loadOlder = useCallback"));
  assert.ok(loadOlder.indexOf("readReadingAnchor(scroller)") < loadOlder.indexOf("onReachTopRef.current()"), "the anchor is read before asking");
  assert.match(hook, /shouldLoadOlder\(\{/);
  assert.match(hook, /if \(anchorMoved\(offset, anchor\)\) restoreReadingAnchor\(scroller, anchor\);/);
  // Landing happens in a layout effect (before paint), driven by loadingOlder.
  assert.match(hook, /useLayoutEffect\(\(\) => \{\s*const ask = olderAskRef\.current;/);
});
