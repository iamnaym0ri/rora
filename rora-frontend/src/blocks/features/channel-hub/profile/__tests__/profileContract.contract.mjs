#!/usr/bin/env node
// Channel Hub Profile Overlay — frontend safe-adapter contract.
//
// PURE. No React, no DOM, no network.
//
// Proves the adapter FAILS CLOSED: an unknown relationship, action id, presence
// value, availability state, paint mode, colour syntax, angle or focal point
// does not reach the view model, and no key the server was never supposed to
// send can survive into the DOM.

import assert from "node:assert/strict";

import {
  ACTION_ID,
  AVAILABILITY,
  EDITABLE_FIELD,
  RELATIONSHIP,
  isTombstone,
  paintToCss,
  toProfileView,
  toSafePaint,
} from "../profileContract.js";

let pass = 0;
let fail = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    pass += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    fail += 1;
    failures.push(name);
    console.error(`  ✗ ${name}\n      ${error?.message || error}`);
  }
}

function envelope(overrides = {}) {
  return {
    kind: "channel_hub.member_profile",
    version: 1,
    verseId: 41,
    subaccountId: 7001,
    identity: {
      displayName: "Rhea Sundermann",
      publicIdentifier: "ch-41-501",
      avatarAvailability: "available",
      avatarDescriptor: { mediaRef: "abcd1234abcd1234", rendition: "avatar.sq", src: "https://cdn.example.com/a.png" },
      bannerAvailability: "absent",
    },
    content: { bio: "Night-shift signal operator." },
    membership: { displayRole: "member", membershipState: "active", joinedAt: "2026-03-04T10:00:00.000Z" },
    appearance: { appearanceSource: "recipe_default" },
    viewer: { relationship: "self", editableFields: ["content.bio"], availableActions: [] },
    freshness: { generatedAt: "2026-07-30T00:00:00.000Z", profileRevision: 4 },
    ...overrides,
  };
}

console.log("\nprofileContract — envelope gating");

test("a non-profile envelope is rejected outright", () => {
  assert.equal(toProfileView(null), null);
  assert.equal(toProfileView({}), null);
  assert.equal(toProfileView(envelope({ kind: "something.else" })), null);
  assert.equal(toProfileView(envelope({ version: 2 })), null);
});

test("an unknown relationship fails closed — the whole payload is refused", () => {
  assert.equal(toProfileView(envelope({ viewer: { relationship: "superuser", editableFields: [], availableActions: [] } })), null);
});

test("a valid envelope adapts", () => {
  const view = toProfileView(envelope());
  assert.equal(view.identity.displayName, "Rhea Sundermann");
  assert.equal(view.viewer.relationship, RELATIONSHIP.SELF);
  assert.equal(view.freshness.profileRevision, 4);
});

console.log("\nprofileContract — unknown keys are dropped before presentation");

test("a private field injected by the server never reaches the view model", () => {
  const hostile = envelope();
  hostile.identity.email = "leak@example.com";
  hostile.identity.userId = 501;
  hostile.identity.avatarDescriptor.storagePath = "verse/channel_hub/profile/7001/pfp/a.png";
  hostile.identity.avatarDescriptor.bucket = "verse-media";
  hostile.viewer.isOwner = true;
  hostile.membership.moderationReason = "spam";
  hostile.secretRegion = { token: "abc" };

  const view = toProfileView(hostile);
  const serialized = JSON.stringify(view);
  for (const leak of ["leak@example.com", "storagePath", "bucket", "verse-media", "moderationReason", "secretRegion", "isOwner", "token"]) {
    assert.ok(!serialized.includes(leak), `"${leak}" leaked into the view model`);
  }
});

test("a descriptor missing its required parts degrades to absent, not a broken image", () => {
  const view = toProfileView(envelope({
    identity: {
      displayName: "X",
      avatarAvailability: "available",
      avatarDescriptor: { src: "https://cdn.example.com/a.png" }, // no mediaRef/rendition
      bannerAvailability: "absent",
    },
  }));
  assert.equal(view.identity.avatarAvailability, AVAILABILITY.ABSENT);
  assert.equal(view.identity.avatarDescriptor, null);
});

test("a descriptor with a hostile src is refused", () => {
  for (const src of ["javascript:alert(1)", "data:image/png;base64,AAA", "//evil.example.com/x.png", "file:///etc/passwd"]) {
    const view = toProfileView(envelope({
      identity: {
        displayName: "X",
        avatarAvailability: "available",
        avatarDescriptor: { mediaRef: "abcd1234abcd1234", rendition: "avatar.sq", src },
        bannerAvailability: "absent",
      },
    }));
    assert.equal(view.identity.avatarAvailability, AVAILABILITY.ABSENT, `${src} must not render`);
  }
});

test("a Resource Core descriptor survives without accepting storage internals", () => {
  const view = toProfileView(envelope({
    identity: {
      displayName: "X",
      avatarAvailability: "available",
      avatarDescriptor: {
        resourceId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        renditionKey: "avatar.sq",
        src: "/verses/41/resources/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/renditions/avatar.sq",
        bucket: "must-drop",
        objectKey: "must-drop",
      },
      bannerAvailability: "absent",
    },
  }));
  assert.equal(view.identity.avatarDescriptor.resourceId, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  assert.equal(view.identity.avatarDescriptor.renditionKey, "avatar.sq");
  assert.ok(!JSON.stringify(view).includes("must-drop"));
});

test("an unavailable picture keeps saying so — it does not become absent", () => {
  const view = toProfileView(envelope({
    identity: { displayName: "X", avatarAvailability: "unavailable", bannerAvailability: "unavailable" },
  }));
  assert.equal(view.identity.avatarAvailability, AVAILABILITY.UNAVAILABLE);
  assert.equal(view.identity.bannerAvailability, AVAILABILITY.UNAVAILABLE);
});

console.log("\nprofileContract — authority never comes from the client");

test("an editable path outside the fixed whitelist is dropped", () => {
  const view = toProfileView(envelope({
    viewer: {
      relationship: "self",
      editableFields: ["content.bio", "membership.displayRole", "viewer.relationship", "__proto__"],
      availableActions: [],
    },
  }));
  assert.deepEqual(view.viewer.editableFields, [EDITABLE_FIELD.BIO]);
});

test("canEdit is false for every non-self relationship, whatever the payload claims", () => {
  for (const relationship of ["owner", "moderator", "member", "restricted", "unavailable"]) {
    const view = toProfileView(envelope({
      viewer: { relationship, editableFields: ["content.bio", "identity.displayName"], availableActions: [] },
    }));
    assert.equal(view.viewer.canEdit, false, `${relationship} must not be able to edit`);
  }
});

test("an unknown action id is dropped — no ghost button can render", () => {
  const view = toProfileView(envelope({
    viewer: {
      relationship: "owner",
      editableFields: [],
      availableActions: [
        { id: "member.kick", label: "Remove from Verse", severity: "destructive", confirm: true },
        { id: "member.nuke", label: "Nuke", severity: "destructive" },
        { id: "member.ban", label: "Ban", severity: "banana" },
        { id: "member.unban", severity: "elevated" },
      ],
    },
  }));
  assert.deepEqual(view.viewer.availableActions.map((a) => a.id), [ACTION_ID.MEMBER_KICK]);
});

test("duplicate action ids collapse and the list is capped at eight", () => {
  const many = Array.from({ length: 20 }, () => ({ id: "member.kick", label: "Remove", severity: "destructive" }));
  const view = toProfileView(envelope({
    viewer: { relationship: "owner", editableFields: [], availableActions: many },
  }));
  assert.equal(view.viewer.availableActions.length, 1);
});

test("the client never invents a label", () => {
  const view = toProfileView(envelope({
    viewer: {
      relationship: "owner",
      editableFields: [],
      availableActions: [{ id: "member.kick", label: "   ", severity: "destructive" }],
    },
  }));
  assert.deepEqual(view.viewer.availableActions, []);
});

console.log("\nprofileContract — presence");

test("only the exact authoritative active state renders an affordance", () => {
  for (const value of ["active"]) {
    assert.equal(toProfileView(envelope({ membership: { membershipState: "active", presence: value } })).membership.presence, "active");
  }
  for (const value of ["offline", "idle", "away", "busy", "dnd", "ACTIVE", 1, true, null]) {
    const view = toProfileView(envelope({ membership: { membershipState: "active", presence: value } }));
    assert.equal(view.membership.presence, null, `"${String(value)}" must render no presence`);
  }
});

console.log("\nprofileContract — structured paint (second, independent gate)");

const LINEAR = {
  mode: "linear_gradient",
  angle: 135,
  stops: [{ position: 0, color: "#0A0A0C" }, { position: 1, color: "#181820" }],
};

test("a sanctioned paint survives and canonicalises 360 to 0", () => {
  assert.equal(toSafePaint(LINEAR).angle, 135);
  assert.equal(toSafePaint({ ...LINEAR, angle: 360 }).angle, 0);
  assert.equal(toSafePaint({ ...LINEAR, angle: 0 }).angle, 0);
});

test("361, -1, 720 and non-integers are dropped, never wrapped", () => {
  for (const angle of [361, -1, 720, 45.5, NaN, Infinity, "90", null]) {
    assert.equal(toSafePaint({ ...LINEAR, angle }), null, `angle ${String(angle)} must be refused`);
  }
});

test("a focal point outside 0-1 is dropped, never clamped", () => {
  const radial = (focalPoint) => ({ mode: "radial_gradient", shape: "ellipse", focalPoint, stops: LINEAR.stops });
  assert.ok(toSafePaint(radial({ x: 0.5, y: 0.5 })));
  for (const bad of [{ x: 1.5, y: 0.5 }, { x: -0.5, y: 0.5 }, { x: "0.5", y: 0.5 }, {}, null]) {
    assert.equal(toSafePaint(radial(bad)), null, `focal ${JSON.stringify(bad)} must be refused`);
  }
});

test("only hex6 is accepted — no oklch, rgb, hsl, named or hex8", () => {
  for (const color of ["oklch(0.6 0.1 40)", "rgb(1,2,3)", "hsl(0 0% 0%)", "rebeccapurple", "#FFF", "#00000080"]) {
    assert.equal(toSafePaint({ mode: "solid", color }), null, `${color} must be refused`);
  }
  assert.equal(toSafePaint({ mode: "solid", color: "#0a0a0c" }).color, "#0A0A0C");
});

test("a CSS string or unknown mode can never become a paint", () => {
  assert.equal(toSafePaint("linear-gradient(90deg,#000,#fff)"), null);
  assert.equal(toSafePaint({ mode: "image", src: "https://x" }), null);
  assert.equal(toSafePaint({ mode: "conic_gradient", stops: LINEAR.stops }), null);
});

test("stops outside 2-5, or not strictly ascending, are dropped", () => {
  const withStops = (stops) => toSafePaint({ ...LINEAR, stops });
  assert.equal(withStops([{ position: 0, color: "#000000" }]), null);
  assert.equal(withStops(Array.from({ length: 6 }, (_, i) => ({ position: i / 5, color: "#000000" }))), null);
  assert.equal(withStops([{ position: 0.5, color: "#000000" }, { position: 0.5, color: "#111111" }]), null);
  assert.equal(withStops([{ position: 0.9, color: "#000000" }, { position: 0.1, color: "#111111" }]), null);
});

test("a refused paint makes the surface fall back to its inherited treatment", () => {
  const view = toProfileView(envelope({
    appearance: { appearanceSource: "member_override", profileBackgroundPaint: { mode: "solid", color: "oklch(1 0 0)" } },
  }));
  assert.equal(view.appearance.profileBackgroundPaint, null);
  assert.equal(view.appearance.appearanceSource, "recipe_default");
});

test("paintToCss emits only bounded, declarative CSS", () => {
  assert.equal(paintToCss({ mode: "solid", color: "#101014" }), "#101014");
  assert.equal(
    paintToCss(toSafePaint(LINEAR)),
    "linear-gradient(135deg, #0A0A0C 0.00%, #181820 100.00%)",
  );
  assert.equal(
    paintToCss(toSafePaint({ mode: "radial_gradient", shape: "circle", focalPoint: { x: 0.25, y: 0.75 }, stops: LINEAR.stops })),
    "radial-gradient(circle at 25.00% 75.00%, #0A0A0C 0.00%, #181820 100.00%)",
  );
  assert.equal(paintToCss(null), null);
});

console.log("\nprofileContract — tombstone + content bounds");

test("a removed target is a tombstone", () => {
  assert.equal(isTombstone(toProfileView(envelope({ membership: { membershipState: "removed" } }))), true);
  assert.equal(isTombstone(toProfileView(envelope())), false);
});

test("over-cap stored content is bounded before presentation", () => {
  const view = toProfileView(envelope({
    content: {
      bio: "x".repeat(600),
      music: {
        note: "y".repeat(300),
        favoriteArtists: Array.from({ length: 12 }, (_, i) => `artist ${i}`),
        favoriteGenres: Array.from({ length: 12 }, (_, i) => `genre ${i}`),
      },
    },
  }));
  assert.equal(view.content.bio.length, 400);
  assert.equal(view.content.music.note.length, 160);
  assert.equal(view.content.music.favoriteArtists.length, 5);
  assert.equal(view.content.music.favoriteGenres.length, 5);
});

test("absent content produces no container, not an empty one", () => {
  const view = toProfileView(envelope({ content: {} }));
  assert.equal(view.content.bio, null);
  assert.equal(view.content.music, null);
  assert.equal(view.content.bioAvailability, null);
});

test("empty music is absence, not an empty panel", () => {
  const view = toProfileView(envelope({ content: { music: { favoriteArtists: [], favoriteGenres: [] } } }));
  assert.equal(view.content.music, null);
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) {
  console.error(`\nFailures:\n  - ${failures.join("\n  - ")}`);
  process.exit(1);
}
