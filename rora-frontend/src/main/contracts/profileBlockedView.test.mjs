import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * The profile of someone the viewer blocked (8B Main acceptance, S3 on the A16).
 *
 * Blocking from a profile's "…" sheet worked, but the profile then answered 403
 * and the page became "This profile is unavailable." with a Retry that could
 * never work, and no way to unblock there. The server answers 403 both ways a
 * block runs, on purpose; the viewer's own block list decides, so the page says
 * "You blocked @name." and offers Unblock through the same block dialog.
 * Source-text assertions: the decision lives inside the component.
 *
 * Run: node --test src/main/contracts/profileBlockedView.test.mjs
 */

const section = readFileSync(new URL("../sections/ProfileSection.jsx", import.meta.url), "utf8");

test("a 403 consults the viewer's own block list, never the other person's", () => {
  assert.match(section, /if \(status === 403 && !isGuestProfileShareMode\) \{\s*const mine = await axios\.get\("\/rora\/main\/settings\/blocks"\)/);
  assert.match(section, /\(res\?\.data\?\.blocks \|\| \[\]\)\.find\(/);
  assert.doesNotMatch(section, /blockedByTarget/, "who blocked the viewer is never shown");
});

test("the blocked view says so and unblocks through the block dialog, then reloads", () => {
  assert.match(section, /You blocked @\$\{blockedByViewer\.username\}\./);
  assert.match(section, /const result = await openBlock\(blockedByViewer\);\s*if \(result\?\.action === "cleared"\) await reloadProfileSurface\(\);/);
  assert.ok(section.indexOf("if (blockedByViewer && !profile)") < section.indexOf("if (error || !profile)"), "before the generic error");
  assert.match(section, /setBlockedByViewer\(null\);\s*\/\/ Your own profile, remembered/, "reset on every lookup");
});
