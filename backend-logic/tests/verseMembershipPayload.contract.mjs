#!/usr/bin/env node
// Verse Membership Payload — the contract.
//
//   node tests/verseMembershipPayload.contract.mjs
//
// The load-bearing assertion in this file is the CONTROL RULE:
//
//   The Overview can change YOUR RELATIONSHIP to a Verse, and can TELL you what
//   the Verse needs from you. It cannot change the Verse.
//
// A rule written only in a comment is a rule the next person adding "just one
// more button" will not read. The checks below make it fail a test instead.
//
// Pure. No network, no DB, no browser.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  ATTENTION,
  CONTROL,
  CONTROL_KEYS,
  MEMBERSHIP_PAYLOAD_VERSION,
  isKnownRecipe,
  resolveAttention,
  resolveControls,
  resolveRecipeProfile,
  roleAtLeast,
  unavailablePayload,
} from "../roraArch/contracts/verseMembershipPayload.js";
import { buildMembershipPayload } from "../roraArch/services/verseMembershipPayloadService.js";
import {
  resolveHeroFromParts,
  resolvePaletteFromParts,
  resolveVerseHeroImages,
} from "../verseArch/shared/verseHeroImage.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const FRONTEND = resolve(HERE, "../../rora-frontend/src");
const read = (rel) => readFileSync(resolve(FRONTEND, rel), "utf8");

let passed = 0;
const failures = [];
function check(label, fn) {
  try { fn(); passed += 1; }
  catch (error) { failures.push(`${label} — ${error.message}`); }
}

const emptyCounters = {
  members: new Map(), rooms: new Map(), channels: new Map(),
  posts: new Map(), reports: new Map(), accessRequests: new Map(),
};

function countersWith(verseId, values) {
  const c = {
    members: new Map(), rooms: new Map(), channels: new Map(),
    posts: new Map(), reports: new Map(), accessRequests: new Map(),
  };
  for (const [k, v] of Object.entries(values)) c[k].set(verseId, v);
  return c;
}

const verse = (over = {}) => ({
  verse_id: 900,
  slug: "test-verse",
  template_key: "chat_community",
  is_predefined: false,
  status: "active",
  builder_config: { name: "Test Verse", tagline: "A place" },
  recipeKey: "channel_hub",
  compiledName: "Test Verse",
  heroUi: null,
  ...over,
});

// ── THE CONTROL RULE ────────────────────────────────────────────────────────

check("no control in the vocabulary claims to change the Verse", () => {
  for (const entry of Object.values(CONTROL)) {
    assert.notEqual(
      entry.changesVerse, true,
      `control "${entry.key}" claims to change the Verse; the Overview may not`,
    );
  }
});

check("the control vocabulary is CLOSED and contains nothing verse-mutating", () => {
  // Named explicitly. If one of these ever appears as a control key, the rule
  // has been broken and the reviewer gets told which line did it.
  const FORBIDDEN = [
    "approve", "deny", "resolve", "dismiss", "escalate", "ban", "kick",
    "assign-role", "edit-room", "edit-channel", "design", "delete", "archive",
    "moderate", "remove-member",
  ];
  for (const key of CONTROL_KEYS) {
    for (const bad of FORBIDDEN) {
      assert.ok(
        !key.includes(bad),
        `control "${key}" reads as a Verse mutation ("${bad}"). Acting on it needs context the card cannot show — make it an attention row instead.`,
      );
    }
  }
});

check("every attention row is read-only: it declares a section, never an action", () => {
  for (const entry of Object.values(ATTENTION)) {
    assert.ok(entry.section, `attention "${entry.key}" names no section to open`);
    assert.equal(entry.action, undefined, `attention "${entry.key}" carries an action; it must only navigate`);
  }
});

check("the widget renders attention rows as navigation, never as a mutation", () => {
  const widget = read("main/components/renderers/VerseMembershipWidget.jsx");
  assert.ok(widget.includes("onOpen?.(row)"), "the attention row does something other than open");
  assert.ok(widget.includes("Open in Verse"), "the attention row does not say where it goes");
  for (const bad of ["axios.post", "axios.patch", "axios.delete"]) {
    assert.ok(!widget.includes(bad), `the widget performs ${bad} — it must hand every write to its caller`);
  }
});

// ── Role gating ─────────────────────────────────────────────────────────────

check("roleAtLeast ranks owner > mod > member and refuses unknowns", () => {
  assert.equal(roleAtLeast("owner", "mod"), true);
  assert.equal(roleAtLeast("mod", "owner"), false);
  assert.equal(roleAtLeast("member", "member"), true);
  assert.equal(roleAtLeast("", "member"), false);
  assert.equal(roleAtLeast("wizard", "member"), false, "an unknown role must not satisfy anything");
});

check("an owner is not offered leave or dormancy; the backend would refuse both", () => {
  const keys = resolveControls({ role: "owner" }).map((c) => c.key);
  assert.ok(!keys.includes("leave"), "owners cannot leave their own Verse (VERSE_OWNER_CANNOT_LEAVE)");
  assert.ok(!keys.includes("deactivate"), "owners cannot go dormant in their own Verse");
  assert.ok(keys.includes("invite"), "an owner should get the one owner action that needs no context");
});

check("a member gets leave and dormancy, and no invite", () => {
  const keys = resolveControls({ role: "member" }).map((c) => c.key);
  assert.ok(keys.includes("leave"));
  assert.ok(keys.includes("deactivate"));
  assert.ok(!keys.includes("invite"));
});

check("a predefined Verse offers neither invite nor leave", () => {
  const owner = resolveControls({ role: "owner", isPredefined: true }).map((c) => c.key);
  const member = resolveControls({ role: "member", isPredefined: true }).map((c) => c.key);
  assert.ok(!owner.includes("invite"), "a founder Verse has no invite plane");
  assert.ok(!member.includes("leave"), "a founder Verse has no leave path");
});

check("a dormant member is offered Reactivate and NOT Enter", () => {
  const keys = resolveControls({ role: "member", standing: "dormant" }).map((c) => c.key);
  assert.ok(keys.includes("reactivate"));
  assert.ok(!keys.includes("enter"), "offering Enter to someone the Verse will not admit is a lie the card can check");
  assert.ok(!keys.includes("deactivate"), "already dormant");
});

check("mute toggles to unmute and never offers both", () => {
  const off = resolveControls({ role: "member", muted: false }).map((c) => c.key);
  const on = resolveControls({ role: "member", muted: true }).map((c) => c.key);
  assert.ok(off.includes("mute") && !off.includes("unmute"));
  assert.ok(on.includes("unmute") && !on.includes("mute"));
});

// ── Attention counts ────────────────────────────────────────────────────────

check("a member sees no owner/mod attention rows", () => {
  const rows = resolveAttention({
    role: "member",
    counts: { "moderation-queue": 5, "access-requests": 2, "setup-incomplete": 3 },
  });
  assert.deepEqual(rows, [], "a member must not be told about the owner's queue");
});

check("a mod sees the moderation queue but not access requests", () => {
  const keys = resolveAttention({
    role: "mod", counts: { "moderation-queue": 5, "access-requests": 2 },
  }).map((r) => r.key);
  assert.deepEqual(keys, ["moderation-queue"]);
});

check("zero and null are both dropped, and for different reasons", () => {
  // Zero: the row exists to pull attention and there is nothing to attend to.
  // Null: nothing measured it, and absence is not zero.
  assert.deepEqual(resolveAttention({ role: "owner", counts: { "moderation-queue": 0 } }), []);
  assert.deepEqual(resolveAttention({ role: "owner", counts: { "moderation-queue": null } }), []);
  assert.equal(resolveAttention({ role: "owner", counts: { "moderation-queue": 1 } }).length, 1);
});

// ── Recipe projection ───────────────────────────────────────────────────────

check("an unknown recipe gets a working generic profile, not an error state", () => {
  const profile = resolveRecipeProfile("some_future_recipe");
  assert.equal(isKnownRecipe("some_future_recipe"), false);
  assert.ok(profile.factKeys.length > 0, "an unknown recipe must still show something true");
  assert.equal(profile.recipeKey, "*");
});

check("recipes without a member-facing profile suppress the subaccount facet", () => {
  // A Reader subscriber has no public face in the archive; rendering an empty
  // profile shell fills the card with the absence of a thing nobody asked for.
  assert.equal(resolveRecipeProfile("reader").subaccountFacet, false);
  assert.equal(resolveRecipeProfile("showcase_wall").subaccountFacet, false);
  assert.equal(resolveRecipeProfile("channel_hub").subaccountFacet, true);
});

check("a suppressed facet is null, not an emptied object", () => {
  const payload = buildMembershipPayload({
    membership: { role: "member", verse_id: 900 },
    verse: verse({ recipeKey: "reader" }),
    subaccount: { id: 5, profiledata: { displayName: "Someone" } },
    counters: emptyCounters,
  });
  assert.equal(payload.viewer.subaccount, null);
});

// ── Honest facts ────────────────────────────────────────────────────────────

check("a fact is emitted only when it was measured", () => {
  const measured = buildMembershipPayload({
    membership: { role: "member", verse_id: 900 },
    verse: verse(),
    counters: countersWith(900, { rooms: 3, channels: 8 }),
  });
  const keys = measured.facts.map((f) => f.key);
  assert.ok(keys.includes("rooms") && keys.includes("channels"));
  assert.ok(
    !keys.includes("members"),
    "an unmeasured member count must be ABSENT, not rendered as 0 — 'no members' and 'nobody could count' are different sentences",
  );
});

check("a measured zero IS emitted", () => {
  const payload = buildMembershipPayload({
    membership: { role: "member", verse_id: 900 },
    verse: verse(),
    counters: countersWith(900, { rooms: 0 }),
  });
  assert.deepEqual(payload.facts.find((f) => f.key === "rooms"), { key: "rooms", label: "Rooms", value: 0 });
});

// ── Hero resolution ─────────────────────────────────────────────────────────

check("the projected hero chain matches the full-row chain exactly", () => {
  const row = { builder_config: { hero: { type: "image", value: "https://x/hero.png" } } };
  assert.deepEqual(
    resolveVerseHeroImages(row),
    resolveHeroFromParts({ builderConfig: row.builder_config, heroUi: null }),
  );
});

check("a palette hero is never used as an image URL", () => {
  const row = { builder_config: { hero: { type: "palette", value: "dusk" } } };
  assert.equal(resolveVerseHeroImages(row).heroImageUrl, null, "a palette name in an <img> src renders a broken image");
  assert.deepEqual(resolvePaletteFromParts({ builderConfig: row.builder_config }), { kind: "named", value: "dusk" });
});

check("a hex hero is reported as a hex, because both shapes occur live", () => {
  assert.deepEqual(
    resolvePaletteFromParts({ builderConfig: { hero: { type: "palette", value: "#E8A24A" } } }),
    { kind: "hex", value: "#e8a24a" },
  );
});

check("the card never falls back to the viewer's own main-account banner", () => {
  const families = read("main/components/renderers/RendererFamilies.jsx");
  assert.ok(
    families.includes("heroStyle"),
    "the slot renderer cannot accept a Verse-resolved hero, so it still uses its legacy chain",
  );
  const overview = read("main/sections/OverviewSection.jsx");
  assert.ok(
    overview.includes("verseHeroStyle(slotPayload.identity"),
    "the orbit card does not paint itself from the Verse's own payload",
  );
});

// ── Slot positioning ────────────────────────────────────────────────────────

check("the orbit reads displaySlot as a POSITION", () => {
  const overview = read("main/sections/OverviewSection.jsx");
  // The defect: positions were assigned by array index, so a card dropped into
  // "Bottom Right" rendered wherever it happened to sort.
  assert.ok(
    overview.includes("const declared = Number(slot?.displaySlot)"),
    "slotSummaries ignores displaySlot, so the slot editor's layout is not honoured",
  );
  assert.ok(
    !/visibleSlots\.map\(\(slot, index\) => \(\{\s*slot,\s*index,\s*position: orbitPositionOrder\[index\]/.test(overview),
    "the index-based mapping is still there",
  );
});

// ── Declared surfaces ───────────────────────────────────────────────────────

check("each recipe declares which detail surfaces it actually has", () => {
  // The registry this replaces was keyed on the verse TEMPLATE and admitted in
  // its own comment that user-created Verses fell back to the founder default,
  // so a Reader archive was handed a Messages panel for messaging it has none of.
  for (const key of ["channel_hub", "reader", "showcase_wall", "hearth"]) {
    const s = resolveRecipeProfile(key).surfaces;
    assert.ok(s, `${key} declares no surfaces`);
    for (const surface of ["profile", "feed", "activity"]) {
      assert.equal(typeof s[surface], "boolean", `${key}.surfaces.${surface} is not a boolean`);
    }
  }
  // A Channel Hub is rooms and channels, not a feed.
  assert.equal(resolveRecipeProfile("channel_hub").surfaces.feed, false);
  // A Reader subscriber has no public face, so no Profile tab.
  assert.equal(resolveRecipeProfile("reader").surfaces.profile, false);
});

check("an unknown recipe is given every surface, not none", () => {
  const s = resolveRecipeProfile("some_future_recipe").surfaces;
  assert.deepEqual(s, { profile: true, feed: true, activity: true },
    "an unknown recipe showing one panel too many is a smaller wrong than one showing too few");
});

check("the surfaces reach the payload and gate the panel list", () => {
  const payload = buildMembershipPayload({
    membership: { role: "member", verse_id: 900 },
    verse: verse({ recipeKey: "channel_hub" }),
    counters: emptyCounters,
  });
  assert.equal(payload.surfaces.feed, false);
  const overview = read("main/sections/OverviewSection.jsx");
  assert.ok(
    overview.includes("selectedPayloadSurfaces"),
    "the panel list still comes from the template-keyed registry alone",
  );
  assert.ok(
    overview.includes('surfaces.profile === false'),
    "a recipe with no member-facing profile still gets a Profile tab",
  );
});

// ── Verse lifecycle ─────────────────────────────────────────────────────────

check("a Verse that no longer exists gets no cockpit card", () => {
  const cockpit = readFileSync(resolve(HERE, "../roraArch/contracts/subaccountCockpit.js"), "utf8");
  // Discarding a Verse changes `verses.status` and leaves the subaccount AND
  // the membership rows untouched, so a subaccount-first cockpit kept showing
  // deleted Verses. Measured on one live account: 12 of 31 cards.
  assert.ok(
    cockpit.includes("verseStatus"),
    "the cockpit never reads the Verse's lifecycle status",
  );
  assert.ok(
    cockpit.includes("const liveSnapshots = snapshots.filter"),
    "dead Verses are not filtered out of the cockpit",
  );
  // A snapshot with no resolvable status is the legacy `verse_id IS NULL`
  // shape. It must be kept when its versetype names a founder Verse — dropping
  // those would delete Aesthetics, Anime, Tech and Car from every Overview —
  // and dropped otherwise, because a row pointing at no Verse at all rendered a
  // phantom card. The narrower guard is asserted in
  // `overviewPollEfficiency.contract.mjs`; here we only require that the blunt
  // "keep everything statusless" rule is gone.
  assert.ok(
    cockpit.includes("predefinedVersetypes.has(versetypeKey)) return true;"),
    "the statusless branch does not check the predefined set, so it either keeps orphans or deletes the founder Verses",
  );
});

// ── Failure shape ───────────────────────────────────────────────────────────

check("an unreadable Verse yields a card that says so, never a missing card", () => {
  const payload = unavailablePayload({ verseId: 42, reason: "verse_unreadable" });
  assert.equal(payload.available, false);
  assert.equal(payload.verseId, 42);
  assert.deepEqual(payload.controls, [], "an unavailable Verse must offer no actions");
  const widget = read("main/components/renderers/VerseMembershipWidget.jsx");
  assert.ok(widget.includes('data-role="verse-membership-unavailable"'), "the widget has no unavailable state");
});

check("the payload declares its version so a client can tell old from new", () => {
  assert.equal(typeof MEMBERSHIP_PAYLOAD_VERSION, "number");
  const payload = buildMembershipPayload({
    membership: { role: "member", verse_id: 900 }, verse: verse(), counters: emptyCounters,
  });
  assert.equal(payload.version, MEMBERSHIP_PAYLOAD_VERSION);
});

// ── Report ──────────────────────────────────────────────────────────────────

if (failures.length > 0) {
  for (const f of failures) process.stderr.write(`✗ ${f}\n`);
  process.stderr.write(`\nVerse membership payload contract — ${passed} passed, ${failures.length} FAILED\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`Verse membership payload contract — ${passed}/${passed} passed\n`);
}
