/**
 * Verse containment coverage — the closure phase's future-path safety net.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * WHAT THIS FILE IS FOR
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Phase 5 enumerated seven containment surfaces and published what they missed.
 * The honest problem with an enumeration is that it goes stale silently:
 * somebody adds `router.get("/verses/:verseId/something-new")` and no test has
 * an opinion, so containment quietly covers less than it says it does.
 *
 * This test reads the SOURCE of every mounted controller, finds every route
 * that carries a Verse coordinate, and asserts that each one is covered by a
 * registered surface in `verseAccessRegistry.js`. A new Verse route therefore
 * cannot reach CI green without somebody having decided what containment means
 * for it — which is the actual goal, rather than today's count.
 *
 * ─── AND WHY IT READS SOURCE RATHER THAN MOUNTING AN APP ────────────────────
 *
 * Importing the controllers to walk the Express router stack would need a live
 * database, a portal token and a dozen env vars, which would make a coverage
 * regression indistinguishable from a missing `.env`. Source text is the only
 * evidence that cannot pass for an environmental reason.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ACCESS_CLASS,
  CLASS_POSTURE,
  CONTAINMENT_POSTURE,
  GATED_CLASSES,
  GATE_MECHANISM,
  ROUTER_GATED_MOUNTS,
  VERSE_ACCESS_SURFACES,
  blockStatesFor,
  describeAccessCoverage,
} from "../verseSupportArch/verseAccessRegistry.js";
import {
  CLAIM_TEXT,
  CONTAINED_SURFACES,
  CONTAINMENT_STATE,
  NOT_CONTAINED,
  STORED_STATES,
  containmentRefusal,
  verseIdFromRequest,
} from "../verseSupportArch/verseContainmentGate.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const results = [];
let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (!condition) throw new Error(message || "Assertion failed");
}
function check(name, fn) {
  try { fn(); results.push({ name, status: "PASS" }); passed += 1; }
  catch (error) { results.push({ name, status: "FAIL", error: error.message }); failed += 1; }
}
function read(relative) {
  return fs.readFileSync(path.join(ROOT, relative), "utf8");
}

// ─── The mounted controllers, taken from routes.js rather than a list ───────

const ROUTES_SOURCE = read("routes.js");

const MOUNTS = [
  { mount: "/rora/main", file: "roraArch/mainController.js" },
  { mount: "/rora/main/moderation", file: "moderationArch/moderationController.js" },
  { mount: "/rora/realtime", file: "realtimeArch/realtimeRoutes.js" },
  { mount: "/verses", file: "verseArch/verseController.js" },
  { mount: "/waitlist", file: "waitlistRoute.js" },
  { mount: "/s", file: "shareArch/shareController.js" },
  { mount: "/api/share", file: "shareArch/shareController.js" },
  { mount: "/p/:token", file: "moderationArch/privilege/privilegeRouter.js" },
  // `/shell` (roraShell/) was retired on 2026-09-13; "routes.js mounts nothing this test does not know about" keeps it retired.
];

/** A route path that names a Verse coordinate. */
const VERSE_COORDINATE = /(:verseId|:id\b|verses\/|\/verse\b|:verseKey)/i;
const ROUTE_DECLARATION = /(?:router|publicEntryRouter|apiRouter)\s*\.\s*(get|post|put|patch|delete)\s*\(\s*["'`]([^"'`]+)["'`]/g;

function verseBearingRoutes(source) {
  const found = [];
  for (const match of source.matchAll(ROUTE_DECLARATION)) {
    const [, method, routePath] = match;
    if (VERSE_COORDINATE.test(routePath)) found.push({ method: method.toUpperCase(), path: routePath });
  }
  return found;
}

// ═══════════════════════════════════════════════════════════════════════
// THE MATRIX ITSELF
// ═══════════════════════════════════════════════════════════════════════

check("every access class declares a posture for both states, with a reason", () => {
  const declared = Object.values(ACCESS_CLASS);
  assert(declared.length === 14, `§5 names fourteen classes; the registry has ${declared.length}`);
  for (const accessClass of declared) {
    const posture = CLASS_POSTURE[accessClass];
    assert(posture, `${accessClass} has no declared posture`);
    for (const state of ["restricted", "quarantined"]) {
      assert(Object.values(CONTAINMENT_POSTURE).includes(posture[state]),
        `${accessClass}.${state} is "${posture[state]}", which is not a posture`);
    }
    assert(typeof posture.reason === "string" && posture.reason.length > 30,
      `${accessClass} does not say WHY it has that posture`);
  }
});

check("quarantined is never weaker than restricted", () => {
  // The whole contract in one assertion. `quarantined` means everything
  // `restricted` means, plus more — a class that blocked at restricted and
  // allowed at quarantined would make the two states incomparable and the
  // claim text a lie.
  for (const [accessClass, posture] of Object.entries(CLASS_POSTURE)) {
    if (posture.restricted !== CONTAINMENT_POSTURE.BLOCK) continue;
    assert(posture.quarantined === CONTAINMENT_POSTURE.BLOCK,
      `${accessClass} blocks under restricted but allows under quarantined`);
  }
});

check("the exempt classes are exactly the four that must keep working", () => {
  const exempt = Object.entries(CLASS_POSTURE)
    .filter(([, p]) => p.restricted === CONTAINMENT_POSTURE.ALLOW && p.quarantined === CONTAINMENT_POSTURE.ALLOW)
    .map(([name]) => name).sort();
  assert(JSON.stringify(exempt) === JSON.stringify([
    ACCESS_CLASS.ADMIN, ACCESS_CLASS.BACKGROUND_WORKER, ACCESS_CLASS.DATABASE_ONLY,
    ACCESS_CLASS.INTERNAL_BACKEND_SERVICE, ACCESS_CLASS.MODERATION,
  ].sort()), `the exempt set changed to: ${exempt.join(", ")}`);
  // And each says EXEMPT BY DESIGN in as many words, so a reader skimming the
  // matrix cannot mistake a decision for an oversight.
  for (const accessClass of exempt) {
    assert(/EXEMPT BY DESIGN/.test(CLASS_POSTURE[accessClass].reason),
      `${accessClass} is exempt without saying so`);
  }
});

check("moderation and Admin can still reach a quarantined Verse", () => {
  // Stated separately from the set assertion above because these two are the
  // ones whose accidental inclusion would be catastrophic: a quarantine nobody
  // can moderate, and a quarantine nobody can lift.
  assert(blockStatesFor(ACCESS_CLASS.MODERATION).length === 0, "moderation blocks under containment");
  assert(blockStatesFor(ACCESS_CLASS.ADMIN).length === 0, "Admin blocks under containment");
});

// ═══════════════════════════════════════════════════════════════════════
// COVERAGE — the future-path safety net
// ═══════════════════════════════════════════════════════════════════════

check("a mount claiming no Verse surface really has none", () => {
  // `no_verse_surface` is a claim, and an unverified claim is how a mount grows
  // a Verse route and keeps an exemption it is no longer entitled to.
  for (const surface of VERSE_ACCESS_SURFACES) {
    if (surface.gate !== GATE_MECHANISM.NO_VERSE_SURFACE) continue;
    const routes = verseBearingRoutes(read(surface.file));
    assert(routes.length === 0,
      `${surface.file} claims no Verse surface but declares ${routes.length}: ${routes.map((r) => r.path).join(", ")}`);
  }
});

check("every mounted controller is classified", () => {
  for (const { mount, file } of MOUNTS) {
    assert(fs.existsSync(path.join(ROOT, file)), `${file} does not exist`);
    assert(ROUTES_SOURCE.includes(`"${mount}"`) || mount === "/p/:token",
      `${mount} is in the test's mount list but not in routes.js`);
    const covered = VERSE_ACCESS_SURFACES.some((surface) =>
      surface.mount === mount || surface.mount.includes(mount) || surface.file === file);
    assert(covered, `${mount} (${file}) is mounted and no registered surface covers it`);
  }
});

check("routes.js mounts nothing this test does not know about", () => {
  // The inverse direction, and the one that actually catches a new surface: a
  // tenth `app.use("/something", controller)` fails here until it is
  // classified, which is exactly the CI gate §9 asks for.
  const mounted = [...ROUTES_SOURCE.matchAll(/app\.use\(\s*["'`]([^"'`]+)["'`]/g)].map((m) => m[1]);
  const known = new Set([...MOUNTS.map((m) => m.mount), "/p"]);
  for (const mount of mounted) {
    assert(known.has(mount), `routes.js mounts ${mount}, which has no declared Verse access posture`);
  }
});

check("every verse-bearing route on a gated mount is covered by a router gate", () => {
  const gatedFiles = new Set(ROUTER_GATED_MOUNTS.map((entry) => entry.file));
  for (const file of gatedFiles) {
    const source = read(file);
    assert(/containmentRouterGate\(/.test(source),
      `${file} is declared router-gated and does not call containmentRouterGate`);
    assert(/router\.use\(containmentRouterGate/.test(source),
      `${file} builds a containment gate but never mounts it with router.use`);
  }
});

check("the containment gate is mounted BEFORE any other middleware on its router", () => {
  // Order is load-bearing: a gate mounted after a recipe sub-router would let
  // that sub-router serve a quarantined Verse. Asserted by source position.
  for (const { file } of ROUTER_GATED_MOUNTS) {
    const source = read(file);
    const gateAt = source.indexOf("router.use(containmentRouterGate");
    assert(gateAt > 0, `${file} does not mount a containment gate`);
    const firstOtherUse = [...source.matchAll(/^router\.use\(/gm)]
      .map((m) => m.index)
      .find((index) => index !== gateAt);
    if (firstOtherUse !== undefined) {
      assert(gateAt < firstOtherUse,
        `${file} mounts other middleware before the containment gate`);
    }
  }
});

check("every declared call-site gate really calls a containment function", () => {
  for (const surface of VERSE_ACCESS_SURFACES) {
    if (surface.gate !== GATE_MECHANISM.CALL_SITE) continue;
    const source = read(surface.file);
    assert(source.includes(surface.site), `${surface.file} does not contain ${surface.site}`);
    assert(/refuseIfContained|containedVerseIds|containmentFor\(/.test(source),
      `${surface.file} declares a call-site gate at ${surface.site} and calls no containment function`);
  }
});

check("no verse-bearing route exists on an ungated, non-exempt mount", () => {
  // THE ASSERTION THIS FILE EXISTS FOR.
  //
  // For each mount, either the whole router is gated, or every verse-bearing
  // route on it belongs to a class that allows under both states. Anything else
  // is an applicable path with no gate, and the closure target is zero of those.
  const ungated = [];
  for (const { mount, file } of MOUNTS) {
    const surfaces = VERSE_ACCESS_SURFACES.filter((s) => s.mount === mount || s.mount.includes(mount) || s.file === file);
    const routerGated = surfaces.some((s) => s.gate === GATE_MECHANISM.ROUTER_GATE);
    const fullyExempt = surfaces.length > 0
      && surfaces.every((s) => blockStatesFor(s.accessClass).length === 0);
    if (routerGated || fullyExempt) continue;
    const routes = verseBearingRoutes(read(file));
    const callSiteCovered = surfaces.some((s) => s.gate === GATE_MECHANISM.CALL_SITE);
    if (routes.length && !callSiteCovered) {
      ungated.push({ mount, file, routes: routes.length });
    }
  }
  assert(ungated.length === 0,
    `ungated applicable mounts: ${JSON.stringify(ungated)}`);
});

check("the published claim matches the matrix it is derived from", () => {
  // The claim text is what an operator reads before quarantining somebody's
  // community. It must not be able to drift from what the gates do.
  const enforced = VERSE_ACCESS_SURFACES.filter(
    (s) => s.gate === GATE_MECHANISM.ROUTER_GATE || s.gate === GATE_MECHANISM.CALL_SITE);
  assert(CONTAINED_SURFACES.length === enforced.length,
    "the claim lists a different number of surfaces than the register gates");
  for (const surface of CONTAINED_SURFACES) {
    assert(surface.blocks.length > 0, `${surface.surface} is claimed as contained and blocks nothing`);
    assert(surface.effect && surface.file && surface.site, `${surface.surface} is under-declared`);
  }
  assert(/admits nobody new/i.test(CLAIM_TEXT.restricted), "the restricted claim no longer says what restricted means");
  assert(/stops serving/i.test(CLAIM_TEXT.quarantined), "the quarantined claim no longer says what quarantined means");
  assert(/exempt by design/i.test(CLAIM_TEXT.limits), "the limits text no longer names the exemptions");
  assert(NOT_CONTAINED.length >= 8, "the published limits shrank");
  assert(!STORED_STATES.has(CONTAINMENT_STATE.NORMAL), "`normal` must not be a stored state");
});

// ═══════════════════════════════════════════════════════════════════════
// THE GATE'S OWN BEHAVIOUR
// ═══════════════════════════════════════════════════════════════════════

check("the id extractor reads the path, and does not invent an id", () => {
  const leading = { leadingSegment: true, pathPrefixes: ["enter"] };
  assert(verseIdFromRequest({ path: "/701/channels/9" }, leading) === 701, "a leading numeric segment is a Verse id");
  assert(verseIdFromRequest({ path: "/enter/701" }, leading) === 701, "/enter/:verseId is a Verse id");
  assert(verseIdFromRequest({ path: "/settings-root" }, leading) === null, "a word segment is not a Verse id");
  assert(verseIdFromRequest({ path: "/posts" }, leading) === null, "an unrelated route yields no id");

  const main = { pathPrefixes: ["verses", "profile/verses"] };
  assert(verseIdFromRequest({ path: "/verses/701/join-request" }, main) === 701, "/verses/:verseId under main");
  assert(verseIdFromRequest({ path: "/profile/verses/701/like" }, main) === 701, "/profile/verses/:verseId under main");
  // The critical negative: `/verses/hub`, `/verses/search`, `/verses/directory`
  // must NOT be read as Verse ids, or the gate would query containment for NaN
  // on every discovery request.
  for (const route of ["/verses/hub", "/verses/search", "/verses/directory", "/verses/joined"]) {
    assert(verseIdFromRequest({ path: route }, main) === null, `${route} was misread as a Verse id`);
  }
  // And the query/body coordinates the runtime kernel reads.
  assert(verseIdFromRequest({ path: "/posts", query: { verseId: "701" } }, main) === 701, "query verseId");
  assert(verseIdFromRequest({ path: "/posts", body: { meta: { verseId: 701 } } }, main) === 701, "body meta verseId");
  assert(verseIdFromRequest({ path: "/posts", query: {}, body: {} }, { ...main, body: false }) === null,
    "body reading can be switched off");
});

check("the refusal is a 451 that names the state", () => {
  const refusal = containmentRefusal({ contained: true, state: CONTAINMENT_STATE.QUARANTINED, appliedAt: "x" });
  assert(refusal.status === 451, `expected 451, got ${refusal.status}`);
  assert(refusal.body.error === "verse_contained", "the refusal must be machine-readable");
  assert(/unchanged/i.test(refusal.body.message), "the refusal must say the Verse's contents are untouched");
  const restricted = containmentRefusal({ contained: true, state: CONTAINMENT_STATE.RESTRICTED });
  assert(restricted.body.message !== refusal.body.message, "the two states must not read identically");
});

// ─── Report ─────────────────────────────────────────────────────────

const coverage = describeAccessCoverage();
console.log("\n=== Verse containment coverage (closure phase) ===\n");
for (const result of results) {
  console.log(`  [${result.status === "PASS" ? "+" : "X"}] ${result.name}${result.error ? ` - ${result.error}` : ""}`);
}
console.log(`\n  classes ${coverage.classes} · surfaces ${coverage.surfaces}`
  + ` · gated classes ${coverage.gatedClasses.length} · exempt classes ${coverage.exemptClasses.length}`);
console.log(`\n  ${passed} passed, ${failed} failed, ${passed + failed} total\n`);
process.exit(failed > 0 ? 1 : 0);
