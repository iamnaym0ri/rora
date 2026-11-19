// Release 2.2.19k (owner, 19 Nov: J1–J3): the navigation island shows the account's picture at the Profile icon's
// size, and the own profile's phone title opens the Instagram-style account switcher.
// Source-text assertions over the shell, the sheet and their stylesheet.
// Run: node --test src/main/contracts/accountSwitchShell.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const shell = read("../MainShell.jsx");
const sheet = read("../components/AccountSwitchSheet.jsx");
const css = read("../components/accountSwitch.css");
const mainCss = read("../main.css");

test("on a phone the island's Profile button is the signed-in account's picture, the black default avatar as fallback", () => {
  assert.match(shell, /item\.key === "profile" && isPhone \? \(\s*\/\/[^\n]*\n[^\n]*\n\s*<ProtectedImage className="main-dock-pfp" src=\{normalizeAvatarSource\(user\?\.pfp\)\}/);
  assert.match(shell, /<item\.Icon size=\{22\} \/>/, "tablets and desktop keep the icon (phone UI freeze rule)");
  // ProtectedImage swaps a failed picture for the default avatar when its class names a pfp.
  assert.match(read("../../utils/avatarMedia.js"), /\/avatar\|pfp\/i\.test\(classes\)/);
  assert.match(read("../utils/profileDefaults.js"), /"\/brand\/default-avatar\.png"/);
});

test("the picture is exactly the icon's drawn circle, not the Verse Hub button's size", () => {
  // The icon it replaces: a 20px box on a phone, drawn with a 2.15 stroke (main.css).
  assert.match(mainCss, /\.main-dock-btn svg \{ width: 22px; height: 22px; stroke-width: 2\.15; \}/);
  assert.match(mainCss, /\.main-shell-root\.is-phone \.main-dock-btn svg \{\s*width: 20px;\s*height: 20px;\s*\}/);
  assert.match(css, /\.main-shell-root\.is-phone \.main-dock-btn \.main-dock-pfp \{\s*--main-dock-pfp-box: 20px;/);
  assert.match(css, /width: calc\(var\(--main-dock-pfp-box\) \* 22\.15 \/ 24\);/);
  assert.match(css, /height: calc\(var\(--main-dock-pfp-box\) \* 22\.15 \/ 24\);/);
  const circle = (box) => (box * 22.15) / 24;
  assert.ok(circle(20) < 20 && circle(20) > 18, "on a phone the picture is 18.46px, inside the 20px icon box");
});

test("only your own profile's phone title opens the switcher, with a small up chevron", () => {
  assert.match(shell, /const accountSwitchTitle = isPhone && activeSection === "profile" && !viewingOtherProfile\s*&& !isGuestProfileShareRoute && !!user\?\.id;/);
  assert.match(shell, /<AccountSwitchTitle text=\{mobileTitleText\} expanded=\{accountSheetOpen\} onOpen=\{\(\) => setAccountSheetOpen\(true\)\} \/>/);
  assert.match(shell, /<AccountSwitchSheet open=\{accountSheetOpen && accountSwitchTitle\} onClose=\{\(\) => setAccountSheetOpen\(false\)\} \/>/);
  assert.match(sheet, /<ChevronUp className="main-mobile-title-chevron"/);
  // The phone title hides every span in its block (the search placeholder), so the button holds none.
  const title = sheet.slice(sheet.indexOf("export function AccountSwitchTitle"), sheet.indexOf("export default function AccountSwitchSheet"));
  assert.doesNotMatch(title, /<span/);
  assert.match(css, /\.main-mobile-title-chevron \{[^}]*width: \.46em;[^}]*height: \.46em;/);
  assert.match(css, /\.main-mobile-title-switch \{[^}]*align-items: center;/);
});

test("the press shows, and nothing moves with Reduce Motion", () => {
  assert.match(sheet, /if \(!node \|\| typeof node\.animate !== "function" \|\| prefersReducedMotion\(\)\) return;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.main-shell-root\.is-phone \.main-mobile-title-switch \{ transition: opacity \.16s ease; \}\s*\.main-shell-root\.is-phone \.main-mobile-title-switch:active \{ transform: none; \}/);
});

test("the switcher is Rora's bottom sheet: handle and swipe down, an X, rows of picture and @username", () => {
  assert.match(sheet, /<MobileBottomSheet/);
  assert.doesNotMatch(sheet, /swipeToClose=\{false\}|hideClose/);
  assert.match(sheet, /<ProtectedImage className="main-account-switch-avatar" src=\{normalizeAvatarSource\(account\.pfp\)\}/);
  assert.match(sheet, /<strong className="main-account-switch-handle">@\{account\.username\}<\/strong>/);
  assert.match(sheet, /aria-current=\{account\.current \? "true" : undefined\}/);
  assert.match(sheet, />Add account<\/strong>/);
  assert.match(sheet, /Log in to an existing account/);
  assert.match(sheet, /Create a new account/);
  // Every account fact goes through the one client seam the server's design is wired into.
  assert.match(sheet, /from "\.\.\/\.\.\/platform\/accountSwitch\.js";/);
  assert.doesNotMatch(sheet, /axios|\/rora\/main\//);
});

test("the switcher adds no Log out to the phone chrome (signing out stays in Settings)", () => {
  assert.doesNotMatch(sheet, /logout|Log out|signOut/i);
});
