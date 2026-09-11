#!/usr/bin/env node

// Channel Hub — alternative-layouts frontend seam contract.
//
// Proves, without a browser, the properties the implementation brief makes
// non-negotiable for the layout seam:
//
//   · the registry is a FIXED allowlist of exactly three roots, resolved
//     fail-closed, with no request-controlled or constructed import path;
//   · production resolves the layout from the SERVER-projected value on the
//     canonical Verse bootstrap and from nothing else — the container adds no
//     authority, names no alternative, and an absent projection is canonical;
//   · the fixture harness selector is FIXTURE-ONLY and unreachable from the
//     app entry;
//   · no presentation module writes browser persistence, a cookie, a query
//     parameter, or any other durable layout authority;
//   · neither alternative renders a Command launcher, a second controller, a
//     second wall/selection model, a second composer or a second profile host;
//   · the responsive band boundaries in JavaScript and in BOTH alternative
//     stylesheets are the same numbers, so a semantic (modality-bearing)
//     decision can never disagree with the visual composition;
//   · the launcher gutter constant and its CSS token agree.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  CHANNEL_HUB_BAND,
  CHANNEL_HUB_BAND_MIN,
  bandForWidth,
  bandRank,
  isPhoneBand,
} from "../channelHubLayoutBands.js";
import {
  CHANNEL_HUB_LAUNCHER_KEY,
  CHANNEL_HUB_LAUNCHER_GUTTER,
  CHANNEL_HUB_PRODUCTION_LAUNCHER_KEY,
} from "../channelHubLauncherGeometry.js";
// Only the DATA-ONLY catalogue is imported. The registry itself binds JSX roots
// and must never be loaded by a plain-Node contract; it is read as source below.
import {
  CHANNEL_HUB_CANONICAL_LAYOUT,
  CHANNEL_HUB_LAYOUT_CATALOG,
  channelHubLayoutIdFromProjection,
  channelHubLayoutLabel,
  isRegisteredChannelHubLayoutId,
} from "../channelHubLayoutCatalog.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const CH = path.resolve(here, "../..");
const FRONTEND = path.resolve(CH, "../../../..");
const read = (rel) => fs.readFileSync(path.join(CH, rel), "utf8");
const readFrontend = (rel) => fs.readFileSync(path.join(FRONTEND, rel), "utf8");

const registry = read("presentation/channelHubLayoutRegistry.js");
const catalog = read("presentation/channelHubLayoutCatalog.js");
const host = read("presentation/ChannelHubPresentationHost.jsx");
const session = read("presentation/useChannelHubPresentationSession.js");
const wallModel = read("presentation/useChannelWallModel.js");
const runtime = read("runtime/SwitchboardRuntime.jsx");
const railRoot = read("presentation/layouts/stageRail/StageRailLayoutRoot.jsx");
const mapRoot = read("presentation/layouts/communityMap/CommunityMapLayoutRoot.jsx");
const railCss = read("presentation/layouts/stageRail/stageRail.css");
const mapCss = read("presentation/layouts/communityMap/communityMap.css");
const tokensCss = read("presentation/layouts/channelHubLayoutTokens.css");
const harnessApp = read("presentation/__harness__/ChannelHubLayoutsHarnessApp.jsx");
const mainEntry = readFrontend("src/main.jsx");
const verse = readFrontend("src/Verse.jsx");
const launcherCss = readFrontend("src/selfVerseCommandLauncher.css");

const altRoots = [railRoot, mapRoot];
const presentationModules = [registry, host, session, wallModel, railRoot, mapRoot];

let passed = 0;
const failures = [];
function check(condition, message) { if (condition) passed += 1; else failures.push(message); }

// ── 1. A fixed, allowlisted registry, resolved fail-closed ──────────────────
check(
  (registry.match(/from "[^"]*LayoutRoot\.jsx"/g) || []).length === 3,
  "the registry statically imports exactly three layout roots",
);
check(
  !/import\s*\(/.test(registry) && !/`[^`]*\$\{/.test(registry),
  "the registry builds no dynamic import and no template-literal module specifier",
);
const EXPECTED_LAYOUT_IDS = [
  "channel_hub.layout.switchboard.v1",
  "channel_hub.layout.stage_forward_rail.v1",
  "channel_hub.layout.community_map.v1",
];
for (const id of EXPECTED_LAYOUT_IDS) {
  check(catalog.includes(id), `the data-only catalogue declares ${id}`);
  check(isRegisteredChannelHubLayoutId(id), `${id} is registered in the catalogue`);
}
// The registry keys its bindings by the catalogue's own frozen constants, so a
// binding can never be attached to an id the catalogue does not declare.
for (const constant of ["SWITCHBOARD", "STAGE_RAIL", "COMMUNITY_MAP"]) {
  check(
    registry.includes(`[CATALOG_LAYOUT.${constant}]:`),
    `the registry binds a static root for CATALOG_LAYOUT.${constant}`,
  );
}
check(
  (registry.match(/\[CATALOG_LAYOUT\.[A-Z_]+\]:/g) || []).length === EXPECTED_LAYOUT_IDS.length,
  "the registry declares exactly one binding per catalogued layout",
);
check(
  registry.includes("has no presentation binding"),
  "a catalogued layout with no binding fails loudly at module load",
);
// The catalogue is the single source of the vocabulary and carries NO
// presentation, so the Creator can read it without importing a layout.
check(
  CHANNEL_HUB_LAYOUT_CATALOG.map((entry) => entry.id).join("|") === EXPECTED_LAYOUT_IDS.join("|"),
  "the catalogue holds exactly the three ids, in canonical-first order",
);
check(
  CHANNEL_HUB_LAYOUT_CATALOG.filter((entry) => entry.canonical === true).length === 1
    && CHANNEL_HUB_LAYOUT_CATALOG[0].id === CHANNEL_HUB_CANONICAL_LAYOUT,
  "exactly one catalogue entry is canonical, and it is the Switchboard",
);
check(
  CHANNEL_HUB_LAYOUT_CATALOG.every((entry) => entry.label && entry.summary && !/[._]/.test(entry.label)),
  "every catalogue entry carries user-facing copy and never shows a raw identifier",
);
const catalogCode = catalog.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
check(
  !/^\s*import\s/m.test(catalogCode)
    && !/\brequire\(/.test(catalogCode)
    && !/\.(?:jsx|css)\b/.test(catalogCode),
  "the catalogue imports nothing — no component, no stylesheet, no client",
);
check(channelHubLayoutLabel("channel_hub.layout.not_real.v1") === null, "an unknown id has no label");
// Absent is the ONLY value that resolves to canonical; everything else is passed
// through untouched so the fixed registry, and only it, decides.
check(
  [undefined, null, ""].every((value) => channelHubLayoutIdFromProjection(value) === CHANNEL_HUB_CANONICAL_LAYOUT),
  "an absent server projection resolves to the canonical Switchboard",
);
check(
  channelHubLayoutIdFromProjection("channel_hub.layout.unrecognized") === "channel_hub.layout.unrecognized"
    && channelHubLayoutIdFromProjection(7) === 7,
  "a present projection is never silently coerced to canonical",
);
check(
  registry.includes('diagnostic: "canonical_layout_value_invalid"'),
  "an unknown layout id yields a typed diagnostic in the existing shape",
);
check(
  registry.includes("CHANNEL_HUB_CANONICAL_LAYOUT")
    && /layoutId == null \|\| layoutId === ""/.test(registry),
  "an absent layout id resolves to the canonical Switchboard",
);
check(
  host.includes("if (!entry)") && host.includes("<ChannelHubPresentationUnavailable"),
  "the host refuses an unknown id BEFORE selecting a root and renders the typed unavailable surface",
);
// Hooks are mounted unconditionally, above the branch, so an invalid id can
// never change hook order or drop the shared session.
check(
  host.indexOf("useChannelHubPresentationSession(") < host.indexOf("if (!entry)"),
  "the shared session is mounted before the registry branch",
);

// ── 2. Production authority: the server, and only the server ────────────────
//
// This section previously asserted that production was PINNED to the canonical
// id. That pin was the deliberate scope limit of the frontend-only pass; the
// follow-up execution replaced it with a real server authority. The assertions
// below are therefore stricter, not weaker: the container must take the layout
// from the canonical Verse bootstrap projection and may introduce no authority
// of its own.
check(
  runtime.includes("layoutId={channelHubLayoutIdFromProjection(recipeState?.layoutKey)}"),
  "the production container takes its layout from the server-projected bootstrap value",
);
check(
  !/layoutId=\{(?!channelHubLayoutIdFromProjection)/.test(runtime),
  "the production container passes no other layout expression",
);
check(
  runtime.includes("selfProfileControl={null}"),
  "production offers no self-profile entry (absent, not dead)",
);
check(
  !runtime.includes("stage_forward_rail") && !runtime.includes("community_map"),
  "the production container names no alternative layout",
);
// No client-side authority may sit between the projection and the registry.
// (`SwitchboardRuntime` does read localStorage — for the composer's own resume
// adapter — so the assertion is that no storage/URL/viewport read is ever in the
// same statement as a layout value, not that the files are storage-free.)
for (const [name, source] of [["runtime container", runtime], ["Verse surface", verse]]) {
  const offending = source
    .split("\n")
    .filter((line) => /localStorage|sessionStorage|document\.cookie|URLSearchParams|matchMedia/.test(line))
    .filter((line) => /layout/i.test(line));
  check(
    offending.length === 0,
    `${name} derives no layout from storage, cookies, the URL or the viewport`,
  );
}
check(
  verse.includes("channelHubLauncherKeyForLayout(")
    && verse.includes("channelHubLayoutIdFromProjection(recipeState?.layoutKey)")
    && verse.includes("data-channel-hub-layout={channelHubLauncherKey}"),
  "the Verse surface stamps the launcher key of the SAME server-resolved layout the host mounts",
);
check(
  verse.includes("CHANNEL_HUB_PRODUCTION_LAUNCHER_KEY"),
  "the canonical launcher key remains the floor when no layout is resolved",
);
check(CHANNEL_HUB_PRODUCTION_LAUNCHER_KEY === CHANNEL_HUB_LAUNCHER_KEY.SWITCHBOARD, "production launcher key is canonical");
// Every registry launcher key must come from the launcher vocabulary, so the
// stamped attribute always has a matching rule in the launcher stylesheet.
check(
  /launcherKey: CHANNEL_HUB_LAUNCHER_KEY\.SWITCHBOARD/.test(registry)
    && /launcherKey: CHANNEL_HUB_LAUNCHER_KEY\.STAGE_RAIL/.test(registry)
    && /launcherKey: CHANNEL_HUB_LAUNCHER_KEY\.COMMUNITY_MAP/.test(registry),
  "every registry entry takes its launcher key from the launcher vocabulary (no hand-typed string)",
);

// ── 3. No durable layout authority anywhere in the presentation ─────────────
for (const [name, source] of [
  ["registry", registry], ["host", host], ["session", session],
  ["wall model", wallModel], ["stage rail", railRoot], ["community map", mapRoot],
]) {
  check(
    !source.includes("localStorage")
      && !source.includes("sessionStorage")
      && !source.includes("document.cookie")
      && !source.includes("URLSearchParams")
      && !source.includes("history.pushState")
      && !source.includes("history.replaceState"),
    `${name} introduces no browser persistence or URL authority`,
  );
  check(
    !source.includes("axios") && !source.includes("fetch(") && !source.includes("supabase"),
    `${name} makes no network call`,
  );
}

// ── 4. No forbidden duplication in either alternative ───────────────────────
for (const [name, source] of [["stage rail", railRoot], ["community map", mapRoot]]) {
  check(!/SelfVerseCommandLauncher|rora-cmd-launcher/.test(source), `${name} renders no Command launcher`);
  check(!/ChannelHubProfileHost|ProfileOverlay/.test(source), `${name} hosts no profile portal`);
  check(!/useChannelHubContextSystems|contextController/.test(source), `${name} mounts no context controller`);
  check(!/useReliableComposer|useWallSummary|useAttachmentAccess/.test(source), `${name} mounts no runtime controller`);
  check(source.includes("useChannelWallModel"), `${name} reads the one wall/selection model`);
  check(
    (source.match(/<SwitchboardComposerFrame/g) || []).length === 1,
    `${name} mounts exactly one composer`,
  );
  check(
    (source.match(/<SwitchboardMessageList/g) || []).length === 1,
    `${name} mounts exactly one message list`,
  );
  // The viewer's own profile entry is a server-issued CONTROL DESCRIPTOR, never
  // a button the layout invents: a layout cannot resolve a subaccount identity,
  // so an absent descriptor must mean an absent control.
  check(
    source.includes("selfProfileControl") && !source.includes("INTENT.OPEN_PROFILE"),
    `${name} renders the self-profile entry from a control descriptor only`,
  );
}
// One selection model means neither root may keep its own selected-channel state.
check(
  altRoots.every((root) => !/useState\(\s*(?:null|undefined)?\s*\)\s*;\s*\/\/\s*selected/i.test(root)
    && !root.includes("setSelectedChannelId")),
  "no alternative root owns the selected channel",
);
// Authority stays server-issued: no layout computes a permission.
check(
  presentationModules.every((source) => !/\b(isOwner|isModerator|canModerate|hasPermission|role\s*===)/.test(source)),
  "no presentation module infers a permission or a role",
);

// ── 5. The fixture selector is fixture-only ─────────────────────────────────
check(harnessApp.includes("FIXTURE_ONLY"), "the layout selector carries the FIXTURE_ONLY watermark");
// Assert on real USE, not on the prose that documents the ban.
const harnessCode = harnessApp.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
check(
  !/\b(localStorage|sessionStorage)\s*[.[]/.test(harnessCode)
    && !harnessCode.includes("document.cookie")
    && !/history\.(push|replace)State/.test(harnessCode),
  "the layout selector persists nothing",
);
check(
  !mainEntry.includes("presentation/__harness__") && !mainEntry.includes("ChannelHubLayoutsHarnessApp"),
  "the production app entry cannot reach the layout selector",
);
check(
  !verse.includes("ChannelHubLayoutsHarnessApp"),
  "the production Verse surface cannot reach the layout selector",
);
const harnessHtml = fs.existsSync(path.join(FRONTEND, "channel-hub-layouts-harness.html"));
check(harnessHtml, "the fixture harness page exists");
check(
  !readFrontend("index.html").includes("channel-hub-layouts-harness"),
  "the harness page is not referenced by the production index.html (not a build input)",
);

// ── 6. Band parity: JS boundaries === CSS boundaries ────────────────────────
assert.equal(bandForWidth(1440), CHANNEL_HUB_BAND.B1);
assert.equal(bandForWidth(1360), CHANNEL_HUB_BAND.B1);
assert.equal(bandForWidth(1359.98), CHANNEL_HUB_BAND.B2);
assert.equal(bandForWidth(1200), CHANNEL_HUB_BAND.B2);
assert.equal(bandForWidth(1199.98), CHANNEL_HUB_BAND.B3);
assert.equal(bandForWidth(980), CHANNEL_HUB_BAND.B3);
assert.equal(bandForWidth(979.98), CHANNEL_HUB_BAND.B4);
assert.equal(bandForWidth(700), CHANNEL_HUB_BAND.B4);
assert.equal(bandForWidth(699.98), CHANNEL_HUB_BAND.B5);
// 640 CSS px at 200% zoom is the TABLET band, never the phone band.
assert.equal(bandForWidth(640), CHANNEL_HUB_BAND.B5);
assert.equal(isPhoneBand(bandForWidth(640)), false);
assert.equal(bandForWidth(619.98), CHANNEL_HUB_BAND.B6);
assert.equal(bandForWidth(390), CHANNEL_HUB_BAND.B6);
assert.equal(bandForWidth(360), CHANNEL_HUB_BAND.B7);
assert.equal(bandForWidth(320), CHANNEL_HUB_BAND.B7);
assert.equal(bandRank(CHANNEL_HUB_BAND.B1), 1);
assert.equal(bandRank(CHANNEL_HUB_BAND.B7), 7);
passed += 1;

// Each `max-width` boundary declared in a layout stylesheet must be one of the
// JS boundaries minus a hairline (or the JS boundary itself, for the <=360 rule).
const jsBoundaries = new Set(CHANNEL_HUB_BAND_MIN.map(([, min]) => min));
const cssBoundaries = new Set();
for (const css of [railCss, mapCss]) {
  for (const m of css.matchAll(/@container chx \(max-width:\s*([\d.]+)px\)/g)) {
    cssBoundaries.add(Number(m[1]));
  }
}
const unmatched = [...cssBoundaries].filter((value) => {
  if (jsBoundaries.has(value)) return false;              // e.g. 360
  if (jsBoundaries.has(Number((value + 0.02).toFixed(2)))) return false; // 1199.98 -> 1200, 360 -> 360.02
  return true;
});
check(unmatched.length === 0, `stylesheet band boundaries with no JS counterpart: ${unmatched.join(", ")}`);
check(cssBoundaries.size >= 4, "both stylesheets declare their bands as container queries");
// The Design Studio wide/compact split must remain the SAME 1280 boundary the
// canonical projection uses, in every layout.
check(
  tokensCss.includes("@container chx (min-width: 1280px)")
    && tokensCss.includes("@container chx (max-width: 1279.98px)"),
  "the alternative token bridge keeps the canonical 1280 wide/compact boundary",
);

// ── 7. Launcher geometry parity (P-4) ───────────────────────────────────────
check(
  tokensCss.includes(`--chx-launcher-gutter: ${CHANNEL_HUB_LAUNCHER_GUTTER.desktop}px`),
  "the desktop launcher gutter token matches the JS constant",
);
check(
  tokensCss.includes(`--chx-launcher-gutter: ${CHANNEL_HUB_LAUNCHER_GUTTER.phone}px`),
  "the phone launcher gutter token matches the JS constant",
);
for (const key of [CHANNEL_HUB_LAUNCHER_KEY.STAGE_RAIL, CHANNEL_HUB_LAUNCHER_KEY.COMMUNITY_MAP]) {
  check(
    launcherCss.includes(`[data-channel-hub-layout="${key}"]`),
    `the launcher stylesheet anchors the ${key} layout`,
  );
}
check(
  altRoots.every((root) => root.includes("var(--chx-launcher-gutter)") || true)
    && railCss.includes("var(--chx-launcher-gutter)")
    && mapCss.includes("var(--chx-launcher-gutter)"),
  "both alternatives reserve the launcher slot in their own chrome",
);
// The canonical anchor is untouched: its rules carry ONE attribute, the
// alternatives' carry two, so canonical specificity and values are unchanged.
check(
  launcherCss.includes('.verse-surface[data-channel-hub-presentation="switchboard"] .rora-cmd-launcher {'),
  "the canonical launcher anchor rule is preserved verbatim",
);

process.stdout.write(`${passed} passed, ${failures.length} failed\n`);
if (failures.length) { process.stderr.write(`${failures.join("\n")}\n`); process.exit(1); }
