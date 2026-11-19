// Release 2.2.19k (owner, 19 Nov: K1–K3): Friends activity. The row "dot | last seen | recipe | #surface" shares one
// centre line, the Verse chip's name sits in the middle of its pill, and the chip never says "Preview".
// Run: node --test src/main/contracts/friendsActivityRow.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const card = read("../profileActivity/cards/FriendsActivityCard.jsx");
const css = read("../main.css");

function specificity(selector) {
  const ids = (selector.match(/#[\w-]+/g) || []).length;
  const classes = (selector.match(/\.[\w-]+|\[[^\]]+\]|:(?!:)[\w-]+/g) || []).length;
  const types = (selector.replace(/\.[\w-]+|#[\w-]+|\[[^\]]+\]|::?[\w-]+(\([^)]*\))?/g, " ").match(/\b[a-z][\w-]*\b/g) || []).length;
  return ids * 10000 + classes * 100 + types;
}

test("the chip names the Verse only; a friend's new Verse still opens its preview", () => {
  assert.doesNotMatch(card, /'Preview '|"Preview "|`Preview \$\{verseLabel\}`\s*:\s*verseLabel/);
  assert.match(card, /if \(isCreatedVerse\) onVersePreviewNavigate\?\.\(verseInstance\);/);
  assert.match(card, /aria-label=\{isCreatedVerse \? `Preview \$\{verseLabel\}` : undefined\}/, "screen readers still hear where it goes");
});

test("the card-wide span margin no longer reaches the row's dot or the chip's name", () => {
  // The rule that pushed them 2px low: every span in an activity card gets a 4px top margin.
  assert.match(css, /\.main-profile-activity-card span \{\s*display: block;\s*margin-top: 4px;/);
  const cardSpan = specificity(".main-profile-activity-card span");
  const dot = ".profile-friends-activity-meta > .profile-friends-presence";
  const chipName = ".profile-friends-activity-copy .profile-activity-verse-chip > span";
  assert.match(css, new RegExp(`${dot.replace(/[.>]/g, (c) => `\\${c}`)} \\{\\s*display: block;\\s*margin: 0;\\s*\\}`));
  assert.match(css, new RegExp(`${chipName.replace(/[.>]/g, (c) => `\\${c}`)} \\{\\s*margin: 0;\\s*padding-block: 2px;\\s*\\}`));
  assert.ok(specificity(dot) > cardSpan, "the dot's rule wins whatever the stylesheet order");
  assert.ok(specificity(chipName) > cardSpan, "the chip name's rule wins whatever the stylesheet order");
});

test("the chip centres its name on both axes", () => {
  assert.match(css, /\.profile-activity-verse-chip \{\s*display: inline-flex;\s*align-items: center;\s*justify-content: center;\s*text-align: center;/);
});
