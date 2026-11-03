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
  resolveDetails,
  resolveRecipeProfile,
  roleAtLeast,
  unavailablePayload,
} from "../roraArch/contracts/verseMembershipPayload.js";
import { buildMembershipPayload, readMuted } from "../roraArch/services/verseMembershipPayloadService.js";
import { normalizeDisplaySlot, normalizeSlotMap, splitByLayout } from "../roraArch/contracts/subaccountCockpit.js";
import { overviewMediaSources } from "../../rora-frontend/src/main/utils/overviewMedia.js";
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

check("Overview mute reads the Verse subaccount setting enforced by notifications", () => {
  const legacyMuted = { metadata: { muted: true } };
  const explicitlyUnmutedSubaccount = {
    acc_settings: { verse_settings: { notifications: { muted: false } } },
  };
  const mutedSubaccount = {
    acc_settings: { verse_settings: { notifications: { muted: true } } },
  };
  assert.equal(readMuted(legacyMuted, explicitlyUnmutedSubaccount), false,
    "canonical subaccount preference must override stale membership metadata");
  assert.equal(readMuted({ metadata: {} }, mutedSubaccount), true);
  assert.equal(readMuted(legacyMuted, null), true,
    "legacy metadata remains a rolling-deploy fallback");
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

check("recipes declare whether the member has a PUBLIC face", () => {
  // A Reader subscriber has no face other members of the archive ever see; a
  // Channel Hub member's name is on every line they say in chat.
  assert.equal(resolveRecipeProfile("reader").subaccountFacet, false);
  assert.equal(resolveRecipeProfile("showcase_wall").subaccountFacet, false);
  assert.equal(resolveRecipeProfile("channel_hub").subaccountFacet, true);
});

check("recipes never inherit identity metrics they do not own", () => {
  for (const key of ["channel_hub", "reader", "showcase_wall"]) {
    assert.deepEqual(
      resolveRecipeProfile(key).identityMetricKeys,
      [],
      `${key} inherited an Aesthetic identity scoreboard`,
    );
  }

  const channel = buildMembershipPayload({
    membership: { role: "member", verse_id: 900 },
    verse: verse({ recipeKey: "channel_hub" }),
    subaccount: { id: 5, profiledata: { displayName: "Someone" } },
    counters: emptyCounters,
  });
  assert.deepEqual(channel.identityMetricKeys, []);

  const predefined = buildMembershipPayload({
    membership: { role: "member", verse_id: 900 },
    verse: verse({ recipeKey: null, is_predefined: true, template_key: "aesthetics" }),
    subaccount: { id: 5, profiledata: { displayName: "Someone" } },
    counters: emptyCounters,
  });
  assert.deepEqual(predefined.identityMetricKeys, ["posts", "boards", "followers", "following"]);

  const widget = read("main/components/renderers/VerseMembershipWidget.jsx");
  assert.ok(widget.includes("allowed.has(key)"), "the widget ignores the recipe metric declaration");
});

check("owner signals use each recipe's operational vocabulary", () => {
  const operationalCounters = {
    ...emptyCounters,
    newMembers: new Map([[900, 0]]),
    newPosts: new Map([[900, 0]]),
    reports: new Map([[900, 0]]),
    accessRequests: new Map([[900, 0]]),
  };
  const buildOwner = (recipeKey) => buildMembershipPayload({
    membership: { role: "owner", verse_id: 900 },
    verse: verse({ recipeKey }),
    counters: operationalCounters,
  });

  const channel = buildOwner("channel_hub");
  assert.deepEqual(channel.ownerSignalKeys, ["new-members", "reports-open", "access-pending"]);
  assert.ok(!channel.details.some((row) => row.key === "new-content"), "Channel Hub inherited a post-growth field");
  assert.ok(channel.details.some((row) => row.key === "access-pending"));

  for (const key of ["reader", "showcase_wall"]) {
    const payload = buildOwner(key);
    assert.ok(payload.details.some((row) => row.key === "new-content"), `${key} lost its work-growth signal`);
    assert.ok(!payload.details.some((row) => row.key === "access-pending"), `${key} inherited Channel Hub access requests`);
  }
});

check("the facet is built for EVERY recipe, and says which kind it is", () => {
  // v1 returned null for a no-public-face recipe. That is right for the widget
  // and wrong for the orbit CARD, which shows five Verses side by side and has
  // to say who you are in each of them in the same words — a card with a name
  // and a card without are not two designs, they are one design and one hole.
  // `isPublicFace` carries the old judgement so the widget can still label it.
  const payload = buildMembershipPayload({
    membership: { role: "member", verse_id: 900 },
    verse: verse({ recipeKey: "reader" }),
    subaccount: { id: 5, profiledata: { displayName: "Someone" } },
    counters: emptyCounters,
  });
  assert.equal(payload.viewer.subaccount.displayName, "Someone");
  assert.equal(payload.viewer.subaccount.isPublicFace, false);

  const chat = buildMembershipPayload({
    membership: { role: "member", verse_id: 900 },
    verse: verse({ recipeKey: "channel_hub" }),
    subaccount: { id: 5, profiledata: { displayName: "Someone" } },
    counters: emptyCounters,
  });
  assert.equal(chat.viewer.subaccount.isPublicFace, true);
});

// ── The headline pair ───────────────────────────────────────────────────────

check("every recipe names one thing as its content", () => {
  // Without this the card had to guess what to count, and mostly showed
  // nothing. The four founder Verses have no compiled recipe at all and land on
  // the generic profile — which is why that one has to name a content key too.
  for (const key of ["channel_hub", "hearth", "open_hours", "reader", "showcase_wall", "collection_atlas", "discovery_loop", "unknown_future_recipe"]) {
    const profile = resolveRecipeProfile(key);
    assert.ok(profile.contentKey, `${key} names no content key`);
    assert.ok(profile.contentLabel, `${key} names no content label`);
  }
});

check("the headline is the same pair on every card, in the recipe's own words", () => {
  const archive = buildMembershipPayload({
    membership: { role: "member", verse_id: 900 },
    verse: verse({ recipeKey: "reader" }),
    counters: countersWith(900, { members: 4, posts: 3 }),
  });
  assert.deepEqual(archive.headline, {
    members: 4,
    content: { key: "works", label: "Works", value: 3 },
  }, "an archive counts Works");

  const rooms = buildMembershipPayload({
    membership: { role: "member", verse_id: 900 },
    verse: verse({ recipeKey: "channel_hub" }),
    counters: countersWith(900, { members: 2, channels: 8 }),
  });
  assert.deepEqual(rooms.headline.content, { key: "channels", label: "Channels", value: 8 },
    "a room network counts Channels");
});

check("an unmeasured headline number is null, never zero", () => {
  const payload = buildMembershipPayload({
    membership: { role: "member", verse_id: 900 },
    verse: verse(),
    counters: emptyCounters,
  });
  assert.equal(payload.headline.members, null);
  assert.equal(payload.headline.content, null);
});

// ── Details: the role-gated half of the fused widget ────────────────────────

check("an owner sees the running of the Verse; a member does not", () => {
  const values = {
    "your-role": "Owner",
    visibility: "Invite only",
    joined: "2026-05-04T13:24:14.210Z",
    "new-members": 2,
    "reports-open": 0,
    "access-pending": 3,
  };
  const ownerKeys = resolveDetails({ role: "owner", values }).map((d) => d.key);
  const memberKeys = resolveDetails({ role: "member", values }).map((d) => d.key);

  assert.ok(ownerKeys.includes("new-members") && ownerKeys.includes("access-pending"));
  assert.ok(
    !memberKeys.includes("new-members") && !memberKeys.includes("access-pending") && !memberKeys.includes("reports-open"),
    "a member must not be handed the owner's numbers",
  );
  assert.ok(memberKeys.includes("your-role") && memberKeys.includes("visibility"));
});

check("a detail keeps a measured ZERO but drops what was never measured", () => {
  // The opposite of the attention rule, deliberately. An attention row exists to
  // pull you somewhere and a zero has nowhere to go; "Open reports 0" is the
  // sentence someone running a Verse is actually looking for.
  const rows = resolveDetails({
    role: "owner",
    values: { "reports-open": 0, "new-members": null, "run-by": "  ", visibility: "Public" },
  });
  const byKey = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  assert.equal(byKey["reports-open"], 0);
  assert.ok(!("new-members" in byKey), "an unmeasured count must be absent");
  assert.ok(!("run-by" in byKey), "a blank name must be absent");
  assert.equal(byKey.visibility, "Public");
});

check("an owner is not told they run their own Verse", () => {
  const payload = buildMembershipPayload({
    membership: { role: "owner", verse_id: 900 },
    verse: verse({ visibility: "invite_only" }),
    counters: emptyCounters,
    ownerName: "missMakim4",
  });
  const keys = payload.details.map((d) => d.key);
  assert.ok(!keys.includes("run-by"), "naming yourself as the owner is noise on your own card");

  const joined = buildMembershipPayload({
    membership: { role: "member", verse_id: 900 },
    verse: verse({ visibility: "unlisted" }),
    counters: emptyCounters,
    ownerName: "createTester",
  });
  assert.equal(joined.details.find((d) => d.key === "run-by")?.value, "createTester");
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

check("the membership payload keeps the Verse search image separate from hero artwork", () => {
  const payload = buildMembershipPayload({
    membership: { role: "member", verse_id: 900 },
    verse: verse({
      builder_config: {
        name: "Test Verse",
        tagline: "A place",
        showcase: {
          heroImageUrl: "https://assets.test/hero.jpg",
          backgroundImageUrl: "https://assets.test/background.jpg",
          browseAnimationUrl: "https://assets.test/verse-search-banner.gif",
        },
      },
    }),
    counters: emptyCounters,
  });
  assert.equal(payload.identity.browseAnimationUrl, "https://assets.test/verse-search-banner.gif");
  assert.notEqual(payload.identity.browseAnimationUrl, payload.identity.heroImageUrl);
  assert.notEqual(payload.identity.browseAnimationUrl, payload.identity.backgroundImageUrl);
});

check("the card never falls back to the viewer's own main-account banner", () => {
  const card = read("main/components/renderers/VerseOrbitCard.jsx");
  assert.ok(
    /<OverviewVerseBackground\s+row=\{slot\}\s+payload=\{payload\}/.test(card),
    "the orbit card does not pass its Verse identity to the protected background renderer",
  );
  assert.ok(
    !/user\?\.(banner|cover)/.test(card),
    "the card can still reach the viewer's own banner — that is how five Verses rendered one picture",
  );
  // The renderer replaced the old inline verseHeroStyle call. Prove its
  // actual selection rather than pinning the removed helper name.
  assert.deepEqual(overviewMediaSources({ verseId: 900, backgroundImageUrl: '/background.jpg', banner: '/account.jpg' },
    { verseId: 900, identity: { backgroundImageUrl: '/background.jpg', carouselBackground: { kind: 'black', src: null } } }),
  { banner: '', hero: '' });
});

check("the membership payload carries the Verse instance's compiled native title font", () => {
  const payload = buildMembershipPayload({
    membership: { role: "member", verse_id: 900 },
    verse: verse({
      recipeKey: "reader",
      themeFontDisplay: '"Source Serif Pro", Georgia, serif',
    }),
    counters: emptyCounters,
  });
  assert.equal(payload.identity.name, "Test Verse");
  assert.equal(payload.identity.nativeFontFamily, '"Source Serif Pro", Georgia, serif');

  const service = readFileSync(resolve(HERE, "../roraArch/services/verseMembershipPayloadService.js"), "utf8");
  assert.ok(service.includes("themeFontDisplay:compiled_payload->manifest->runtime->themeTokens->>fontDisplay"));
  assert.ok(service.includes("designFontDisplay:compiled_payload->manifest->runtime->designTokens->>fontDisplay"));
});

check("Overview title surfaces resolve native identity instead of one Aesthetic font", () => {
  const titles = read("main/utils/verseCardData.js");
  const card = read("main/components/renderers/VerseOrbitCard.jsx");
  const widget = read("main/components/renderers/VerseMembershipWidget.jsx");
  const overview = read("main/sections/OverviewSection.jsx");

  for (const recipeClass of [
    "verse-font-channel-hub",
    "verse-font-hearth",
    "verse-font-open-hours",
    "verse-font-reader",
    "verse-font-showcase",
    "verse-font-collection-atlas",
    "verse-font-discovery-loop",
  ]) {
    assert.ok(titles.includes(recipeClass), `${recipeClass} has no rolling-deploy fallback`);
  }
  assert.ok(titles.includes("payload?.identity?.nativeFontFamily"));
  assert.ok(card.includes("verseTitlePresentation({ slot, payload })"));
  assert.ok(widget.includes("verseTitlePresentation({ payload })"));
  assert.ok(overview.includes("verseNameOf(selectedSubaccount, selectedPayload)"));
  assert.ok(overview.includes("rowTitlePresentationFor(row)"));
  assert.ok(!card.includes("main-verse-name-font"));
  assert.ok(!widget.includes("main-verse-name-font"));
  assert.ok(!overview.includes('isAestheticVerse(row?.verseKey, row?.verseName) ? "main-aesthetic-verse-label"'));
});

check("a Verse with no picture gets ONE neutral bed, not four different ones", () => {
  const style = read("main/utils/verseHeroStyle.js");
  assert.ok(style.includes("radial-gradient"), "the neutral hero is not the declared radial");
  assert.ok(
    !/heroPalette|accentColor/.test(style.split("export function verseHeroStyle")[1] || ""),
    "the hero chain still branches on palette or accent, so five cards can be painted by four rules",
  );
});

// ── Slot positioning ────────────────────────────────────────────────────────

check("the orbit reads displaySlot as a POSITION", () => {
  const overview = read("main/sections/OverviewSection.jsx");
  // The defect: positions were assigned by array index, so a card dropped into
  // "Bottom Right" rendered wherever it happened to sort.
  assert.ok(
    overview.includes("slotPosition(row?.displaySlot"),
    "the orbit ignores displaySlot, so the slot editor's layout is not honoured",
  );
});

check("an UNASSIGNED card never claims position 0", () => {
  // `Number(null)` is 0 and `Number.isInteger(0)` is true, so the obvious
  // integer check reads `display_slot: null` as a claim on the first position.
  // Three places in the backend did this and both places in the client did too:
  // the first unassigned card in the sort took Bottom Left from whatever the
  // user had actually put there.
  assert.equal(normalizeDisplaySlot(null), null);
  assert.equal(normalizeDisplaySlot(undefined), null);
  assert.equal(normalizeDisplaySlot(""), null);
  assert.equal(normalizeDisplaySlot(0), 0, "a real zero IS position 0");
  assert.equal(normalizeDisplaySlot(4), 4);
  assert.equal(normalizeDisplaySlot(5), null, "out of range");
  assert.equal(normalizeDisplaySlot(-1), null);

  const overview = read("main/sections/OverviewSection.jsx");
  assert.ok(
    overview.includes("function slotPosition"),
    "the client re-derives the slot check inline, where the null trap will be reintroduced",
  );
  assert.ok(
    !/visibleSlots\.map\(\(slot, index\) => \(\{\s*slot,\s*index,\s*position: orbitPositionOrder\[index\]/.test(overview),
    "the index-based mapping is still there",
  );
});

check("NOTHING is walked into an empty orbit position", () => {
  const overview = read("main/sections/OverviewSection.jsx");
  // The fill pass is why emptying a slot never took: the next card in the sort
  // claimed the hole, and the editor's indexes then disagreed with the
  // positions it was labelling.
  assert.ok(
    !/unassigned\s*\[\s*next\s*\]/.test(overview) && !overview.includes("byPosition[i] = unassigned"),
    "the unassigned-fill pass is still there, so an emptied slot will refill itself",
  );
});

check("the editor seeds itself BY POSITION, never by array index", () => {
  const overview = read("main/sections/OverviewSection.jsx");
  assert.ok(overview.includes("function seedSlotDraft"), "there is no single seeding function");
  assert.ok(
    !/cockpit\.visible\.slice\(0,\s*5\)\.map\(\(row\)\s*=>\s*String\(row\.id\)\)/.test(overview),
    "toggleEditMode still seeds by array index — row 3 of the editor will be editing a different slot",
  );
});

check("a position holds a card only if something claims it", () => {
  const row = (id, displaySlot) => ({ id, displaySlot, state: "active" });
  // Three claims out of five: the other two positions stay empty, and the two
  // unclaimed cards go to the overflow browser rather than into the holes.
  const partial = splitByLayout([row(1, 0), row(2, 4), row(3, 2), row(4, null), row(5, null)]);
  assert.deepEqual(partial.visible.map((r) => r.displaySlot), [0, 2, 4]);
  assert.deepEqual(partial.overflow.map((r) => r.id), [4, 5]);
});

check("unassigned accounts stay out of the orbit until the user assigns them", () => {
  const row = (id) => ({ id, displaySlot: null, state: "active" });
  const empty = splitByLayout([row(1), row(2), row(3), row(4), row(5), row(6)]);
  assert.deepEqual(empty.visible, []);
  assert.deepEqual(empty.overflow.map((r) => r.id), [1, 2, 3, 4, 5, 6]);
});

check("two claims on one position keep the first, not both", () => {
  const row = (id, displaySlot) => ({ id, displaySlot, state: "active" });
  const clashed = splitByLayout([row(1, 1), row(2, 1)]);
  assert.deepEqual(clashed.visible.map((r) => r.id), [1]);
  assert.deepEqual(clashed.overflow.map((r) => r.id), [2]);
});

check("the slot map only authorises writes that can land", () => {
  const out = normalizeSlotMap([
    { subaccountId: 1, slot: 0 },
    // Synthetic: a Verse with no `verse_sub_accounts` row to write on. It used
    // to be written anyway, match nothing, and leave the position empty.
    { subaccountId: -228, slot: 1 },
    { subaccountId: 9, slot: 9 },      // out of range
    { subaccountId: 3, slot: 2 },
    { subaccountId: 3, slot: 4 },      // one card, two positions
    { subaccountId: 7, slot: 2 },      // one position, two cards
    { subaccountId: "x", slot: 3 },
  ]);
  assert.deepEqual(out, [{ subaccountId: 1, slot: 0 }, { subaccountId: 3, slot: 2 }]);
});

check("an all-empty layout is a legal save, not a no-op", () => {
  // The user emptying every position is degenerate but it is still their
  // answer; the endpoint has to accept it rather than silently keep the old one.
  assert.deepEqual(normalizeSlotMap([]), []);
  assert.deepEqual(normalizeSlotMap(null), []);
});

check("slots are WRITTEN before anything is cleared", () => {
  // There is no transaction across PostgREST calls. Clearing every slot and
  // then writing them back one at a time means a failure in the middle leaves
  // the account with NO layout — which happened live during this pass.
  const source = readFileSync(resolve(HERE, "../roraArch/contracts/subaccountCockpit.js"), "utf8");
  const body = source.slice(source.indexOf("export async function updateSlotOrder"));
  const write = body.indexOf("display_slot: slot");
  const clear = body.indexOf("display_slot: null");
  assert.ok(write > -1 && clear > -1, "updateSlotOrder no longer writes or clears display_slot");
  assert.ok(write < clear, "the clear runs before the writes; a partial failure will wipe the layout");
  assert.ok(
    body.includes('.not("id", "in"'),
    "the clear does not exclude the rows just written, so it undoes them",
  );
});

check("a synthetic cockpit row is never offered a slot it cannot hold", () => {
  const overview = read("main/sections/OverviewSection.jsx");
  // A membership-only Verse has no `verse_sub_accounts` row, so `display_slot`
  // has nowhere to live. Offering it in the editor produced a save that matched
  // nothing and a position that silently stayed empty.
  assert.ok(
    overview.includes("Number(row.id) > 0"),
    "the slot editor still offers negative-id synthetic rows",
  );
  const cockpitSource = readFileSync(resolve(HERE, "../roraArch/contracts/subaccountCockpit.js"), "utf8");
  assert.ok(
    cockpitSource.includes("subaccountId <= 0"),
    "updateSlotOrder still accepts a synthetic id and writes it into the void",
  );
});

check("the editor cannot move a card by changing a different slot", () => {
  const overview = read("main/sections/OverviewSection.jsx");
  const updateDraft = overview.slice(
    overview.indexOf("const updateSlotDraft"),
    overview.indexOf("const saveSlotOrder"),
  );
  assert.ok(
    !updateDraft.includes("next[i] = \"\""),
    "choosing one slot still clears another slot implicitly",
  );
  assert.ok(
    overview.includes("assignedElsewhere"),
    "accounts already occupying another slot are not disabled in the editor",
  );
});

check("orbit cards occlude connector lines and the count circle shares the core axis", () => {
  const css = read("main/main.css");
  const emptyCard = css.match(/\.main-orbit-card\.is-empty\s*\{([^}]*)\}/)?.[1] || "";
  // The color became an opaque theme token; a literal-hex assertion reported
  // a regression despite both theme variants retaining alpha=1.
  const token = emptyCard.match(/background:\s*var\((--[\w-]+)\)/)?.[1];
  if (token) {
    const colors = [...read('theme/theme.css').matchAll(new RegExp(`${token}:\\s*([^;]+);`, 'g'))].map(m => m[1]);
    assert.ok(colors.length > 0, 'empty-card color token is undefined');
    for (const color of colors) assert.match(color, /^rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*1\s*\)$/);
  } else assert.match(emptyCard, /background:\s*#[0-9a-f]{6}/i);
  assert.ok(!/background:\s*transparent/.test(emptyCard), "empty slot is still transparent");
  assert.ok(css.includes("left: var(--main-orbit-core-x"), "the overflow circle does not use the core X axis");
  assert.ok(css.includes("--main-orbit-overflow-gap: 24px"), "the core/circle gap is not explicit");
  assert.ok(!css.includes(".main-orbit-card.is-offline { opacity:"), "offline cards expose connector lines through opacity");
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
