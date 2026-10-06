import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * The Verse Command Panel launcher must open on a plain `click`.
 *
 * A self-verse seals the browser Back button and the panel holds the only Exit
 * Verse (selfVerseCommandLauncher.jsx, "TIERED, NOT HIDDEN"), so a launcher a
 * screen reader cannot activate traps that user inside the Verse. VoiceOver
 * and TalkBack activate with a click and no pointer events; the launcher used
 * to open only on pointerup (no drag) or Enter/Space keydown, so their
 * activation did nothing (iPhone follow-up report 5124908a, accessibility row).
 *
 * Run: node --test src/main/contracts/commandLauncherActivation.test.mjs
 */

const launcher = readFileSync(new URL("../../blocks/features/selfVerseCommandLauncher.jsx", import.meta.url), "utf8");

test("the launcher button opens the panel from its own click", () => {
  assert.match(launcher, /onClick=\{onClick\}/);
  assert.match(launcher, /const onClick = useCallback\(\(\) => \{\s*if \(performance\.now\(\) < suppressClickUntil\.current\) return;\s*openPanel\(\);/);
});

test("a press is never opened twice: pointerup only ends a drag, keyboard uses the button's native click", () => {
  const endDrag = launcher.slice(launcher.indexOf("const endDrag"), launcher.indexOf("const onClick"));
  assert.doesNotMatch(endDrag, /openPanel\(\)/, "pointerup does not open (the click that follows it does)");
  assert.doesNotMatch(launcher, /onKeyDown=\{\(e\) => \{\s*if \(e\.key === "Enter"/, "no keydown opener next to the click");
});

test("only the click that follows a real drag is swallowed, briefly", () => {
  assert.match(launcher, /if \(ds && ds\.moved\) \{[\s\S]*?suppressClickUntil\.current = performance\.now\(\) \+ 500;/);
  // A screen reader's click never starts a drag, so nothing suppresses it.
  const pointerDown = launcher.slice(launcher.indexOf("const onPointerDown"), launcher.indexOf("const onPointerMove"));
  assert.doesNotMatch(pointerDown, /suppressClickUntil/);
});

test("the launcher keeps its accessible name and dialog semantics", () => {
  assert.match(launcher, /aria-label=\{isOperator \? "Open Verse Command Panel" : "Open Verse menu"\}/);
  assert.match(launcher, /aria-haspopup="dialog"/);
  assert.match(launcher, /type="button"\s+className="rora-cmd-launcher__button"/);
});
