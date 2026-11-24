// #2761 (owner, 24 Nov 2026): on /terms, /privacy and /legal/upcoming opened from Settings › Legal the first Back did
// nothing and the second left to the Settings rail. A reader opened from inside Rora shows over the screen it came from,
// which stays mounted, hidden and inert (InfoRouteHost), and that screen's layers stayed on the native back stack:
// Settings' open section (SettingsPage useDismissLayer) took the first Back out of sight. The reader is a layer itself
// now (InfoPageFrame), opened last, so one Back is the reader's own back, and the phone's edge swipe takes the same step.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dismissNativeTop, nativeBackGoesBack, nativeDismissDepth, registerNativeDismiss } from "../../platform/backStack.js";

const src = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const frame = src("./InfoPageFrame.jsx");

// Settings with the Legal section open, then a reader over it: the router history and what each layer does.
function settingsThenReader({ readerLayer }) {
  const seen = [];
  const screen = { path: "/settings", section: "legal" };
  // Settings' layer is open while a section is (useDismissLayer(isPhone && phoneSectionKey)): it leaves with the section.
  let settingsLayer = null;
  const releaseSettings = () => { settingsLayer?.(); settingsLayer = null; };
  settingsLayer = registerNativeDismiss(() => { seen.push("settings: section closed"); screen.section = ""; releaseSettings(); });
  screen.path = "/terms";
  let releaseReader = null;
  const leaveReader = () => { screen.path = "/settings"; releaseReader?.(); releaseReader = null; };
  if (readerLayer) releaseReader = registerNativeDismiss(() => { seen.push("reader: back"); leaveReader(); });
  // NativePlatformBridge's backButton: a registered layer first, else one step of history.
  const press = () => { if (!dismissNativeTop() && screen.path !== "/settings") { seen.push("history: -1"); leaveReader(); } };
  const cleanup = () => { releaseReader?.(); releaseSettings(); };
  return { screen, seen, press, cleanup };
}

test("before: the first Back closed Settings' hidden section, only the second left the reader", () => {
  const run = settingsThenReader({ readerLayer: false });
  try {
    run.press();
    assert.deepEqual([run.screen.path, run.screen.section], ["/terms", ""], "still on the reader; the section closed out of sight");
    run.press();
    assert.deepEqual([run.screen.path, run.screen.section], ["/settings", ""], "then the Settings rail, not Settings › Legal");
    assert.deepEqual(run.seen, ["settings: section closed", "history: -1"]);
  } finally { run.cleanup(); }
  assert.equal(nativeDismissDepth(), 0);
});

test("after: one Back returns to Settings › Legal; the next one is Settings' own (section to the rail)", () => {
  const run = settingsThenReader({ readerLayer: true });
  try {
    assert.equal(nativeBackGoesBack(), true, "the reader's layer is a page, not a Verse home");
    run.press();
    assert.deepEqual([run.screen.path, run.screen.section], ["/settings", "legal"], "back on Settings › Legal");
    run.press();
    assert.deepEqual([run.screen.path, run.screen.section], ["/settings", ""], "then the Settings rail, as before");
    assert.deepEqual(run.seen, ["reader: back", "settings: section closed"]);
  } finally { run.cleanup(); }
  assert.equal(nativeDismissDepth(), 0);
});

test("a reader over a Verse home is not absorbed by the home any more", () => {
  const verseHome = registerNativeDismiss(() => assert.fail("the Verse home must not take the reader's Back"), () => true);
  let left = false;
  const reader = registerNativeDismiss(() => { left = true; });
  try {
    assert.equal(nativeBackGoesBack(), true);
    assert.equal(dismissNativeTop(), true);
    assert.equal(left, true);
  } finally { reader(); verseHome(); }
});

test("InfoPageFrame: the reader is a back layer when opened from inside Rora, and a swipe page on a phone", () => {
  assert.match(frame, /import useDismissLayer from "\.\.\/\.\.\/platform\/useDismissLayer\.js";/);
  assert.match(frame, /import \{ useSwipeBack \} from "\.\.\/\.\.\/main\/mobile\/swipeGestures\.js";/);
  assert.match(frame, /const \{ isPhone \} = useMobileViewport\(\);/);
  assert.match(frame, /useSwipeBack\(\{ enabled: isPhone, element: page, onBack: back \}\);/);
  assert.match(frame, /useDismissLayer\(Boolean\(origin\), back\);/, "only readers with an origin; a link opened from outside keeps Back");
  assert.match(frame, /return <div ref=\{page\} className=\{`info-page \$\{className\}`\}>/, "the swiped element is the whole reader");
  // The page's own arrows are unchanged: the same back() the key and the swipe take.
  assert.equal((frame.match(/className="info-back[^"]*"[^>]*onClick=\{back\}/g) || []).length, 2);
  // The layer opens after the screen behind it (it mounts later) and closes when the reader unmounts.
  assert.ok(frame.indexOf("function back()") < frame.indexOf("useDismissLayer(Boolean(origin), back)"));
});

test("every reader route InfoRouteHost shows over a screen renders InfoPageFrame", () => {
  const host = src("./InfoRouteHost.jsx");
  const imports = Object.fromEntries([...host.matchAll(/import (\w+) from "(\.[^"]+)";/g)].map((m) => [m[1], m[2]]));
  const routes = [...host.matchAll(/<Route path="([^"]+)" element=\{<(\w+) \/>\} \/>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(routes.map(([path]) => path), ["/terms", "/privacy", "/contact", "/community-guidelines", "/child-safety",
    "/takedown-request", "/delete-account", "/legal/history", "/legal/upcoming"]);
  const framed = (url, depth = 0) => {
    const text = readFileSync(url, "utf8");
    if (/import InfoPageFrame from/.test(text)) return true;
    if (depth > 2) return false;
    return [...text.matchAll(/import \w+ from ["'](\.[^"']+\.jsx)["'];/g)].some((m) => framed(new URL(m[1], url), depth + 1));
  };
  for (const [path, name] of routes) assert.ok(framed(new URL(imports[name], new URL("./InfoRouteHost.jsx", import.meta.url))), `${path} (${name})`);
});
