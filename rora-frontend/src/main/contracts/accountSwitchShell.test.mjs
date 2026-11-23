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
  assert.match(shell, /item\.key === "profile" && isPhone \? \(\s*\/\/[^\n]*\n[^\n]*\n\s*<ProtectedImage className="main-dock-pfp" src=\{normalizeAvatarSource\(swapOwnUrl\(user\?\.pfp\)\)\}/);
  assert.match(shell, /<item\.Icon size=\{22\} \/>/, "tablets and desktop keep the icon (phone UI freeze rule)");
  // ProtectedImage swaps a failed picture for the default avatar when its class names a pfp.
  assert.match(read("../../utils/avatarMedia.js"), /\/avatar\|pfp\/i\.test\(classes\)/);
  assert.match(read("../utils/profileDefaults.js"), /"\/brand\/default-avatar\.png"/);
});

test("the picture fills the whole Profile button (2.2.19n N5), not the old icon's circle", () => {
  // The 42px phone dock button (main.css); the picture covers it, clipped round, inside the button's border.
  assert.match(mainCss, /\.main-shell-root\.is-phone \.main-dock-btn \{\s*width: 42px;\s*height: 42px;/);
  assert.match(css, /\.main-shell-root\.is-phone \.main-dock-btn \.main-dock-pfp \{[^}]*width: 100%;\s*height: 100%;\s*border-radius: 50%;/);
  assert.match(css, /\.main-shell-root\.is-phone \.main-dock-btn:has\(> \.main-dock-pfp\) \{\s*overflow: hidden;/);
  assert.doesNotMatch(css, /--main-dock-pfp-box/, "no longer sized to the icon box");
});

test("only your own profile's phone title opens the switcher, with an up chevron", () => {
  assert.match(shell, /const accountSwitchTitle = isPhone && activeSection === "profile" && !viewingOtherProfile\s*&& !isGuestProfileShareRoute && !!user\?\.id;/);
  assert.match(shell, /<AccountSwitchTitle text=\{mobileTitleText\} expanded=\{accountSheetOpen\} onOpen=\{\(\) => setAccountSheetOpen\(true\)\} \/>/);
  assert.match(shell, /<AccountSwitchSheet\n\s*open=\{accountSheetOpen && accountSwitchTitle\}\n\s*onClose=\{\(\) => setAccountSheetOpen\(false\)\}\n/);
  assert.match(sheet, /<ChevronUp className="main-mobile-title-chevron" strokeWidth=\{3\.2\}/);
  // The phone title hides every span in its block (the search placeholder), so the button holds none: the dot is an <i>.
  const title = sheet.slice(sheet.indexOf("export function AccountSwitchTitle"), sheet.indexOf("export default function AccountSwitchSheet"));
  assert.doesNotMatch(title, /<span/);
  assert.match(css, /\.main-mobile-title-switch \{[^}]*align-items: center;/);
});

// Release 2.2.19n (owner, 20 Nov: N12): about the size of the title's "e", bolder, centred on the title, and a red dot
// on its right, on the same line, when another account has something new.
test("N12: the chevron is the e's size, bolder and centred; a red dot on its right marks another account's news", () => {
  assert.match(css, /\.main-mobile-title-chevron \{[^}]*width: \.74em;[^}]*height: \.74em;[^}]*transform: translateY\(\.1em\);/);
  assert.match(css, /\.main-mobile-title-dot \{[^}]*width: \.24em;[^}]*height: \.24em;[^}]*border-radius: 50%;[^}]*background: var\(--mobile-accent, #ff4f73\);[^}]*transform: translateY\(\.1em\);/);
  // The chevron's drawn width (its 12-unit span plus a 3.2 stroke, in a 24 box) is the "e"'s .47em in Pacifico.
  const drawn = 0.74 * (12 + 3.2) / 24;
  assert.ok(Math.abs(drawn - 0.47) < 0.01, `${drawn.toFixed(3)}em`);
  assert.match(sheet, /\{unread \? <i className="main-mobile-title-dot" aria-hidden="true" \/> : null\}/);
  assert.match(sheet, /const unread = otherAccountsUnread\(listing\?\.accounts\);/);
  // The title's width estimate counts the chevron, the dot and their gaps (.08 + .74 + .08 - .04 + .24), always.
  assert.match(sheet, /export const ACCOUNT_SWITCH_TITLE_EMS = 1\.1;/);
  assert.match(css, /\.main-mobile-title-switch \{[^}]*gap: \.08em;/);
  assert.match(css, /\.main-mobile-title-dot \{[^}]*margin-left: -\.04em;/);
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
  // Every account fact goes through the one client seam the server's design is wired into.
  assert.match(sheet, /from "\.\.\/\.\.\/platform\/accountSwitch\.js";/);
  assert.doesNotMatch(sheet, /axios|\/rora\/main\//);
});

// Release 2.2.19n (owner, 20 Nov: N7–N9).
test("N7: the sheet opens at 40% of the screen and grows with its accounts", () => {
  assert.match(sheet, /className="main-account-switch-sheet"/);
  assert.match(css, /\.main-shell-root\.is-phone \.main-mobile-sheet\.main-account-switch-sheet \{\s*min-height: 40vh;\s*min-height: 40dvh;\s*\}/);
  // It keeps every sheet's shared cap (main.css), so five accounts still fit with the body scrolling.
  assert.match(mainCss, /\.main-shell-root\.is-phone \.main-mobile-sheet \{[^}]*max-height: min\(85dvh, calc\(100dvh - var\(--mobile-safe-top\) - 14px\)\);/);
});

test("N8: rows have no box, a bigger picture, and the @username in Rora Main's username type", () => {
  const row = css.match(/\.main-shell-root\.is-phone \.main-account-switch-row \{[^}]*\}/)[0];
  assert.match(row, /border: 0;/);
  assert.match(row, /background: transparent;/);
  assert.match(css, /\.main-account-switch-avatar,\n\.main-shell-root\.is-phone \.main-account-switch-add-icon \{\s*flex: 0 0 56px;\s*width: 56px;\s*height: 56px;/);
  const handle = css.match(/\.main-shell-root\.is-phone \.main-account-switch-handle \{[^}]*\}/)[0];
  assert.match(handle, /font-family: var\(--main-font-name, "Montserrat", "Sora", sans-serif\);/);
  // The @ is part of the same text, so it is in the same type.
  assert.match(sheet, />@\{account\.username\}</);
  assert.match(mainCss, /--main-font-name: "Montserrat", "Sora", sans-serif;/);
  assert.match(mainCss, /\.main-chat-row-handle \{\s*font-family: var\(--main-font-name\);/, "the type DMs show usernames in");
});

test("N9: one add row, no box, lighter words, straight to Log in (which also creates an account)", () => {
  assert.match(sheet, /<span className="main-account-switch-add-label">Create or log into existing account<\/span>/);
  assert.match(sheet, /const addAccount = \(\) => \{\n\s*onClose\?\.\(\);\n\s*startAddAccount\("login", \{ navigate, account: user\?\.id \}\);/);
  assert.match(sheet, /onClick=\{addAccount\}/);
  assert.doesNotMatch(sheet, /Log in to an existing account|Create a new account|setStep\("add"\)|>Add account</);
  assert.match(css, /\.main-account-switch-add-label \{[^}]*font-weight: 500;/);
  // A device at its cap (the server's `full`) has no room; an account to sign in again does not hold a place.
  assert.match(sheet, /disabled=\{listing\.full === true \|\| Boolean\(switchingId\)\}/);
});

// List 04 item 1 (owner, 23 Nov): every row shows an inbox count now, the current one its own inbox's total.
test("N13/N14: each account's inbox count (other accounts: +N since the last look, and new messages in white)", () => {
  assert.match(sheet, /<Mail size=\{17\} strokeWidth=\{2\.1\} \/>\n\s*<b className="main-account-switch-count" data-length=\{badgeCount\(unread\.notifications\)\.length\}>\n\s*<span className="main-account-switch-count-text">\{badgeCount\(unread\.notifications\)\}<\/span>/);
  assert.match(sheet, /\{fresh \? <em className="main-account-switch-fresh">\{newNotificationsLabel\(fresh\)\}<\/em> : null\}/);
  assert.match(sheet, /<small className="main-account-switch-messages" aria-hidden="true">\n\s*<i \/>\n\s*\{newMessagesLabel\(unread\.messages\)\}/);
  assert.match(css, /\.main-account-switch-messages \{[^}]*align-items: center;[^}]*color: var\(--rora-tonetype-ffffff-a1, #fff\);/);
  assert.match(css, /\.main-account-switch-messages i \{[^}]*border-radius: 50%;[^}]*background: var\(--mobile-accent, #ff4f73\);/);
  assert.match(css, /\.main-account-switch-fresh \{[^}]*color: var\(--mobile-accent, #ff4f73\);/);
  // Live while open (every 10 s), and the baseline is what the sheet showed when it was last closed.
  assert.match(sheet, /useBackgroundRefresh\(read, open, SHEET_REFRESH_MS\);/);
  assert.match(sheet, /const SHEET_REFRESH_MS = 10_000;/);
  assert.match(sheet, /const TITLE_REFRESH_MS = 60_000;/);
  assert.match(sheet, /return \(\) => \{\n\s*commitSeen\(\);/);
});

test("list 04 item 1: the current account's row shows its own inbox's unread total, from the count the shell holds", () => {
  // No extra read: MainShell passes the inbox button's count (useMainInbox's unreadCount) to the sheet.
  assert.match(shell, /unreadCount: inboxUnreadCount,/);
  assert.match(shell, /ownInboxUnread=\{inboxUnreadCount\}\n\s*\/>/);
  assert.match(sheet, /export default function AccountSwitchSheet\(\{ open = false, onClose, ownInboxUnread = 0 \}\)/);
  assert.match(sheet, /const unread = sheetRowUnread\(account, \{ ownInbox: ownInboxUnread \}\);/);
  // Its total, never "+N since the last look"; the other rows keep theirs.
  assert.match(sheet, /const fresh = unread\.notifications && !account\.current \? newSinceBaseline\(unread\.notifications, baseline\) : 0;/);
  assert.match(sheet, /aria-label=\{accountRowLabel\(account, \{ fresh, ownInbox: ownInboxUnread \}\)\}/);
  // The same badge markup and cap for every row (no current-only branch).
  assert.equal((sheet.match(/className="main-account-switch-count"/g) || []).length, 1);
  assert.doesNotMatch(sheet, /[^.\w]rowUnread\(/, "the sheet reads rows only through sheetRowUnread");
});

test("the switcher adds no Log out to the phone chrome (signing out stays in Settings)", () => {
  assert.doesNotMatch(sheet, /logout|Log out|signOut/i);
});
