import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * Picking a saved send's files again after a restart (MessagesSection:
 * repickFilesFor, media-safety contract §4 option A).
 *
 * 8B C6 on the iPhone (7–8 Oct): after Rora restarted mid-upload, the row
 * offered "Pick the same file again to finish sending, or remove it."; the
 * picker opened, a video was chosen, and nothing arrived. The input was
 * created detached and held by nothing but its own handler, and iOS WebKit
 * collected it while the picker prepared the video: in the real app view 3
 * of 3 detached picks were lost and 2 of 2 attached picks arrived. The input
 * now stays in the document until the picker answers (a choice or a cancel).
 * These are source-text assertions because the decision lives inside the
 * component; the picker itself is native.
 *
 * Run: node --test src/main/contracts/repickAttached.test.mjs
 */

const section = readFileSync(new URL("../messages/MessagesSection.jsx", import.meta.url), "utf8");
const start = section.indexOf("const repickFilesFor = useCallback(");
assert.ok(start > 0, "repickFilesFor is where this file says it is");
const repick = section.slice(start, section.indexOf("}, [user?.id]);", start));

test("the re-pick input is in the document before the picker opens", () => {
  const attach = repick.indexOf("document.body.appendChild(input)");
  const click = repick.indexOf("input.click()");
  assert.ok(attach > 0, "appended to the document");
  assert.ok(click > attach, "appended before the picker opens");
  assert.match(repick, /input\.hidden = true;/, "kept out of sight");
});

test("it leaves the document once the picker answers, either way", () => {
  assert.match(repick, /addEventListener\("cancel", \(\) => input\.remove\(\), \{ once: true \}\)/, "a cancel removes it");
  const change = repick.slice(repick.indexOf("input.onchange = () => {"));
  assert.match(change, /^input\.onchange = \(\) => \{\s*input\.remove\(\);/, "a choice removes it first");
});

test("what it offers and what a choice does are unchanged", () => {
  assert.match(repick, /input\.multiple = true;/);
  assert.match(repick, /input\.accept = attachmentAccept\("chat"\);/);
  // The saved submission is resumed with the picked files; useReliableAction's
  // buildBody verifies them against the snapshot (type, size, SHA-256).
  assert.match(repick, /sendQueuesRef\.current\.enqueue\(\{\s*\.\.\.job,/);
  assert.match(repick, /needsFiles: false/);
});
