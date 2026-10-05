import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * A profile's actions on a phone (ProfileSection's "Profile actions" sheet).
 *
 * Phones hide the desktop corner menu (main.css: "Actions surface through the
 * mobile action row + action sheet"), but the sheet never carried the corner
 * menu's Block and Report, and an outsider's or a private member's profile
 * had no "…" at all: a phone could not block or report anyone from their
 * profile (iMac Main closure S3). And "Delete posts" entered a selection mode
 * the Verse library every profile shows cannot use: no toolbar, nothing to
 * select, "Load more" hidden (S5). Source-text assertions, because the
 * decisions live inside the component.
 *
 * Run: node --test src/main/contracts/profilePhoneActions.test.mjs
 */

const profile = readFileSync(new URL("../sections/ProfileSection.jsx", import.meta.url), "utf8");
const sheetStart = profile.indexOf('title="Profile actions"');
const sheet = profile.slice(sheetStart, profile.indexOf("<MobileBottomSheet", sheetStart));

test("the phone sheet carries Block and Report on every other member's profile", () => {
  assert.ok(sheetStart > 0, "the sheet is where this file says it is");
  assert.match(sheet, /\.\.\.\(!isSelf && user\?\.id\s*\?\s*\[\s*\{ key: "block", label: "Block", onClick: \(\) => void blockProfileUser\(\) \},\s*\{ key: "report", label: "Report", variant: "destructive", onClick: \(\) => void reportProfileUser\(\) \},/);
});

test("signed in, every profile has the \"…\" that opens the sheet", () => {
  const at = profile.indexOf('aria-label="More profile actions"');
  assert.ok(at > 0);
  // The condition and the button open just before its label.
  assert.match(profile.slice(at - 400, at), /\{user\?\.id \? \(\s*<button\s+type="button"\s+className="main-profile-mobile-action is-more"/);
});

test("\"Delete posts\" is offered only for Main posts, never over the Verse library", () => {
  assert.match(sheet, /\.\.\.\(profileIsVerseLibrary \? \[\] : \[\{ key: "delete", label: "Delete posts"/);
  assert.match(profile, /\{!isTabletProfileLayout && !profileIsVerseLibrary \? \(\s*<button[^>]*?\s*className="main-profile-corner-edit main-profile-corner-delete"/);
});
