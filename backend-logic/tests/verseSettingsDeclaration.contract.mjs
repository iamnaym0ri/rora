/**
 * Contract: the in-Verse settings declaration.
 *
 * `verseArch/contracts/verseSettingsDeclaration.js` carries this doctrine:
 *
 *     "Do not add a field here without an enforcement site. Every field below
 *      is consumed; tests/verseSettingsDeclaration.contract.mjs asserts it."
 *
 * That file did not exist. The declaration's 26 aesthetics fields and 8
 * self-verse fields had never been checked by anything — the claim was true when
 * it was written and nothing kept it true. An audit on 2026-08-29 found all 26
 * genuinely wired, so this test is written to hold that line rather than to
 * report a break.
 *
 * The shape mirrors tests/settingsContract.contract.mjs, which does the same job
 * for main account settings: a field with no CONSUMERS entry fails, and an entry
 * whose needle has drifted out of its file fails. Both directions matter — a
 * missing entry means an unwired setting shipped, and a stale needle means a
 * setting quietly stopped being read.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as fieldKinds from "../verseArch/contracts/verseSettingsDeclaration.js";
import {
  getDeclaredFields,
  buildDefaultsFromDeclaration,
  validateVerseSettingsPatch,
  VERSE_SETTINGS_DECLARATION_VERSION,
} from "../verseArch/contracts/verseSettingsDeclaration.js";

const ROOT = path.resolve(new URL("../..", import.meta.url).pathname);
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

let passed = 0;
const failures = [];
function check(name, fn) {
  try { fn(); console.log(`  PASS  ${name}`); passed += 1; }
  catch (e) { console.log(`  FAIL  ${name}`); console.log(`        ${e.message.split("\n").join("\n        ")}`); failures.push(name); }
}

/**
 * Enforcement site per field: [file, needle]. The needle must appear in the file.
 *
 * Where a setting is enforced on BOTH sides, the entry names the authoritative
 * one — server for anything with a privacy or delivery consequence, client for
 * anything purely presentational. A setting whose only consumer is the settings
 * UI itself is not enforced, and must not be listed here.
 */
const CONSUMERS = {
  // Presentational: the Verse shell stamps these onto the surface and CSS reacts.
  "ui.theme":        ["rora-frontend/src/Verse.jsx", "data-theme={verseSettings?.ui?.theme"],
  "ui.accent":       ["rora-frontend/src/Verse.jsx", "data-accent={verseSettings?.ui?.accent"],
  "ui.reduceMotion": ["rora-frontend/src/Verse.jsx", "verseSettings?.ui?.reduceMotion"],
  "ui.compactMode":  ["rora-frontend/src/Verse.jsx", "verseSettings?.ui?.compactMode"],

  // Privacy: enforced server-side. A client-only check here would be a hole.
  "privacy.accountPrivate":    ["backend-logic/verseArch/verseService.js", 'getAtPath(targetSettings || {}, "privacy.accountPrivate")'],
  "privacy.allowDMs":          ["backend-logic/verseArch/verseService.js", '"privacy.allowDMs"'],
  "privacy.allowFollows":      ["backend-logic/verseArch/verseService.js", '"privacy.allowFollows"'],
  "privacy.profileVisibility": ["backend-logic/verseArch/verseService.js", '"privacy.profileVisibility"'],
  "profile":                   ["backend-logic/verseArch/verseService.js", 'getAtPath(targetSettings || {}, "profile")'],

  // Feed and discovery: presentational, read where the surface is built.
  "feed.defaultLane":              ["rora-frontend/src/blocks/features/feedBlock.jsx", "verseSettings?.feed?.defaultLane"],
  "feed.defaultSort":              ["rora-frontend/src/blocks/features/feedBlock.jsx", "defaultSort"],
  "feed.autoplay":                 ["rora-frontend/src/blocks/features/feedBlock.jsx", "verseSettings?.feed?.autoplay"],
  "feed.showSensitive":            ["rora-frontend/src/blocks/features/feedBlock.jsx", "verseSettings?.feed?.showSensitive"],
  "discovery.showEmergentStyles":  ["rora-frontend/src/blocks/features/exploreBlock.jsx", "verseSettings?.discovery?.showEmergentStyles"],
  "discovery.showTasteRow":        ["rora-frontend/src/blocks/features/exploreBlock.jsx", "verseSettings?.discovery?.showTasteRow"],
  "discovery.saveSearchHistory":   ["rora-frontend/src/blocks/features/aestheticDiscovery.jsx", "saveSearchHistory"],

  // Tracker: every one gates render or the refresh timer.
  "tracker.showWidget":         ["rora-frontend/src/blocks/features/aestheticTrackerCard.jsx", "trackerSettings?.showWidget"],
  "tracker.autoRefresh":        ["rora-frontend/src/blocks/features/aestheticTrackerCard.jsx", "trackerSettings?.autoRefresh"],
  "tracker.refreshIntervalSec": ["rora-frontend/src/blocks/features/aestheticTrackerCard.jsx", "trackerSettings?.refreshIntervalSec"],
  "tracker.showPulse":          ["rora-frontend/src/blocks/features/aestheticTrackerCard.jsx", "trackerSettings?.showPulse"],
  "tracker.showExplanations":   ["rora-frontend/src/blocks/features/aestheticTrackerCard.jsx", "trackerSettings?.showExplanations"],
  "tracker.showBadges":         ["rora-frontend/src/blocks/features/aestheticTrackerCard.jsx", "trackerSettings?.showBadges"],

  // Notifications: all four route through one server-side gate. The category is
  // passed as a STRING argument, so no property-access search will find these.
  "notifications.likes":    ["backend-logic/verseArch/verseService.js", 'shouldNotify(Number(recipientSubAccId), verseType, "likes")'],
  "notifications.comments": ["backend-logic/verseArch/verseService.js", 'shouldNotify(Number(recipientSubAccId), verseType, "comments")'],
  "notifications.follows":  ["backend-logic/verseArch/verseService.js", 'verseType, "follows")'],
  "notifications.dms":      ["backend-logic/verseArch/verseService.js", '"dms")'],

  // Taste, discovery and balance controls (2026-08-29). Every one is enforced
  // server-side: these govern what is learned and who is surfaced, so a
  // client-only check would be advisory.
  "taste.tracking":                 ["backend-logic/verseArch/verseService.js", "tasteTracking === false"],
  "taste.resetAt":                  ["backend-logic/verseArch/verseService.js", "Number.isFinite(resetMs)"],
  "discovery.discoverable":         ["backend-logic/verseArch/verseModel.js", "listNonDiscoverableSubAccIds"],
  "discovery.emergentSensitivity":  ["backend-logic/verseArch/verseService.js", "SENSITIVITY_MULTIPLIER"],
  "tracker.focus":                  ["backend-logic/verseArch/aestheticTrackerEngine.js", 'focus !== "lately"'],
  "tracker.showLatelyLayer":        ["backend-logic/verseArch/aestheticTrackerEngine.js", "latelyUsable"],

  // Self-verse surface.
  "notifications.muted":           ["backend-logic/verseArch/verseService.js", "shouldNotify"],
  "notifications.postEngagement":  ["backend-logic/verseArch/verseService.js", "shouldNotify"],
  "notifications.membership":      ["backend-logic/verseArch/verseService.js", "shouldNotify"],
  "notifications.joinRequests":    ["backend-logic/verseArch/verseService.js", "shouldNotify"],
  "notifications.directMessages":  ["backend-logic/verseArch/verseService.js", "shouldNotify"],
};

const DECLARED_TYPES = ["aesthetics", "self_verse"];

check("every declared field has a named enforcement site", () => {
  const missing = [];
  for (const verseType of DECLARED_TYPES)
    for (const f of getDeclaredFields(verseType))
      if (!CONSUMERS[f.path]) missing.push(`${verseType}:${f.path}`);
  assert.deepEqual(missing, [],
    `these settings have no declared consumer — wire them, or delete them from the declaration:\n  ${missing.join("\n  ")}`);
});

check("every declared enforcement site still contains its needle", () => {
  const broken = [];
  for (const [field, [file, needle]] of Object.entries(CONSUMERS)) {
    let src;
    try { src = read(file); } catch { broken.push(`${field}: ${file} does not exist`); continue; }
    if (!src.includes(needle)) broken.push(`${field}: '${needle}' no longer in ${file}`);
  }
  assert.deepEqual(broken, [], `enforcement drifted:\n  ${broken.join("\n  ")}`);
});

check("no consumer entry points at a field the declaration dropped", () => {
  const declared = new Set(DECLARED_TYPES.flatMap((t) => getDeclaredFields(t).map((f) => f.path)));
  const orphans = Object.keys(CONSUMERS).filter((p) => !declared.has(p));
  assert.deepEqual(orphans, [], `consumer entries for fields no longer declared:\n  ${orphans.join("\n  ")}`);
});

check("defaults cover every declared field", () => {
  for (const verseType of DECLARED_TYPES) {
    const defaults = buildDefaultsFromDeclaration(verseType);
    const at = (o, p) => p.split(".").reduce((x, k) => (x == null ? undefined : x[k]), o);
    const missing = getDeclaredFields(verseType)
      .filter((f) => f.defaultValue !== null && at(defaults, f.path) === undefined)
      .map((f) => f.path);
    assert.deepEqual(missing, [], `${verseType}: defaults missing for ${missing.join(", ")}`);
  }
});

check("the runtime imports every declaration helper it calls", () => {
  const service = read("backend-logic/verseArch/verseService.js");
  assert.match(
    service,
    /import\s*\{[\s\S]*buildDefaultsFromDeclaration[\s\S]*getVerseSettingsDeclaration[\s\S]*validateVerseSettingsPatch[\s\S]*\}\s*from\s*["']\.\/contracts\/verseSettingsDeclaration\.js["']/,
  );
});

check("the validator refuses everything outside the declaration", () => {
  const rejected = (patch) => validateVerseSettingsPatch("aesthetics", patch).valid === false;
  assert.ok(rejected({ ui: { theme: "neon" } }), "accepted a select value outside its options");
  assert.ok(rejected({ tracker: { showWidget: "yes" } }), "accepted a string for a toggle");
  assert.ok(rejected({ tracker: { secretBackdoor: true } }), "accepted an undeclared field");
  assert.ok(rejected({ admin: { isOwner: true } }), "accepted an undeclared group");
  assert.ok(rejected({ tracker: { refreshIntervalSec: 1 } }), "accepted a numeric value outside its options");
  // The PATCH route once took `z.record(z.string(), z.unknown())` straight into a
  // deep merge. Nested junk must not survive that history.
  assert.ok(rejected({ ui: { theme: { $ne: null } } }), "accepted a nested object where a scalar belongs");
  assert.ok(validateVerseSettingsPatch("aesthetics", { ui: { theme: "light" } }).valid, "rejected a valid patch");
});

check("every select option list is non-empty and its default is one of them", () => {
  const bad = [];
  for (const verseType of DECLARED_TYPES)
    for (const f of getDeclaredFields(verseType)) {
      if (f.kind !== "select") continue;
      const opts = (f.options || []).map((o) => (o && typeof o === "object" ? o.value : o));
      if (!opts.length) { bad.push(`${f.path}: no options`); continue; }
      if (f.defaultValue !== null && !opts.includes(f.defaultValue))
        bad.push(`${f.path}: default ${JSON.stringify(f.defaultValue)} not in [${opts.join(", ")}]`);
    }
  assert.deepEqual(bad, [], bad.join("\n  "));
});

check("the declaration version is a positive integer", () => {
  assert.ok(Number.isInteger(VERSE_SETTINGS_DECLARATION_VERSION) && VERSE_SETTINGS_DECLARATION_VERSION > 0);
});

/**
 * The declaration exists because the same field list was hand-maintained in three
 * places. The desktop block now fetches the served declaration, but BOTH clients
 * still carry a local list — the desktop as a fallback for old payloads, the phone
 * outright. On 2026-08-29 the accent options grew from 5 to 11 in the declaration
 * and the phone kept rendering the old 5, which is that drift returning.
 *
 * Both clients now map over the generated ACCENT_CHOICES. These checks fail if
 * either goes back to a literal list.
 */
const PHONE = "rora-frontend/src/verses/aestheticPhone/AestheticPhoneSettings.jsx";
const DESKTOP = "rora-frontend/src/blocks/features/settingsBlock.jsx";
const GENERATED = "rora-frontend/src/verses/aestheticAccentChoices.js";

check("both clients source accent options from the generated list", () => {
  for (const file of [PHONE, DESKTOP]) {
    const src = read(file);
    // Release 2.2.18 (owner item 12): the phone shows only settings that work on the phone, and the accent styles
    // the desktop Verse surface only, so the phone offers no accent at all. If it ever offers one again, it must
    // come from the generated list.
    if (file === PHONE && !/ui\.accent/.test(src)) continue;
    assert.ok(src.includes("ACCENT_CHOICES"), `${file} does not import the generated accent list`);
    assert.ok(
      !/\{\s*value:\s*"goth-black"|\["goth-black"/.test(src),
      `${file} still hardcodes the deprecated accent values — map ACCENT_CHOICES instead`,
    );
  }
});

check("the declaration offers every generated accent family", () => {
  const generated = [...read(GENERATED).matchAll(/value:\s*"([a-z-]+)"/g)].map((m) => m[1]);
  const declared = getDeclaredFields("aesthetics").find((f) => f.path === "ui.accent")
    .options.map((o) => o.value);
  const missing = generated.filter((v) => !declared.includes(v));
  assert.deepEqual(missing, [], `generated accents absent from the declaration: ${missing.join(", ")}`);
});

check("every deprecated accent value still validates", () => {
  // 19 live rows reference these. Dropping one would strand those members on a
  // value the validator rejects, which shows up as an unsavable settings page.
  for (const legacy of ["pink", "goth-black", "y2k-chrome", "neon-green", "pastel-lilac"])
    assert.ok(
      validateVerseSettingsPatch("aesthetics", { ui: { accent: legacy } }).valid,
      `deprecated accent '${legacy}' no longer validates — existing members would be stranded`,
    );
});

check("every accent value the declaration accepts has a CSS rule", () => {
  const css = read("rora-frontend/src/verse.css");
  const declared = getDeclaredFields("aesthetics").find((f) => f.path === "ui.accent")
    .options.map((o) => o.value);
  const unstyled = declared.filter((v) => !css.includes(`[data-accent="${v}"]`));
  assert.deepEqual(unstyled, [], `accent values with no CSS — they would render unstyled: ${unstyled.join(", ")}`);
});

check("the action kind is declared and validated", () => {
  const { FIELD_KINDS } = fieldKinds;
  assert.ok(FIELD_KINDS.includes("action"), "`action` missing from FIELD_KINDS");
  const V = (v) => validateVerseSettingsPatch("aesthetics", { taste: { resetAt: v } }).valid;
  assert.ok(V(null), "null should clear an action field");
  assert.ok(V("2026-08-29T12:00:00.000Z"), "a valid ISO instant should be accepted");
  assert.ok(!V("yesterday"), "free-form text must not be accepted as a timestamp");
  assert.ok(!V(12345), "a number must not be accepted as a timestamp");
});

check("the dead shortTermFocusRatio is gone", () => {
  // It sat at 0.99 and nothing read it, which made the widget look tunable when
  // the real balance lived in an unconditional cascade. A config value nothing
  // consults is worse than none.
  const cfg = read("backend-logic/verseArch/aestheticTrackerConfig.js");
  assert.ok(!cfg.includes("shortTermFocusRatio"),
    "shortTermFocusRatio is back — if the balance needs a dial, wire tracker.focus instead");
});

check("pausing taste tracking preserves the profile rather than erasing it", () => {
  // A pause that wipes is a destructive button wearing a safe label.
  const src = read("backend-logic/verseArch/verseService.js");
  const i = src.indexOf("tasteTracking === false");
  assert.ok(i > 0, "the pause branch is gone");
  const branch = src.slice(i, i + 400);
  assert.ok(!/delete|DELETE|\.remove\(/.test(branch), "the pause branch deletes something");
});

console.log(`\n${passed}/${passed + failures.length} checks passed`);
if (failures.length) process.exit(1);
