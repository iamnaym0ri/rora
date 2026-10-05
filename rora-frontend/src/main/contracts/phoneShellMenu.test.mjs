import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * Main has no tweets or posts (owner decision, 2026-10-05): a Main profile
 * shows Verse posts, the Verses a member makes, and nothing offers to write a
 * tweet or a post. This replaces the 8B Main closure's "Create on Main" (S1),
 * which opened the tweet/post composer from the phone menu, the desktop top
 * bar and the tablet action pills.
 *
 * Source-text assertions over every place that offered it.
 *
 * Run: node --test src/main/contracts/phoneShellMenu.test.mjs
 */

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const shell = read("../MainShell.jsx");
const start = shell.indexOf("function PhoneShellMenuSheet(");
const sheet = shell.slice(start, shell.indexOf("\nfunction ", start + 10));
const overview = read("../sections/OverviewSection.jsx");
const versePreview = read("../../pages/VersePreviewPage.jsx");

test("the phone menu offers no tweet or post composer", () => {
  assert.ok(start > 0);
  assert.doesNotMatch(sheet, /Create on Main|onOpenComposer|key: "create"/);
  assert.match(sheet, /key: "settings"/, "the menu itself is still there");
  assert.doesNotMatch(shell, /onOpenComposer=/);
});

test("the phone menu has no Log out; signing out stays in Settings", () => {
  // Owner, 2026-10-05: remove the logout button from the menu.
  assert.doesNotMatch(sheet, /key: "logout"|onLogout|signingOut/);
  assert.doesNotMatch(shell, /handleShellLogout|onLogout=/);
  // Nobody is stranded: Settings keeps its header's Log out and Sessions › Sign out.
  assert.match(read("../settings/SettingsPage.jsx"), /className="main-settings-head-logout"/);
  assert.match(read("../settings/components/SettingsSessionSection.jsx"), /<SettingsRow label="Sign out" description="Log out from this device\.">/);
});

test("no top-bar Create and no tablet pill opens the composer", () => {
  assert.doesNotMatch(shell, /className="main-top-create-btn"/);
  assert.doesNotMatch(shell, /setComposerOpen\(true\)/);
  for (const [name, source] of [["OverviewSection", overview], ["VersePreviewPage", versePreview]]) {
    assert.doesNotMatch(source, /Create on Main/, `${name} offers no Create on Main`);
    assert.doesNotMatch(source, /setComposerOpen\(true\)/, `${name} opens no composer`);
  }
});
