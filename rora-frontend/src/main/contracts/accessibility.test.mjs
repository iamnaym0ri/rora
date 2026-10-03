import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inputMarker, noteInput } from "../../components/threadActions/inputModality.js";

/**
 * Screen-reader and keyboard reachability on the shared surfaces.
 *
 * Each of these was a control a sighted touch user could use and a TalkBack,
 * VoiceOver or keyboard user could not, with nothing on screen to show it.
 * They are source-text assertions where they are source-text facts, and pure
 * checks of the helpers where there is logic. Neither replaces the device
 * check with a screen reader; they stop a later edit quietly undoing it.
 *
 * Run: node --test src/main/contracts/accessibility.test.mjs
 */

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const threadCss = read("../../components/threadActions/threadActions.css");
const mainCss = read("../main.css");
const messageRow = read("../../components/threadActions/MessageRow.jsx");

/** The declarations (comments removed) of the first rule whose selector list contains `selector`. */
function ruleBody(css, selector) {
  const at = css.indexOf(selector);
  assert.ok(at >= 0, `missing rule: ${selector}`);
  const open = css.indexOf("{", at);
  return css.slice(open + 1, css.indexOf("}", open)).replace(/\/\*[\s\S]*?\*\//g, "");
}

test("the message actions trigger is hidden from sight, never from the accessibility tree", () => {
  // `visibility: hidden` removed it from TalkBack, VoiceOver and the tab order
  // on every row that was not already selected.
  const base = ruleBody(threadCss, ".rora-msg-actions > summary.rora-msg-actions-trigger {");
  assert.doesNotMatch(base, /visibility\s*:\s*hidden/);
  assert.match(base, /opacity:\s*0;/);
  assert.match(base, /pointer-events:\s*none;/);
  const phone = ruleBody(mainCss, '.main-shell-root.is-phone .main-messaging-core[data-phone-view="thread"] .main-chat-row .rora-msg-actions > summary.rora-msg-actions-trigger');
  assert.doesNotMatch(phone, /visibility\s*:\s*hidden/, "the phone thread override must not hide it from assistive technology either");
});

test("focus from a key or assistive technology reveals the trigger; focus after a tap does not", () => {
  for (const css of [threadCss, mainCss]) {
    assert.match(css, /\.rora-msg-actions:where\(:not\(\[data-input="pointer"\]\)\) > summary\.rora-msg-actions-trigger:focus[,\s]/);
    assert.match(css, /\.rora-msg-actions:where\(:not\(\[data-input="pointer"\]\)\):focus-within > summary\.rora-msg-actions-trigger/);
  }
  noteInput("pointer");
  assert.equal(inputMarker(), "pointer");
  noteInput("keys");
  assert.equal(inputMarker(), "keys");
});

test("a message row carries no aria-selected and reads its message before its actions", () => {
  // aria-selected is valid only on option, row, gridcell and tab.
  assert.doesNotMatch(messageRow, /aria-selected=/);
  const children = messageRow.indexOf("{children}");
  const actions = messageRow.indexOf("<ThreadMessageActions");
  assert.ok(children > 0 && actions > children, "the actions render after the message content");
});
