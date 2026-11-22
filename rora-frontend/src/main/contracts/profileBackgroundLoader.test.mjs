import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// List 02 follow-up (2.2.19t): the profile background goes through the media loader
// (useProtectedMedia), so the phones' persistent media cache keeps it across launches,
// instead of a raw API URL in a CSS background-image that is fetched after every cold start.
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const shell = read("../MainShell.jsx");
const bar = read("../profileActivity/ProfileActivityBar.jsx");

test("MainShell: the shell background is the loader's URL; size check and layers use it", () => {
  assert.match(shell, /import \{ useProtectedMedia \} from "\.\.\/platform\/useProtectedMedia\.js";/);
  assert.match(shell, /const shellBackgroundSource = activeSection === "profile"\s*\? profileShellBackground/);
  assert.match(shell, /const shellBackgroundMedia = useProtectedMedia\(shellBackgroundSource \|\| "", \{ kind: "image" \}\);/);
  // Ready: the loader's URL. Failed or not loadable natively: the URL, as before. Loading: what shows stays.
  assert.match(shell, /shellBackgroundMedia\.state === "ready" && shellBackgroundMedia\.url \? shellBackgroundMedia\.url/);
  assert.match(shell, /shellBackgroundMedia\.state === "error" \|\| shellBackgroundMedia\.state === "unsupported" \? shellBackgroundSource/);
  assert.match(shell, /: shownShellBackgroundRef\.current;\s*shownShellBackgroundRef\.current = shellBackground;/);
  // The contain/cover check and the cross-fading layers read the resolved background.
  assert.match(shell, /image\.src = shellBackground;/);
  assert.match(shell, /return \{ base: shellBackground, incoming: "", incomingVisible: false \};/);
  assert.match(shell, /style=\{\{ backgroundImage: `url\("\$\{shellBackgroundLayers\.base\}"\)` \}\}/);
  // No raw profile or Verse background reaches a CSS url() any more.
  assert.doesNotMatch(shell, /url\(\$\{?\(?(profileShellBackground|verseShellBackground)/);
});

test("ProfileActivityBar: the banner behind the activity deck is the loader's URL", () => {
  assert.match(bar, /import \{ useProtectedMedia \} from "\.\.\/\.\.\/platform\/useProtectedMedia\.js";/);
  assert.match(bar, /const backgroundMedia = useProtectedMedia\(connectionsBackground \|\| "", \{ kind: "image" \}\);/);
  assert.match(bar, /backgroundMedia\.state === "ready" && backgroundMedia\.url \? backgroundMedia\.url/);
  assert.match(bar, /backgroundMedia\.state === "error" \|\| backgroundMedia\.state === "unsupported" \? connectionsBackground/);
  // Both places it is drawn use the resolved URL; the raw one is never put in a url().
  assert.equal((bar.match(/backgroundImage: `url\(\$\{background\}\)`/g) || []).length, 2);
  assert.doesNotMatch(bar, /url\(\$\{connectionsBackground\}\)/);
});
