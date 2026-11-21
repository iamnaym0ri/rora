import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * C6 fixes from the W-A window on the A16 (6 Oct) and the owner's requests made during it:
 * - F-WA7a: the Messages badge follows this device's own reads at once (no doorbell rings for them).
 * - Owner: "(edited)" ends the message's words instead of a line above them; the edit is black, Save a subtle
 *   green, Cancel a subtle red.
 * - Owner: the down button in a conversation takes the reader all the way to the latest message in one smooth
 *   scroll, and sits in the middle.
 * - Inbox: a section's scroll place survives coming back from a shorter section.
 * - DM videos play in the conversation through ProtectedVideo (owner, W-M: "an actual video on the chat instead of
 *   a file"), not as a file link.
 * - DM pictures: the API's media answer `Cross-Origin-Resource-Policy: same-site`, and the phone apps' origin
 *   (https://localhost, capacitor://localhost) is not same-site with it, so a plain <img> of a server-minted
 *   picture was refused in the app ("Image unavailable" on the A16, `ERR_BLOCKED_BY_RESPONSE.NotSameSite`).
 *   They go through ProtectedImage: the same <img> on the web, the credentialed fetch in the app.
 *
 * Run: node --test src/main/contracts/c6MessagesPolish.test.mjs
 */

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const section = read("../messages/MessagesSection.jsx");
const unread = read("../messages/useMessagesUnread.js");
const scroll = read("../messages/hooks/useMessageScroll.js");
const native = read("../messages/components/LookIntoNativeConversation.jsx");
const overlay = read("../components/MainInboxOverlay.jsx");
const css = read("../main.css");
const rule = (selector) => {
  const at = css.indexOf(`${selector} {`);
  assert.ok(at >= 0, `rule ${selector}`);
  return css.slice(at, css.indexOf("}", at));
};

test("the Messages badge re-reads when this device reads a conversation", () => {
  assert.match(unread, /export const MESSAGES_READ_EVENT = "rora:messages-read";/);
  assert.match(unread, /window\.addEventListener\(MESSAGES_READ_EVENT, refresh\);/);
  assert.match(unread, /window\.removeEventListener\(MESSAGES_READ_EVENT, refresh\);/);
  const dmRead = section.slice(section.indexOf("axios.post(`/rora/main/messages/threads/${threadKey}/read`)"));
  assert.match(dmRead.slice(0, 900), /void conversationRead\(threadKey\);\s*announceMessagesRead\(\);/);
  const lookIntoRead = section.slice(section.indexOf("const markLookIntoRead"), section.indexOf("setLookInto((prev) => prev.map((summary) => {", section.indexOf("const markLookIntoRead")));
  assert.match(lookIntoRead, /announceMessagesRead\(\);\s*$/);
});

test("(edited) ends the message's words, never a line of its own above them", () => {
  for (const [name, source] of [["MessagesSection", section], ["LookIntoNativeConversation", native]]) {
    assert.doesNotMatch(source, /<span className="main-chat-row-edited">\(edited\)<\/span>/, `${name}: no meta-line badge`);
    assert.match(source, /<span className="main-chat-row-edited is-inline">\(edited\)<\/span>/, `${name}: inline badge`);
  }
  assert.equal((section.match(/main-chat-row-edited is-inline/g) || []).length, 4, "DM and Look Into rows, with text or without");
  assert.match(rule(".main-chat-row-edited.is-inline"), /white-space: nowrap;/);
});

test("the edit is black; Save a subtle green, Cancel a subtle red", () => {
  const field = rule(".main-chat-inline-edit textarea");
  assert.match(field, /background: var\(--rora-tone-000000-a1\);/);
  assert.match(field, /border: 1px solid var\(--rora-edge-a11\);/);
  assert.doesNotMatch(rule(".main-chat-inline-edit textarea:focus"), /rgba\((171|121), /, "no blue focus");
  assert.match(rule(".main-chat-inline-edit-actions button"), /background: var\(--rora-tone-000000-a1\);/);
  assert.match(rule(".main-chat-inline-edit-actions .main-chat-inline-edit-save"), /color: var\(--rora-hue-d5ffe2-a1\);/);
  assert.match(rule(".main-chat-inline-edit-actions .main-chat-inline-edit-cancel"), /color: var\(--rora-hue-ffa6ae-a82\);/);
  assert.doesNotMatch(css, /\.main-chat-inline-edit-actions button:first-child/, "the colours follow the buttons, not their order");
  for (const source of [section, native]) {
    assert.match(source, /type="submit" className="main-chat-inline-edit-save"/);
    assert.match(source, /type="button" className="main-chat-inline-edit-cancel"/);
  }
});

test("the down button: one smooth scroll all the way down, centred", () => {
  const jump = scroll.slice(scroll.indexOf("const jumpToBottom = useCallback"), scroll.indexOf("}, [scrollerRef]);", scroll.indexOf("const jumpToBottom = useCallback")));
  assert.match(jump, /scroller\.scrollTo\(\{ top: scroller\.scrollHeight, behavior: "smooth" \}\);/);
  assert.match(jump, /prefers-reduced-motion: reduce/);
  assert.match(jump, /addEventListener\("scrollend", finish\)/);
  assert.match(jump, /scroller\.scrollHeight - scroller\.scrollTop - scroller\.clientHeight > 2\) scroller\.scrollTop = scroller\.scrollHeight;/, "on to the very end");
  assert.match(jump, /addEventListener\("touchstart", abandon, \{ passive: true \}\)/, "the reader can take over");
  assert.match(scroll, /setAwayFromBottom\(!jumping && distance >/);
  assert.match(scroll, /if \(!jumping && shouldLoadOlder\(\{/);
  const button = rule(".main-chat-jump");
  assert.match(button, /left: calc\(50% - 24px\);/, "centred by half its 48 px");
  assert.match(button, /width: 48px;/);
  assert.doesNotMatch(button, /right: \d/, "one edge only: a left + right pair stretches it under `.main-shell-root button`");
  // Outside the list, centred on the conversation; C7 hides it while editing so it cannot cover the edit field.
  assert.match(section, /<div ref=\{bottomRef\} \/>\s*<\/div>\s*\{\/\*[^]*?\*\/\}\s*\{awayFromBottom && !editingMessageId \? \(\s*<ChatJump main awayFromBottom=\{awayFromBottom\}/);
  assert.match(rule(".main-chat-jump-dock"), /position: relative;/);
});

test("inbox: a section's scroll place waits for its own rows", () => {
  assert.match(overlay, /restoreSectionRef\.current = tab\.key;\s*switchRowsRef\.current = events;/);
  assert.match(overlay, /if \(switchRowsRef\.current === events\) return;/);
});

test("DM pictures, their viewer and Look Into pictures go through ProtectedImage", () => {
  for (const [name, source] of [["MessagesSection", section], ["LookIntoNativeConversation", native]]) {
    assert.doesNotMatch(source, /<img src=\{(item\.url|imageViewer\.url)\}/, `${name}: no plain <img> of server media`);
    assert.match(source, /import ProtectedImage from "[./]+components\/media\/ProtectedImage\.jsx";/, `${name}: imports ProtectedImage`);
  }
  // CS-6 adds keyed loadingOnError props; those must not invalidate the
  // original protected-media assertion just because prop order changed.
  // Release 2.2.19q (list 01 item 4): a Main DM picture is MessageMediaSwap,
  // which crosses from a send's local preview and is ProtectedImage otherwise.
  assert.equal((section.match(/<ProtectedImage\b[^>]*\bsrc=\{item\.url\}/g) || []).length, 1, "Look Into media");
  assert.match(section, /<MessageMediaSwap src=\{item\.url\} preview=\{item\.preview\}/, "DM media");
  assert.match(read("../messages/components/MessageMediaSwap.jsx"), /<ProtectedImage key=\{`\$\{src\}:\$\{loadingOnError\}`\} src=\{src\}/, "history pictures stay protected");
  assert.match(section, /<ImageViewer\b[^>]*\bsrc=\{imageViewer\.url\}/, "the full-screen viewer receives the protected source");
  assert.match(read("../../components/media/ImageViewer.jsx"), /<ProtectedImage\b[^>]*\bsrc=\{src\}/, "the shared viewer uses the credentialed media renderer");
  assert.match(native, /<ProtectedImage\b[^>]*\bsrc=\{item\.url\}/);
});

test("DM videos play in the conversation through ProtectedVideo, not as a file link", () => {
  for (const [name, source] of [["MessagesSection", section], ["LookIntoNativeConversation", native]]) {
    assert.match(source, /if \(item\?\.url && \(isVideoMime\(item\?\.type\) \|\| isVideoUrl\(item\?\.url\)\)\) \{/, `${name}: a video branch before the file link`);
    assert.match(source, /<ProtectedVideo\b[^>]*\bsrc=\{item\.url\}[^>]*\bcontrols playsInline preload="metadata"/, `${name}: ProtectedVideo with controls`);
  }
  assert.equal((section.match(/className="main-chat-attachment-video"/g) || []).length, 2, "DM and Look Into media");
  assert.match(rule(".main-chat-attachment-video video"), /width: 100%;/);
});
