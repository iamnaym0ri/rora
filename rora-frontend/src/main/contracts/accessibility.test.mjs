import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inputMarker, noteInput } from "../../components/threadActions/inputModality.js";
import { firstMenuItem, focusIsOnMenuItem, isTextEntry } from "../../components/threadActions/menuFocus.js";
import { focusReturnPath, restoreFocusAlong } from "../mobile/useModalFocus.js";
import { INNER_CONTROL_SELECTOR, innerControlTarget } from "../../components/threadActions/innerControl.js";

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
const messageActions = read("../../components/threadActions/ThreadMessageActions.jsx");

/**
 * Just enough of a DOM for focus: elements with a parent, a connected flag,
 * an optional inert region, and `focus()` that only lands where the element
 * could really take it.
 */
function fakeDocument() {
  const doc = { activeElement: null };
  const element = (tagName, { parent = null, connected = true, canFocus = true, control = false, inert = false } = {}) => {
    const node = {
      tagName,
      nodeType: 1,
      isConnected: connected,
      parentElement: parent,
      children: [],
      closest: (selector) => (selector === "[inert]" && (inert || node.parentElement?.closest("[inert]")) ? node : null),
      matches: () => control,
      contains: (other) => { for (let at = other; at; at = at.parentElement) if (at === node) return true; return false; },
      focus() { if (canFocus && node.isConnected) doc.activeElement = node; },
    };
    if (parent) parent.children.push(node);
    return node;
  };
  return { doc, element };
}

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

test("an overlay gives focus back to what had it, while that is still there", () => {
  const { doc, element } = fakeDocument();
  const page = element("MAIN");
  const button = element("BUTTON", { parent: page, control: true });
  assert.equal(restoreFocusAlong(focusReturnPath(button), doc), button);
  assert.equal(doc.activeElement, button);
});

test("when it has gone, focus falls back to the menu's trigger or the nearest surviving control", () => {
  // A menu item: inside a <details> that closed as it opened the sheet.
  const { doc, element } = fakeDocument();
  const row = element("ARTICLE");
  const details = element("DETAILS", { parent: row });
  const summary = element("SUMMARY", { parent: details, control: true });
  const menu = element("DIV", { parent: details });
  const item = element("BUTTON", { parent: menu, control: true, canFocus: false });
  assert.equal(restoreFocusAlong(focusReturnPath(item), doc), summary);

  // A control whose whole row was replaced: the path is captured at open
  // time, so the surviving ancestors are still reachable.
  const second = fakeDocument();
  const card = second.element("DIV", { control: true });
  const list = second.element("UL", { parent: card });
  const removedRow = second.element("LI", { parent: list, connected: false });
  const removedButton = second.element("BUTTON", { parent: removedRow, connected: false, control: true });
  assert.equal(restoreFocusAlong(focusReturnPath(removedButton), second.doc), card);
});

test("focus never goes back into a region another overlay has made inert, and nothing is invented", () => {
  const { doc, element } = fakeDocument();
  const behind = element("DIV", { inert: true });
  const button = element("BUTTON", { parent: behind, control: true });
  assert.equal(restoreFocusAlong(focusReturnPath(button), doc), null);
  assert.equal(doc.activeElement, null);

  const plain = fakeDocument();
  const section = plain.element("SECTION");
  const gone = plain.element("SPAN", { parent: section, connected: false, canFocus: false });
  assert.equal(restoreFocusAlong(focusReturnPath(gone), plain.doc), null);
  assert.equal(restoreFocusAlong(focusReturnPath(null), plain.doc), null);
});

test("the message menu keeps focus on its own items and leaves a text field alone", () => {
  assert.equal(isTextEntry({ tagName: "TEXTAREA" }), true);
  assert.equal(isTextEntry({ tagName: "INPUT", type: "text" }), true);
  assert.equal(isTextEntry({ tagName: "INPUT", type: "search" }), true);
  assert.equal(isTextEntry({ tagName: "INPUT", type: "checkbox" }), false);
  assert.equal(isTextEntry({ tagName: "DIV", isContentEditable: true }), true);
  assert.equal(isTextEntry({ tagName: "BUTTON" }), false);
  assert.equal(isTextEntry(null), false);

  const { element } = fakeDocument();
  const details = element("DETAILS");
  const trigger = element("SUMMARY", { parent: details });
  const item = element("BUTTON", { parent: details });
  const outside = element("TEXTAREA");
  assert.equal(focusIsOnMenuItem(details, trigger, item), true);
  assert.equal(focusIsOnMenuItem(details, trigger, trigger), false);
  assert.equal(focusIsOnMenuItem(details, trigger, outside), false);
  assert.equal(firstMenuItem({ querySelector: (selector) => (selector.includes(":not(:disabled)") ? item : null) }), item);
  assert.equal(firstMenuItem(null), null);
});

test("the message menu is on the back stack and hands focus back before an item runs", () => {
  assert.match(messageActions, /useDismissLayer\(isOpen && hasAnything, \(\) => setOpen\(false\)\)/);
  assert.match(messageActions, /const runAndClose = \(handler\) => \{\s*returnFocusToTrigger\(\);\s*handler\?\.\(\);/);
  assert.match(messageActions, /if \(open\) focusFirstItem\(\);/);
});

test("a delete confirmation takes focus and says what it confirms; its visible text is unchanged", () => {
  // Message menu: the confirmation replaces the item that asked for it.
  assert.match(messageActions, /useLayoutEffect\(\(\) => \{\s*if \(!confirmingDelete \|\| !detailsRef\.current\?\.open\) return;[\s\S]*?confirmRef\.current\?\.focus/);
  assert.match(messageActions, /aria-label=\{busy \? undefined : `Confirm: \$\{deleteLabel\}`\}/);
  assert.match(messageActions, /\{busy \? "Working…" : "Confirm delete"\}/);

  // Feed comments and replies: the same swap, the same fix.
  const feed = read("../feed/JoinedVerseMediaTile.jsx");
  for (const kind of ["comment", "reply"]) {
    assert.match(feed, new RegExp(`<button ref=\{focusConfirmation\} type="button" className="is-danger" aria-label="Confirm: Delete ${kind}"[^\n]*?>Confirm delete</button>`));
  }
  assert.equal((feed.match(/focusDeleteAfterCancel\(event\.currentTarget\); setConfirmDeleteCommentId\(null\);/g) || []).length, 2);
});

test("a tap on a control inside a clickable row belongs to that control, never to the row", () => {
  const row = { contains: (node) => node === button || node === text || node === row };
  const button = { closest: () => button };
  const text = { closest: () => row }; // a row that is a control of its own
  const elsewhere = { closest: () => ({}) };
  assert.equal(innerControlTarget(button, row), button);
  assert.equal(innerControlTarget(text, row), null, "the row itself never counts");
  assert.equal(innerControlTarget(elsewhere, row), null, "a control outside the row is not this row's");
  assert.equal(innerControlTarget(null, row), null);
  for (const part of ["summary", "[role='menuitem']", "[role='button']", "textarea", "[contenteditable]"]) {
    assert.ok(INNER_CONTROL_SELECTOR.includes(part), part);
  }
  assert.ok(messageRow.includes("if (!innerControlTarget(event.target, event.currentTarget)) onRowClick?.(event);"));
  assert.match(read("../../blocks/features/feedBlock.jsx"), /if \(innerControlTarget\(event\.target, event\.currentTarget\)\) return;\s*onClick\(\);/);
});

test("a Verse chat row is not a button; its avatar opens the profile", () => {
  const chat = read("../../blocks/features/chatBlock.jsx");
  assert.match(chat, /rowAttrs=\{\{ title: "Open profile", "data-msg-id": m\.id \}\}/);
  assert.doesNotMatch(chat, /rowAttrs=\{\{[^}]*role:/);
  assert.match(chat, /const avatarOpensProfile = m\.senderSubAccId \? \{\s*role: "button",\s*tabIndex: 0,\s*"aria-label": `Open /);
  assert.ok(chat.includes('<div className="v-chat-avatarWrap" {...avatarOpensProfile}>'));
});

test("the Feed's phone comments sheet is a dialog only while it is open", () => {
  // The sheet stays mounted when closed. Marked aria-modal then, it was the
  // dialog Android's Back addressed (escapeTopModal), so Back did nothing.
  const feed = read("../feed/JoinedVerseMediaTile.jsx");
  assert.ok(feed.includes('{...(mobileMode && commentsOpen ? { role: "dialog", "aria-modal": "true", "aria-label": "Comments", tabIndex: -1 } : {})}'));
  assert.doesNotMatch(feed, /\{\.\.\.\(mobileMode \? \{ role: "dialog"/);
});
