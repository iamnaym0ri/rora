/**
 * Channel Hub Profile Overlay V1 — viewer-safe projection contract.
 *
 * PURE. No database, no network. Exercises the projection builder, the media
 * descriptor mapping, the content bounds, the paint gate, the policy-derived
 * editable-field whitelist, and the action-descriptor matrix.
 *
 * Run with:
 *   node tests/channelHubProfileProjection.mjs
 *
 * Proves (blueprint §6, §7, §10, §11, §13, §21 · brief §21.3, §22.8):
 *   - the envelope is allowlist-shaped and carries no private field;
 *   - every viewer relationship gets exactly its sanctioned projection;
 *   - an owner or moderator viewing another member gets ZERO editable fields;
 *   - legacy picture strings map to descriptors and never re-export the string;
 *   - an unmappable/unsafe picture value projects as absent;
 *   - presence collapses to `active` or nothing — never a richer state;
 *   - the paint gate rejects 361 / -1 / non-integer angles WITHOUT wrapping,
 *     rejects out-of-range focal points WITHOUT clamping, rejects unsanctioned
 *     colour syntax, and rejects a paint that fails the analytic contrast
 *     lower bound even when its declared stops would pass;
 *   - music normalization trims, dedupes, drops blanks, and REJECTS over-cap
 *     values instead of truncating them.
 */

import {
  CHANNEL_HUB_PROFILE_KIND,
  CHANNEL_HUB_PROFILE_VERSION,
  EDITABLE_FIELD_PATHS,
  PROFILE_ACTION_IDS,
  PROFILE_RELATIONSHIP,
  normalizePresence,
} from "../verseArch/channelHub/profile/profileContract.js";
import {
  buildMemberProfileProjection,
  assertProjectionWithinBounds,
} from "../verseArch/channelHub/profile/profileProjection.js";
import {
  projectProfileDocumentMediaForCompatibility,
  toProfileMediaDescriptor,
} from "../verseArch/channelHub/profile/profileMedia.js";
import { normalizeMusic, normalizeBio, normalizeDisplayName } from "../verseArch/channelHub/profile/profileContent.js";
import { gateProfileCanvasPaint, parseProfileCanvasPaint } from "../verseArch/channelHub/profile/profilePaint.js";
import { buildProfileActionDescriptors } from "../verseArch/channelHub/profile/profileActions.js";
import { resolveEditableFields, resolveProfileRichness } from "../verseArch/channelHub/profile/profilePolicy.js";

let passed = 0;
let failed = 0;
const failures = [];

function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    failed += 1;
    failures.push(name);
    console.error(`  ✗ ${name}\n      ${error?.message || error}`);
  }
}
function assert(condition, message) {
  if (!condition) throw new Error(message || "Assertion failed");
}
function equal(actual, expected, message) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${message || "Mismatch"}\n      actual:   ${a}\n      expected: ${b}`);
}

// ── Fixtures ───────────────────────────────────────────────────────────────

const FULL_POLICY = Object.freeze({
  style: "creator_card",
  requiredFields: ["displayName", "pfp", "metadata.identifier"],
  optionalFields: ["banner", "bio", "links"],
  editableFields: ["displayName", "pfp", "banner", "bio", "links"],
  publicFields: ["displayName", "pfp", "banner", "bio", "metadata.identifier"],
  metadata: { identifierMode: "default" },
  caps: { displayName: { max: 80 }, bio: { max: 400 } },
});

const COMPACT_POLICY = Object.freeze({
  ...FULL_POLICY,
  style: "discord_compact",
  optionalFields: ["bio"],
  editableFields: ["displayName", "pfp", "bio"],
  publicFields: ["displayName", "pfp", "metadata.identifier"],
});

const ANON_POLICY = Object.freeze({
  ...FULL_POLICY,
  style: "anonymous_compact",
  metadata: { identifierMode: "opaque" },
});

const VERSE = Object.freeze({ verse_id: 41, owner_user_id: 900, template_key: "channel_hub" });

function subaccount(overrides = {}) {
  return {
    id: 7001,
    user_id: 501,
    verse_id: 41,
    versetype: "self_verse",
    profiledata: {
      displayName: "Rhea Sundermann",
      pfp: "https://cdn.example.com/a.png",
      banner: "https://cdn.example.com/b.png",
      bio: "Night-shift signal operator.",
      links: [{ label: "site", url: "https://example.com" }],
      metadata: { identifier: "ch-41-501", accountKind: "channel_hub_member", recipe: "channel_hub" },
      chMusic: { note: "Mostly ambient at 3am.", favoriteArtists: ["Grouper", "Tim Hecker"], favoriteGenres: ["ambient"] },
      chProfile: { revision: 4 },
    },
    ...overrides,
  };
}

function membership(overrides = {}) {
  return {
    id: 11,
    verse_id: 41,
    user_id: 501,
    subaccount_id: 7001,
    role: "member",
    status: "active",
    joined_at: "2026-03-04T10:00:00.000Z",
    ...overrides,
  };
}

function project({
  sub = subaccount(),
  target = membership(),
  policy = FULL_POLICY,
  viewerUserId = 501,
  viewerAccess = { ok: true, isOwner: false, role: "member" },
  presenceState = null,
} = {}) {
  return buildMemberProfileProjection({
    verse: VERSE,
    verseId: 41,
    subaccount: sub,
    targetMembership: target,
    policy,
    viewerUserId,
    viewerAccess,
    presenceState,
    generatedAt: "2026-07-30T00:00:00.000Z",
  });
}

// Every key that must NEVER appear anywhere in a projection, at any depth.
const FORBIDDEN_KEYS = [
  "user_id", "userId", "email", "auth_id", "session", "provider", "token",
  "secret", "password", "bucket", "storagePath", "storage_path", "objectKey",
  "path", "signedUrl", "moderation", "moderation_state", "reason", "policy",
  "links", "versetype", "profiledata", "acc_settings",
];

function scanForbidden(value, path = "$") {
  if (Array.isArray(value)) {
    value.forEach((entry, index) => scanForbidden(entry, `${path}/${index}`));
    return;
  }
  if (value === null || typeof value !== "object") return;
  for (const [key, entry] of Object.entries(value)) {
    assert(!FORBIDDEN_KEYS.includes(key), `forbidden key "${key}" leaked at ${path}`);
    scanForbidden(entry, `${path}/${key}`);
  }
}

console.log("\nChannel Hub Profile — envelope + privacy");

check("envelope carries the declared kind and version", () => {
  const out = project();
  equal(out.kind, CHANNEL_HUB_PROFILE_KIND);
  equal(out.version, CHANNEL_HUB_PROFILE_VERSION);
  equal(out.verseId, 41);
  equal(out.subaccountId, 7001);
});

check("no private field appears in ANY projection (all six relationships)", () => {
  const cases = [
    project(),
    project({ viewerUserId: 900, viewerAccess: { ok: true, isOwner: true, role: "owner" } }),
    project({ viewerUserId: 700, viewerAccess: { ok: true, isOwner: false, role: "mod" } }),
    project({ viewerUserId: 701, viewerAccess: { ok: true, isOwner: false, role: "member" } }),
    project({ viewerUserId: 702, viewerAccess: { ok: true, isOwner: false, role: "" } }),
    project({ viewerUserId: 702, target: null }),
  ];
  for (const out of cases) scanForbidden(out);
});

check("the stored picture string is never re-exported", () => {
  const out = project();
  const serialized = JSON.stringify(out);
  assert(serialized.includes("cdn.example.com"), "descriptor should carry a display reference");
  assert(!serialized.includes('"pfp"'), "raw pfp key must not appear");
  assert(!serialized.includes('"banner":"'), "raw banner key must not appear");
  assert(out.identity.avatarDescriptor.mediaRef.length === 16, "mediaRef is an opaque fingerprint");
  assert(!out.identity.avatarDescriptor.mediaRef.includes("cdn"), "mediaRef is not reversible");
});

check("projection stays inside its declared byte bound", () => {
  const bounds = assertProjectionWithinBounds(project());
  assert(bounds.ok, `bounds check failed: ${bounds.reason}`);
});

console.log("\nChannel Hub Profile — viewer + authority matrix");

check("self gets the editable-field whitelist", () => {
  const out = project();
  equal(out.viewer.relationship, PROFILE_RELATIONSHIP.SELF);
  assert(out.viewer.editableFields.length > 0, "self must receive editable fields");
  for (const path of out.viewer.editableFields) {
    assert(EDITABLE_FIELD_PATHS.includes(path), `"${path}" is outside the fixed whitelist`);
  }
});

check("owner viewing another member gets ZERO editable fields", () => {
  const out = project({ viewerUserId: 900, viewerAccess: { ok: true, isOwner: true, role: "owner" } });
  equal(out.viewer.relationship, PROFILE_RELATIONSHIP.OWNER);
  equal(out.viewer.editableFields, []);
});

check("moderator viewing another member gets ZERO editable fields", () => {
  const out = project({ viewerUserId: 700, viewerAccess: { ok: true, isOwner: false, role: "mod" } });
  equal(out.viewer.relationship, PROFILE_RELATIONSHIP.MODERATOR);
  equal(out.viewer.editableFields, []);
});

check("ordinary member gets no editable fields and no member actions", () => {
  const out = project({ viewerUserId: 701, viewerAccess: { ok: true, isOwner: false, role: "member" } });
  equal(out.viewer.relationship, PROFILE_RELATIONSHIP.MEMBER);
  equal(out.viewer.editableFields, []);
  equal(out.viewer.availableActions, []);
});

check("restricted viewer receives identity only — no content, no actions", () => {
  const out = project({ viewerUserId: 702, viewerAccess: { ok: true, isOwner: false, role: "" } });
  equal(out.viewer.relationship, PROFILE_RELATIONSHIP.RESTRICTED);
  equal(out.content, {});
  equal(out.viewer.availableActions, []);
  equal(out.identity.avatarAvailability, "absent");
});

check("removed target is a tombstone with no content loaded", () => {
  const out = project({ viewerUserId: 701, target: membership({ status: "removed" }) });
  equal(out.membership.membershipState, "removed");
  equal(out.content, {});
  equal(out.identity.displayName, "Former member");
  assert(!("publicIdentifier" in out.identity), "tombstone exposes no identifier");
  equal(out.viewer.editableFields, []);
});

check("a client-supplied role cannot influence the projection", () => {
  // The builder only reads `viewerAccess` (server-derived) and membership rows.
  // Feeding a hostile shape through the subaccount document changes nothing.
  const hostile = subaccount();
  hostile.profiledata.viewer = { relationship: "owner", editableFields: EDITABLE_FIELD_PATHS };
  hostile.profiledata.role = "owner";
  const out = project({ sub: hostile, viewerUserId: 701, viewerAccess: { ok: true, isOwner: false, role: "member" } });
  equal(out.viewer.relationship, PROFILE_RELATIONSHIP.MEMBER);
  equal(out.viewer.editableFields, []);
});

console.log("\nChannel Hub Profile — action descriptors");

check("owner and moderator get only actions backed by canonical state", () => {
  const owner = buildProfileActionDescriptors({ relationship: PROFILE_RELATIONSHIP.OWNER });
  const mod = buildProfileActionDescriptors({ relationship: PROFILE_RELATIONSHIP.MODERATOR });
  const ownerIds = owner.map((a) => a.id);
  const modIds = mod.map((a) => a.id);
  assert(ownerIds.includes("member.ban"), "owner may ban");
  assert(!modIds.includes("member.ban"), "moderator may NOT ban");
  assert(modIds.includes("member.kick"), "moderator keeps the state-independent delegated subset");
  assert(!modIds.includes("member.mute") && !modIds.includes("member.unmute"), "unknown mute state emits neither action");
  assert(buildProfileActionDescriptors({
    relationship: PROFILE_RELATIONSHIP.MODERATOR,
    targetMuteState: "unmuted",
  }).some((action) => action.id === "member.mute"), "explicit unmuted authority emits mute");
  assert(buildProfileActionDescriptors({
    relationship: PROFILE_RELATIONSHIP.MODERATOR,
    targetMuteState: "muted",
  }).some((action) => action.id === "member.unmute"), "explicit muted authority emits unmute");
});

check("the profile is not a role editor — set_role is never emitted", () => {
  for (const relationship of [PROFILE_RELATIONSHIP.OWNER, PROFILE_RELATIONSHIP.MODERATOR]) {
    const ids = buildProfileActionDescriptors({ relationship }).map((a) => a.id);
    assert(!ids.includes("member.set_role"), `${relationship} must not get a role editor here`);
  }
});

check("the Verse owner is untouchable by anyone", () => {
  const out = buildProfileActionDescriptors({
    relationship: PROFILE_RELATIONSHIP.OWNER,
    targetIsVerseOwner: true,
  });
  equal(out, []);
});

check("every descriptor id is inside the closed set and carries a severity", () => {
  const out = buildProfileActionDescriptors({ relationship: PROFILE_RELATIONSHIP.OWNER });
  for (const action of out) {
    assert(PROFILE_ACTION_IDS.includes(action.id), `unknown action id ${action.id}`);
    assert(typeof action.label === "string" && action.label.length > 0, "label required");
    assert(["primary", "neutral", "elevated", "destructive"].includes(action.severity), "severity required");
  }
});

check("elevated and destructive actions all require confirmation", () => {
  const out = buildProfileActionDescriptors({ relationship: PROFILE_RELATIONSHIP.OWNER });
  for (const action of out) {
    if (action.severity === "elevated" || action.severity === "destructive") {
      assert(action.confirm === true, `${action.id} must require confirmation`);
    }
  }
});

check("self gets only profile.edit, and only when a field is actually granted", () => {
  const granted = buildProfileActionDescriptors({
    relationship: PROFILE_RELATIONSHIP.SELF,
    editableFields: ["content.bio"],
  });
  equal(granted.map((a) => a.id), ["profile.edit"]);
  const none = buildProfileActionDescriptors({ relationship: PROFILE_RELATIONSHIP.SELF, editableFields: [] });
  equal(none, []);
});

console.log("\nChannel Hub Profile — richness + policy");

check("the five legacy styles collapse into three richnesses", () => {
  equal(resolveProfileRichness({ style: "creator_card" }), "full");
  equal(resolveProfileRichness({ style: "private_club_card" }), "full");
  equal(resolveProfileRichness({ style: "discord_compact" }), "compact");
  equal(resolveProfileRichness({ style: "workspace_compact" }), "compact");
  equal(resolveProfileRichness({ style: "anonymous_compact" }), "anonymous");
  equal(resolveProfileRichness({ style: "not_a_style" }), "compact");
});

check("compact richness carries no banner, no music, no canvas", () => {
  const out = project({ policy: COMPACT_POLICY });
  equal(out.identity.bannerAvailability, "absent");
  assert(!("music" in out.content), "compact hides music");
  assert(!out.viewer.editableFields.includes("content.music"), "compact cannot edit music");
  assert(!out.viewer.editableFields.includes("appearance.profileBackgroundPaint"), "compact cannot edit canvas");
});

check("anonymous richness hides the identifier and every picture", () => {
  const out = project({ policy: ANON_POLICY });
  assert(!("publicIdentifier" in out.identity), "opaque mode omits the identifier entirely");
  equal(out.identity.avatarAvailability, "absent");
  equal(out.identity.bannerAvailability, "absent");
});

check("editable fields are empty for a non-active membership even for self", () => {
  equal(resolveEditableFields({
    relationship: PROFILE_RELATIONSHIP.SELF,
    policy: FULL_POLICY,
    richness: "full",
    membershipState: "restricted",
  }), []);
});

check("the identifier is never editable", () => {
  const out = project();
  assert(!out.viewer.editableFields.some((f) => f.includes("Identifier")), "identifier must stay locked");
});

console.log("\nChannel Hub Profile — media descriptors");

check("absent picture is a valid complete state, not an error", () => {
  const out = toProfileMediaDescriptor(null, { rendition: "avatar.sq" });
  equal(out.availability, "absent");
  equal(out.descriptor, null);
});

check("an unsafe legacy value projects as absent and never leaks the string", () => {
  for (const hostile of ["javascript:alert(1)", "//evil.example.com/x.png", 'https://a.com/"x', "data:image/png;base64,AAA"]) {
    const out = toProfileMediaDescriptor(hostile, { rendition: "avatar.sq" });
    equal(out.availability, "absent", `expected absent for ${hostile}`);
    equal(out.descriptor, null);
  }
});

check("a withheld picture is unavailable with no descriptor and no reason", () => {
  const out = toProfileMediaDescriptor("https://cdn.example.com/a.png", { rendition: "avatar.sq", withheld: true });
  equal(out.availability, "unavailable");
  equal(out.descriptor, null);
});

check("an out-of-range focal point is dropped, never clamped", () => {
  const out = toProfileMediaDescriptor("https://cdn.example.com/a.png", {
    rendition: "avatar.sq",
    focalPoint: { x: 1.4, y: -0.2 },
  });
  equal(out.availability, "available");
  assert(!("focalPoint" in out.descriptor), "an invalid focal point must not be clamped into range");
});

check("a valid focal point survives exactly", () => {
  const out = toProfileMediaDescriptor("https://cdn.example.com/a.png", {
    rendition: "avatar.sq",
    focalPoint: { x: 0.25, y: 0.75 },
  });
  equal(out.descriptor.focalPoint, { x: 0.25, y: 0.75 });
});

check("a resolved Resource Core descriptor exposes only stable identity + rendition access", () => {
  const out = buildMemberProfileProjection({
    verse: VERSE,
    verseId: 41,
    subaccount: subaccount({
      profiledata: {
        ...subaccount().profiledata,
        pfp: {
          resourceId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          renditionKey: "avatar.sq",
          focalPoint: { x: 0.25, y: 0.75 },
        },
      },
    }),
    targetMembership: membership(),
    policy: FULL_POLICY,
    viewerUserId: 501,
    viewerAccess: { ok: true, isOwner: false, role: "member" },
    resolvedMedia: {
      avatar: {
        availability: "available",
        descriptor: {
          resourceId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          renditionKey: "avatar.sq",
          src: "/verses/41/resources/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/renditions/avatar.sq",
          focalPoint: { x: 0.25, y: 0.75 },
        },
      },
    },
  });
  equal(out.identity.avatarDescriptor.resourceId, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  equal(out.identity.avatarDescriptor.renditionKey, "avatar.sq");
  const serialized = JSON.stringify(out.identity.avatarDescriptor);
  for (const forbidden of ["bucket", "objectKey", "storagePath", "signedUrl"]) {
    assert(!serialized.includes(forbidden), `${forbidden} leaked`);
  }
});

check("legacy string consumers receive only a rendition gate, never the stored Resource object", () => {
  const projected = projectProfileDocumentMediaForCompatibility({
    pfp: {
      resourceId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      renditionKey: "avatar.sq",
    },
    banner: "javascript:alert(1)",
    private: "preserved",
  }, 41);
  equal(projected.pfp, "/verses/41/resources/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/renditions/avatar.sq");
  equal(projected.banner, null);
  equal(projected.private, "preserved");
});

console.log("\nChannel Hub Profile — presence");

check("presence collapses to active or nothing", () => {
  equal(normalizePresence("active"), "active");
  for (const hostile of ["offline", "idle", "away", "busy", "dnd", "custom", "", null, undefined, 1, {}]) {
    equal(normalizePresence(hostile), null, `"${String(hostile)}" must render no affordance`);
  }
});

check("an active target carries presence; anything else carries none", () => {
  equal(project({ presenceState: "active" }).membership.presence, "active");
  assert(!("presence" in project({ presenceState: "offline" }).membership), "offline renders no dot");
  assert(!("presence" in project({ presenceState: null }).membership), "unknown renders no dot");
});

console.log("\nChannel Hub Profile — content bounds");

check("display name is 1–80 after trim and rejects blank", () => {
  assert(normalizeDisplayName("  Rhea  ").value === "Rhea");
  assert(normalizeDisplayName("   ").ok === false);
  assert(normalizeDisplayName("x".repeat(81)).ok === false);
  assert(normalizeDisplayName("x".repeat(80)).ok === true);
});

check("bio rejects over-cap instead of truncating", () => {
  const out = normalizeBio("x".repeat(401));
  equal(out.ok, false);
  equal(out.reason, "too_long");
  equal(out.over, 1);
});

check("markup is stripped and stored as plain text", () => {
  equal(normalizeBio("hello <script>alert(1)</script>").value, "hello scriptalert(1)/script");
});

check("music trims, collapses, dedupes case-insensitively, and drops blanks", () => {
  const out = normalizeMusic({
    note: "  Mostly   ambient  ",
    favoriteArtists: ["Grouper", "  grouper ", "", "Tim  Hecker"],
    favoriteGenres: ["ambient", "Ambient"],
  });
  equal(out.value.note, "Mostly ambient");
  equal(out.value.favoriteArtists, ["Grouper", "Tim Hecker"]);
  equal(out.value.favoriteGenres, ["ambient"]);
});

check("music rejects over-cap counts and lengths rather than slicing", () => {
  equal(normalizeMusic({ favoriteArtists: ["a", "b", "c", "d", "e", "f"] }).ok, false);
  equal(normalizeMusic({ favoriteArtists: ["x".repeat(49)] }).ok, false);
  equal(normalizeMusic({ favoriteGenres: ["x".repeat(25)] }).ok, false);
  equal(normalizeMusic({ note: "x".repeat(161) }).ok, false);
});

check("music rejects URLs in every text position", () => {
  equal(normalizeMusic({ note: "listen at https://x.com" }).ok, false);
  equal(normalizeMusic({ favoriteArtists: ["www.artist.com"] }).ok, false);
  equal(normalizeMusic({ favoriteGenres: ["spotify.com"] }).ok, false);
});

check("music rejects unknown keys", () => {
  const out = normalizeMusic({ note: "ok", nowPlaying: "x" });
  equal(out.ok, false);
  equal(out.reason, "unknown_field");
});

check("null / empty music is the documented removal", () => {
  equal(normalizeMusic(null).value, null);
  equal(normalizeMusic({}).value, null);
  equal(normalizeMusic({ favoriteArtists: [], favoriteGenres: [] }).value, null);
});

console.log("\nChannel Hub Profile — canvas paint (bound to the shared authority)");

const OK_SOLID = { mode: "solid", color: "#101014" };
const OK_LINEAR = { mode: "linear_gradient", angle: 135, stops: [{ position: 0, color: "#0A0A0C" }, { position: 1, color: "#181820" }] };

check("a sanctioned solid and linear paint parse and clear the gate", () => {
  assert(gateProfileCanvasPaint(OK_SOLID).ok, "solid should pass");
  assert(gateProfileCanvasPaint(OK_LINEAR).ok, "linear should pass");
});

check("angle 360 canonicalises to 0 — the ONLY angle canonicalization", () => {
  const out = parseProfileCanvasPaint({ ...OK_LINEAR, angle: 360 });
  assert(out.ok, "360 is a legal angle");
  equal(out.value.angle, 0);
});

check("angle 0 is accepted unchanged", () => {
  equal(parseProfileCanvasPaint({ ...OK_LINEAR, angle: 0 }).value.angle, 0);
});

check("361, -1, 720 and non-integers are REJECTED, never wrapped", () => {
  for (const angle of [361, -1, 720, 12.5, NaN, Infinity, "90", null]) {
    const out = parseProfileCanvasPaint({ ...OK_LINEAR, angle });
    equal(out.ok, false, `angle ${String(angle)} must be rejected`);
  }
});

check("focal point outside 0–1 is REJECTED, never clamped", () => {
  const radial = (focalPoint) => ({
    mode: "radial_gradient",
    shape: "ellipse",
    focalPoint,
    stops: OK_LINEAR.stops,
  });
  assert(parseProfileCanvasPaint(radial({ x: 0.5, y: 0.5 })).ok, "in-range focal point is legal");
  for (const bad of [{ x: 1.2, y: 0.5 }, { x: -0.1, y: 0.5 }, { x: "0.5", y: 0.5 }, { x: 0.5 }, null]) {
    equal(parseProfileCanvasPaint(radial(bad)).ok, false, `focal ${JSON.stringify(bad)} must be rejected`);
  }
});

check("only hex6 is accepted — oklch/rgb/hsl/named are rejected", () => {
  for (const color of ["oklch(0.6 0.1 40)", "rgb(1,2,3)", "hsl(0 0% 0%)", "black", "#FFF", "#00000080"]) {
    equal(parseProfileCanvasPaint({ mode: "solid", color }).ok, false, `${color} must be rejected`);
  }
});

check("stop count outside 2–5 and non-ascending positions are rejected", () => {
  const stops = (list) => parseProfileCanvasPaint({ ...OK_LINEAR, stops: list });
  equal(stops([{ position: 0, color: "#000000" }]).ok, false, "1 stop rejected");
  equal(stops(Array.from({ length: 6 }, (_, i) => ({ position: i / 5, color: "#000000" }))).ok, false, "6 stops rejected");
  equal(stops([{ position: 0.5, color: "#000000" }, { position: 0.5, color: "#111111" }]).ok, false, "equal positions rejected");
  equal(stops([{ position: 0.8, color: "#000000" }, { position: 0.2, color: "#111111" }]).ok, false, "reversed rejected");
});

check("a CSS string, URL, or extra key can never enter a paint", () => {
  equal(parseProfileCanvasPaint("linear-gradient(90deg,#000,#fff)").ok, false);
  equal(parseProfileCanvasPaint({ mode: "solid", color: "#101014", url: "https://x" }).ok, false);
  equal(parseProfileCanvasPaint({ mode: "image", src: "https://x" }).ok, false);
});

check("a gradient whose STOPS pass but whose FIELD fails is rejected", () => {
  // #000000 → #FFFFFF clears 4.5:1 against mid-tone text at both endpoints, yet
  // sweeps through the text's own luminance in between. Stop-only reasoning
  // would authorize it; the analytic whole-field bound must not.
  const sweeping = {
    mode: "linear_gradient",
    angle: 90,
    stops: [{ position: 0, color: "#000000" }, { position: 1, color: "#FFFFFF" }],
  };
  assert(parseProfileCanvasPaint(sweeping).ok, "the paint is schema-valid");
  const gated = gateProfileCanvasPaint(sweeping);
  equal(gated.ok, false, "the analytic field bound must reject it");
  equal(gated.reason, "contrast_failed");
});

check("a too-light paint is blocked before preview and before save", () => {
  const gated = gateProfileCanvasPaint({ mode: "solid", color: "#F4F1EA" });
  equal(gated.ok, false);
  equal(gated.reason, "contrast_failed");
  assert(gated.contrast.foreground === "body" || gated.contrast.foreground === "dim",
    "the failing foreground is named");
});

check("there is no override path — the gate returns no bypass token", () => {
  const gated = gateProfileCanvasPaint({ mode: "solid", color: "#FFFFFF" });
  equal(gated.ok, false);
  assert(!("override" in gated) && !("force" in gated) && !("warning" in gated),
    "a failing paint must offer no way through");
});

check("a stored invalid paint projects as inherited, never half-applied", () => {
  const sub = subaccount();
  sub.profiledata.chCanvas = { mode: "linear_gradient", angle: 999, stops: [] };
  const out = project({ sub });
  assert(!("profileBackgroundPaint" in out.appearance), "invalid stored paint is not projected");
  equal(out.appearance.appearanceSource, "recipe_default");
});

check("a stored valid paint projects as a member override", () => {
  const sub = subaccount();
  sub.profiledata.chCanvas = OK_LINEAR;
  const out = project({ sub });
  equal(out.appearance.appearanceSource, "member_override");
  equal(out.appearance.profileBackgroundPaint.mode, "linear_gradient");
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) {
  console.error(`\nFailures:\n  - ${failures.join("\n  - ")}`);
  process.exit(1);
}
