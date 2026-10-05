import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * The Main composer on phones (8B Main closure, the iMac's finding S1).
 *
 * The phone shell hides the top chrome, and with it the only Create button
 * (main.css), so a phone had no way to open the Main composer, although Phase 7
 * decided it is reachable from every form factor. The phone menu sheet now
 * carries "Create on Main", wired to the same composer. Source-text assertions:
 * the wiring lives inside the shell component.
 *
 * Run: node --test src/main/contracts/phoneShellMenu.test.mjs
 */

const shell = readFileSync(new URL("../MainShell.jsx", import.meta.url), "utf8");
const start = shell.indexOf("function PhoneShellMenuSheet(");
const sheet = shell.slice(start, shell.indexOf("\nfunction ", start + 10));

test("the phone menu offers Create on Main first", () => {
  assert.ok(start > 0);
  assert.match(sheet, /key: "create",\s*label: "Create on Main",\s*icon: <SquarePen size=\{16\} \/>,\s*onClick: onOpenComposer,/);
  assert.ok(sheet.indexOf('key: "create"') < sheet.indexOf('key: "settings"'), "first in the menu");
});

test("the menu's Create opens the same composer as the top bar's", () => {
  assert.match(shell, /onOpenComposer=\{isGuestProfileShareRoute \? null : \(\) => setComposerOpen\(true\)\}/);
  assert.match(shell, /className="main-top-create-btn"\s*onClick=\{\(\) => setComposerOpen\(true\)\}/);
});
