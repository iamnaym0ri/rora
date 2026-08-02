/**
 * Channel Hub Profile Overlay V1 — adversarial / privacy certification.
 *
 * This file exists to make the blueprint's §21 matrix CHECKABLE. Every row is
 * proven against the real server code — the projection builder, the save
 * service, the patch schema, the paint gate — never by asserting that a DOM
 * node is hidden. Where the claim is "the client also fails closed", the REAL
 * frontend safe adapter is imported and driven with a hostile payload.
 *
 * Run with:
 *   node tests/channelHubProfileAdversarial.mjs
 *
 * Each test is named for the matrix row it certifies.
 */

process.env.SUPABASE_URL = process.env.SUPABASE_URL || "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "test_service_role_key_placeholder";

const { buildMemberProfileProjection } = await import("../verseArch/channelHub/profile/profileProjection.js");
const { getChannelHubMemberProfile } = await import("../verseArch/channelHub/profile/profileService.js");
const { saveChannelHubMemberProfile } = await import("../verseArch/channelHub/profile/profileSaveService.js");
const { toProfileView } = await import("../../rora-frontend/src/blocks/features/channel-hub/profile/profileContract.js");
const verseService = await import("../verseArch/verseService.js");

let passed = 0;
let failed = 0;
const failures = [];
const certified = [];

async function row(matrixRow, fn) {
  try {
    await fn();
    passed += 1;
    certified.push(matrixRow);
    console.log(`  ✓ ${matrixRow}`);
  } catch (error) {
    failed += 1;
    failures.push(matrixRow);
    console.error(`  ✗ ${matrixRow}\n      ${error?.message || error}`);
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

const POLICY = {
  style: "creator_card",
  requiredFields: ["displayName", "pfp"],
  optionalFields: ["banner", "bio"],
  editableFields: ["displayName", "pfp", "banner", "bio"],
  publicFields: ["displayName", "pfp", "banner", "bio", "metadata.identifier"],
  metadata: { identifierMode: "default" },
  caps: { displayName: { max: 80 }, bio: { max: 400 } },
};

verseService.__channelHubProjectionDeps.getRuntimeProjection = async () => ({
  projection: { manifest: { recipe: { key: "channel_hub" }, runtime: { channelHubAccount: POLICY } } },
});

const VERSE = { verse_id: 41, owner_user_id: 900 };
const OTHER_VERSE = { verse_id: 77, owner_user_id: 901 };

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
      bio: "Signal operator.",
      metadata: { identifier: "ch-41-501" },
      chMusic: { note: "Ambient.", favoriteArtists: ["Grouper"] },
      chProfile: { revision: 3 },
    },
    ...overrides,
  };
}

function membership(overrides = {}) {
  return {
    id: 11, verse_id: 41, user_id: 501, subaccount_id: 7001,
    role: "member", status: "active", joined_at: "2026-03-04T10:00:00.000Z",
    ...overrides,
  };
}

function project(options = {}) {
  return buildMemberProfileProjection({
    verse: VERSE,
    verseId: 41,
    subaccount: options.sub || subaccount(),
    targetMembership: options.target === undefined ? membership() : options.target,
    policy: options.policy || POLICY,
    viewerUserId: options.viewerUserId ?? 501,
    viewerAccess: options.viewerAccess || { ok: true, isOwner: false, role: "member" },
    presenceState: options.presenceState ?? null,
    profileModerationState: options.profileModerationState ?? null,
    generatedAt: "2026-07-31T00:00:00.000Z",
  });
}

// A read-service model whose rows are Verse-scoped exactly like the real one.
function readModel({
  verses = [VERSE, OTHER_VERSE],
  subaccounts = [subaccount()],
  memberships = [membership()],
  viewerMembership = membership(),
  moderationState = null,
  presenceState = null,
} = {}) {
  return {
    async getVerse({ verseId }) { return verses.find((v) => v.verse_id === Number(verseId)) || null; },
    async getActiveMembershipForUser({ verseId, userId }) {
      if (Number(verseId) !== 41) return null;
      return Number(userId) === Number(viewerMembership.user_id) ? viewerMembership : null;
    },
    async getSubaccount({ verseId, subaccountId }) {
      // The real query filters on BOTH id and verse_id.
      return subaccounts.find((s) => s.id === Number(subaccountId) && s.verse_id === Number(verseId)) || null;
    },
    async getMembershipBySubaccount({ verseId, subaccountId }) {
      return memberships.find((m) => m.subaccount_id === Number(subaccountId) && m.verse_id === Number(verseId)) || null;
    },
    async getProfileModerationState() { return moderationState; },
    async getPresenceState() { return presenceState; },
    async writeProfileDocument() { throw new Error("the read path must never write"); },
  };
}

const NO_MEDIA_AUTHORITY = {
  async resolveProjection() { return {}; },
};

const FORBIDDEN_SUBSTRINGS = [
  "user_id", "userId", "email", "auth", "session", "provider", "token", "secret",
  "password", "bucket", "storage", "objectKey", "service_role", "moderation",
  "under_review", "flagged", "blocked", "profiledata", "verse_sub_accounts",
];

function assertNoLeak(value, label) {
  const serialized = JSON.stringify(value);
  for (const needle of FORBIDDEN_SUBSTRINGS) {
    assert(!serialized.includes(needle), `${label}: "${needle}" leaked`);
  }
}

console.log("\n§21 — Viewer and authority");

await row("unauthenticated viewer → denied; no fields loaded", async () => {
  const result = await getChannelHubMemberProfile(
    { verseId: 41, viewerUserId: null, subaccountId: 7001 },
    { model: readModel() },
  );
  assert(!result.ok, "an unauthenticated read must be denied");
  equal(result.code, 401);
  assert(!result.projection, "no projection may be produced");
});

await row("non-member viewer → denied", async () => {
  const result = await getChannelHubMemberProfile(
    { verseId: 41, viewerUserId: 999, subaccountId: 7001 },
    { model: readModel() },
  );
  assert(!result.ok);
  equal(result.code, 403);
});

await row("member views self → self projection WITH editableFields", async () => {
  const out = project({ viewerUserId: 501 });
  equal(out.viewer.relationship, "self");
  assert(out.viewer.editableFields.length > 0);
});

await row("full read: self reaches a ready projection through the production-shaped graph", async () => {
  const model = readModel({ presenceState: "active" });
  const result = await getChannelHubMemberProfile(
    { verseId: 41, viewerUserId: 501, subaccountId: 7001 },
    { model, resourceAuthority: NO_MEDIA_AUTHORITY },
  );
  assert(result.ok, result.error);
  equal(result.projection.viewer.relationship, "self");
  equal(result.projection.membership.presence, "active");
  assert(result.projection.identity.displayName === "Rhea Sundermann");
});

await row("full read: an allowed member reaches ready without inheriting edit or moderation authority", async () => {
  const viewer = membership({ id: 12, user_id: 502, subaccount_id: 7002 });
  const result = await getChannelHubMemberProfile(
    { verseId: 41, viewerUserId: 502, subaccountId: 7001 },
    { model: readModel({ viewerMembership: viewer }), resourceAuthority: NO_MEDIA_AUTHORITY },
  );
  assert(result.ok, result.error);
  equal(result.projection.viewer.relationship, "member");
  equal(result.projection.viewer.editableFields, []);
  equal(result.projection.viewer.availableActions, []);
});

await row("full read: canonical moderation withholds content from an ordinary member without leaking a reason", async () => {
  const viewer = membership({ id: 12, user_id: 502, subaccount_id: 7002 });
  const result = await getChannelHubMemberProfile(
    { verseId: 41, viewerUserId: 502, subaccountId: 7001 },
    {
      model: readModel({
        viewerMembership: viewer,
        moderationState: { visibility_state: "quarantined", decision_state: "pending_review" },
      }),
      resourceAuthority: NO_MEDIA_AUTHORITY,
    },
  );
  assert(result.ok, result.error);
  equal(result.projection.identity.displayName, "Withheld");
  equal(result.projection.content.bioAvailability, "unavailable");
  assertNoLeak(result.projection, "full moderated read");
});

await row("full read: Resource failure degrades media only and preserves the authorized profile", async () => {
  const resourceBacked = subaccount({
    profiledata: {
      ...subaccount().profiledata,
      pfp: {
        resourceId: "11111111-1111-4111-8111-111111111111",
        renditionKey: "avatar.sq",
      },
      banner: {
        resourceId: "22222222-2222-4222-8222-222222222222",
        renditionKey: "banner.wide",
      },
    },
  });
  const result = await getChannelHubMemberProfile(
    { verseId: 41, viewerUserId: 501, subaccountId: 7001 },
    {
      model: readModel({ subaccounts: [resourceBacked] }),
      resourceAuthority: { async resolveProjection() { throw new Error("fixture Resource outage"); } },
    },
  );
  assert(result.ok, result.error);
  equal(result.projection.identity.avatarAvailability, "absent");
  equal(result.projection.identity.bannerAvailability, "absent");
  equal(result.projection.content.bio, "Signal operator.");
});

await row("member views another member → safe projection, NO editability", async () => {
  const out = project({ viewerUserId: 502, viewerAccess: { ok: true, isOwner: false, role: "member" } });
  equal(out.viewer.relationship, "member");
  equal(out.viewer.editableFields, []);
  equal(out.viewer.availableActions, []);
});

await row("owner views a member → safe projection + granted owner actions ONLY", async () => {
  const out = project({ viewerUserId: 900, viewerAccess: { ok: true, isOwner: true, role: "owner" } });
  equal(out.viewer.editableFields, [], "an owner may never edit another profile");
  const ids = out.viewer.availableActions.map((a) => a.id);
  assert(ids.includes("member.ban"), "the owner's granted set includes ban");
  assert(!ids.includes("profile.edit"), "no edit affordance for another member");
});

await row("moderator lacking a delegated action → that action is ABSENT from the payload", async () => {
  const out = project({ viewerUserId: 700, viewerAccess: { ok: true, isOwner: false, role: "mod" } });
  const ids = out.viewer.availableActions.map((a) => a.id);
  assert(!ids.includes("member.ban"), "ban is owner-only and must not be issued");
  assert(!ids.includes("member.unban"));
  assert(!ids.includes("member.set_role"));
  assert(ids.includes("member.kick"), "the delegated subset survives");
  assert(!ids.includes("member.mute") && !ids.includes("member.unmute"), "unknown mute state grants neither action");
});

await row("client spoofs role / relationship / editability → ignored; server recomputes", async () => {
  const hostile = subaccount();
  hostile.profiledata.viewer = { relationship: "owner", editableFields: ["content.bio"], availableActions: [{ id: "member.ban", label: "x", severity: "destructive" }] };
  hostile.profiledata.role = "owner";
  hostile.profiledata.isSelf = true;
  const out = project({ sub: hostile, viewerUserId: 502, viewerAccess: { ok: true, isOwner: false, role: "member" } });
  equal(out.viewer.relationship, "member");
  equal(out.viewer.editableFields, []);
  equal(out.viewer.availableActions, []);
});

await row("request targets ANOTHER Verse's subaccount → denied by the (verseId, subaccountId) binding", async () => {
  const foreign = { ...subaccount(), id: 8001, verse_id: 77 };
  const result = await getChannelHubMemberProfile(
    { verseId: 41, viewerUserId: 501, subaccountId: 8001 },
    { model: readModel({ subaccounts: [subaccount(), foreign] }) },
  );
  assert(!result.ok, "a subaccount from another Verse must not be reachable");
  equal(result.code, 404);
});

await row("inactive membership → restricted projection, no content", async () => {
  const out = project({ target: membership({ status: "suspended" }), viewerUserId: 502, viewerAccess: { ok: true, isOwner: false, role: "member" } });
  equal(out.membership.membershipState, "restricted");
});

await row("removed member → tombstone; no content loaded", async () => {
  const out = project({ target: membership({ status: "removed" }), viewerUserId: 502 });
  equal(out.membership.membershipState, "removed");
  equal(out.content, {});
  assert(!("publicIdentifier" in out.identity), "the identifier is retained for audit, never projected");
  assert(!("avatarDescriptor" in out.identity));
});

await row("target with NO membership row → unavailable, nothing loaded", async () => {
  const out = project({ target: null, viewerUserId: 502 });
  equal(out.viewer.relationship, "unavailable");
  equal(out.content, {});
});

console.log("\n§21 — Field-level privacy");

await row("identifier hidden by policy → OMITTED, nothing rendered in its place", async () => {
  const out = project({ policy: { ...POLICY, metadata: { identifierMode: "opaque" } }, viewerUserId: 502 });
  assert(!("publicIdentifier" in out.identity), "opaque mode omits the identifier entirely");
});

await row("banner / avatar absent → `absent`; the projection is still complete", async () => {
  const bare = subaccount();
  delete bare.profiledata.pfp;
  delete bare.profiledata.banner;
  const out = project({ sub: bare });
  equal(out.identity.avatarAvailability, "absent");
  equal(out.identity.bannerAvailability, "absent");
  assert(out.identity.displayName, "the profile still has an identity");
});

await row("resource access denied / unmappable → `absent`; no URL reaches the client", async () => {
  const hostile = subaccount();
  hostile.profiledata.pfp = "javascript:alert(1)";
  hostile.profiledata.banner = "//evil.example.com/x.png";
  const out = project({ sub: hostile });
  equal(out.identity.avatarAvailability, "absent");
  equal(out.identity.bannerAvailability, "absent");
  const serialized = JSON.stringify(out);
  assert(!serialized.includes("javascript:"), "no hostile URL may be re-exported");
  assert(!serialized.includes("evil.example.com"));
});

await row("resource under moderation → `unavailable`, NO reason exposed", async () => {
  const out = project({
    viewerUserId: 502,
    viewerAccess: { ok: true, isOwner: false, role: "member" },
    profileModerationState: { visibility_state: "quarantined", decision_state: "pending_review" },
  });
  equal(out.identity.avatarAvailability, "unavailable");
  equal(out.content.bioAvailability, "unavailable");
  assertNoLeak(out, "moderated projection");
});

await row("self ALWAYS receives own withheld content (so it can be corrected)", async () => {
  const out = project({
    viewerUserId: 501,
    profileModerationState: { visibility_state: "quarantined", decision_state: "pending_review" },
  });
  equal(out.content.bio, "Signal operator.", "self sees their own content");
  assert(!("bioAvailability" in out.content));
});

await row("no projection, for ANY relationship, leaks a private field", async () => {
  const cases = [
    project({ viewerUserId: 501 }),
    project({ viewerUserId: 900, viewerAccess: { ok: true, isOwner: true, role: "owner" } }),
    project({ viewerUserId: 700, viewerAccess: { ok: true, isOwner: false, role: "mod" } }),
    project({ viewerUserId: 502 }),
    project({ viewerUserId: 502, viewerAccess: { ok: true, isOwner: false, role: "" } }),
    project({ target: membership({ status: "removed" }), viewerUserId: 502 }),
    project({
      viewerUserId: 502,
      profileModerationState: { visibility_state: "quarantined", decision_state: "pending_review" },
    }),
  ];
  cases.forEach((out, index) => assertNoLeak(out, `relationship case ${index}`));
});

console.log("\n§21 — The client also fails closed");

await row("a server-injected private field is DROPPED by the safe adapter", () => {
  const projection = project({ viewerUserId: 501 });
  // Simulate a compromised or future server adding fields it should not.
  projection.identity.email = "leak@example.com";
  projection.identity.avatarDescriptor = { ...projection.identity.avatarDescriptor, storagePath: "verse/ch/7001/pfp.png", bucket: "verse-media" };
  projection.viewer.isOwner = true;
  projection.secret = { token: "abc" };

  const view = toProfileView(projection);
  const serialized = JSON.stringify(view);
  for (const needle of ["leak@example.com", "storagePath", "bucket", "verse-media", "isOwner", "secret", "token"]) {
    assert(!serialized.includes(needle), `"${needle}" survived the safe adapter`);
  }
});

await row("an unknown action id is DROPPED — no ghost button can render", () => {
  const projection = project({ viewerUserId: 900, viewerAccess: { ok: true, isOwner: true, role: "owner" } });
  projection.viewer.availableActions.push({ id: "member.delete_everything", label: "Delete", severity: "destructive" });
  const view = toProfileView(projection);
  assert(!view.viewer.availableActions.some((a) => a.id === "member.delete_everything"));
});

await row("an unknown presence value is treated as unknown → no affordance", () => {
  const projection = project({ viewerUserId: 501 });
  projection.membership.presence = "in_a_meeting";
  equal(toProfileView(projection).membership.presence, null);
});

await row("an unknown editable path is DROPPED by the client whitelist", () => {
  const projection = project({ viewerUserId: 501 });
  projection.viewer.editableFields.push("membership.displayRole", "viewer.relationship");
  const view = toProfileView(projection);
  for (const path of view.viewer.editableFields) {
    assert(path.startsWith("identity.") || path.startsWith("content.") || path.startsWith("appearance."), `"${path}" survived`);
  }
  assert(!view.viewer.editableFields.includes("membership.displayRole"));
});

console.log("\n§21 — Write-path adversarial");

function saveModel({ document, writeLog = [] } = {}) {
  const state = { document: { ...subaccount().profiledata, ...document } };
  return {
    state,
    writeLog,
    async getVerse() { return VERSE; },
    async getActiveMembershipForUser({ userId }) {
      return Number(userId) === 501 ? membership() : null;
    },
    async getSubaccount({ verseId, subaccountId }) {
      if (Number(verseId) !== 41 || Number(subaccountId) !== 7001) return null;
      return { id: 7001, user_id: 501, verse_id: 41, versetype: "self_verse", profiledata: state.document };
    },
    async getMembershipBySubaccount() { return membership(); },
    async getPresenceState() { return null; },
    async mutateProfileDocument({ nextDocument, expectedRevision, idempotencyKey, fingerprint, changedFields }) {
      const stored = Number(state.document?.chProfile?.revision) || 0;
      const receipts = Array.isArray(state.document?.chProfile?.writeReceipts)
        ? state.document.chProfile.writeReceipts : [];
      const receipt = receipts.find((entry) => entry.key === idempotencyKey);
      if (receipt) {
        if (receipt.fingerprint !== fingerprint) return { outcome: "idempotency_mismatch", current_revision: stored };
        return {
          outcome: "accepted", replayed: true, revision: receipt.revision,
          current_revision: stored, changed_fields: receipt.changedFields,
          profiledata: receipt.resultProfile,
        };
      }
      if (stored !== expectedRevision) return { outcome: "revision_conflict", current_revision: stored };
      const revision = stored + 1;
      const resultProfile = { ...nextDocument, chProfile: { revision } };
      const saved = {
        ...nextDocument,
        chProfile: {
          ...(state.document.chProfile || {}), revision,
          writeReceipts: [{ key: idempotencyKey, fingerprint, revision, changedFields, resultProfile }, ...receipts].slice(0, 16),
        },
      };
      writeLog.push(saved);
      state.document = saved;
      return {
        outcome: "accepted", replayed: false, revision, current_revision: revision,
        changed_fields: changedFields, profiledata: saved,
      };
    },
  };
}

function save(model, patch, overrides = {}) {
  return saveChannelHubMemberProfile({
    verseId: 41, actorUserId: 501, patch,
    expectedRevision: 3, idempotencyKey: "cert_key_00000001", ...overrides,
  }, { model });
}

await row("owner patches ANOTHER member's profile → rejected, nothing written", async () => {
  const model = saveModel();
  const result = await saveChannelHubMemberProfile({
    verseId: 41, actorUserId: 900, patch: { "content.bio": "hijacked" },
    expectedRevision: 3, idempotencyKey: "cert_key_00000002",
  }, { model });
  assert(!result.ok);
  equal(result.code, 403);
  equal(model.writeLog.length, 0);
  equal(model.state.document.bio, "Signal operator.", "the target's content is untouched");
});

await row("cross-Verse write → refused", async () => {
  const model = saveModel();
  const result = await save(model, { "content.bio": "x" }, { verseId: 77 });
  assert(!result.ok);
  equal(model.writeLog.length, 0);
});

await row("oversized bio / note / lists → field error, NOTHING partially written", async () => {
  const model = saveModel();
  for (const patch of [
    { "content.bio": "x".repeat(401) },
    { "content.music": { note: "y".repeat(161) } },
    { "content.music": { favoriteArtists: ["a", "b", "c", "d", "e", "f"] } },
    { "content.music": { favoriteGenres: ["x".repeat(25)] } },
  ]) {
    const result = await save(model, patch);
    assert(!result.ok, `${JSON.stringify(patch)} must be rejected`);
  }
  equal(model.writeLog.length, 0);
});

await row("markup / script in any text field → stripped, stored as plain text", async () => {
  const model = saveModel();
  const result = await save(model, {
    "identity.displayName": "Rhea <img src=x onerror=alert(1)>",
    "content.bio": "<script>alert(1)</script> hello",
  });
  assert(result.ok, `save failed: ${result.error}`);
  const doc = model.state.document;
  assert(!doc.displayName.includes("<") && !doc.displayName.includes(">"), "no markup stored in the name");
  assert(!doc.bio.includes("<") && !doc.bio.includes(">"), "no markup stored in the bio");
});

await row("URL where links are prohibited → rejected with a field error naming the field", async () => {
  const model = saveModel();
  const result = await save(model, { "content.music": { note: "me at https://x.com" } });
  assert(!result.ok);
  equal(result.validation.reason, "url_not_allowed");
  equal(result.validation.field, "content.music.note");
  equal(model.writeLog.length, 0);
});

await row("malformed paint → rejected; the previous value is untouched", async () => {
  const good = { mode: "linear_gradient", angle: 135, stops: [{ position: 0, color: "#0A0A0C" }, { position: 1, color: "#181820" }] };
  const model = saveModel({ document: { chCanvas: good, chProfile: { revision: 3 } } });
  const result = await save(model, { "appearance.profileBackgroundPaint": { mode: "linear_gradient", angle: 135, stops: [] } });
  assert(!result.ok);
  equal(model.writeLog.length, 0);
  equal(model.state.document.chCanvas, good, "the stored paint is unchanged");
});

await row("paint angle 361 / −1 / 720 / non-integer → REJECTED, never wrapped", async () => {
  const model = saveModel();
  for (const angle of [361, -1, 720, 12.5]) {
    const result = await save(model, {
      "appearance.profileBackgroundPaint": {
        mode: "linear_gradient", angle,
        stops: [{ position: 0, color: "#0A0A0C" }, { position: 1, color: "#181820" }],
      },
    });
    assert(!result.ok, `angle ${angle} must be rejected`);
    equal(result.validation.reason, "invalid_paint");
  }
  equal(model.writeLog.length, 0);
});

await row("paint angle 360 → accepted and canonicalised to 0", async () => {
  const model = saveModel();
  const result = await save(model, {
    "appearance.profileBackgroundPaint": {
      mode: "linear_gradient", angle: 360,
      stops: [{ position: 0, color: "#0A0A0C" }, { position: 1, color: "#181820" }],
    },
  });
  assert(result.ok, `save failed: ${result.error}`);
  equal(model.state.document.chCanvas.angle, 0);
});

await row("focal point outside 0–1 in a submitted payload → REJECTED, never clamped", async () => {
  const model = saveModel();
  const result = await save(model, {
    "appearance.profileBackgroundPaint": {
      mode: "radial_gradient", shape: "ellipse", focalPoint: { x: 1.5, y: -0.2 },
      stops: [{ position: 0, color: "#181820" }, { position: 1, color: "#0A0A0C" }],
    },
  });
  assert(!result.ok);
  equal(model.writeLog.length, 0);
});

await row("unsanctioned colour syntax → rejected by the paint authority", async () => {
  const model = saveModel();
  for (const color of ["oklch(0.6 0.1 40)", "rgb(1,2,3)", "hsl(0 0% 0%)", "black", "#FFF"]) {
    const result = await save(model, { "appearance.profileBackgroundPaint": { mode: "solid", color } });
    assert(!result.ok, `${color} must be rejected`);
  }
  equal(model.writeLog.length, 0);
});

await row("paint failing paintContrastLowerBound → blocked before save", async () => {
  const model = saveModel();
  const result = await save(model, { "appearance.profileBackgroundPaint": { mode: "solid", color: "#FFFFFF" } });
  assert(!result.ok);
  equal(result.validation.reason, "contrast_failed");
  equal(model.writeLog.length, 0);
});

await row("a gradient that passes at its STOPS but fails across the field → blocked", async () => {
  const model = saveModel();
  const result = await save(model, {
    "appearance.profileBackgroundPaint": {
      mode: "linear_gradient", angle: 90,
      stops: [{ position: 0, color: "#000000" }, { position: 1, color: "#FFFFFF" }],
    },
  });
  assert(!result.ok, "stop-only reasoning must never authorize a paint");
  equal(result.validation.reason, "contrast_failed");
});

await row("stale revision on save → conflict; newer data never overwritten", async () => {
  const model = saveModel();
  await save(model, { "content.bio": "first" });
  const stale = await save(model, { "content.bio": "second" }, { idempotencyKey: "cert_key_00000003" });
  assert(!stale.ok);
  equal(stale.code, 409);
  equal(model.state.document.bio, "first");
  equal(model.writeLog.length, 1);
});

await row("double / retried save → ONE write; the replay returns the same revision", async () => {
  const model = saveModel();
  const first = await save(model, { "content.bio": "once" });
  const replay = await save(model, { "content.bio": "once" });
  assert(first.ok && replay.ok);
  equal(replay.replayed, true);
  equal(replay.revision, first.revision);
  equal(model.writeLog.length, 1);
});

await row("failed validation writes nothing, even alongside valid fields", async () => {
  const model = saveModel();
  const result = await save(model, { "content.bio": "perfectly fine", "identity.displayName": "" });
  assert(!result.ok);
  equal(model.writeLog.length, 0);
  equal(model.state.document.bio, "Signal operator.", "the valid field was not written either");
});

await row("no error body exposes an internal", async () => {
  const model = saveModel();
  const results = [
    await save(model, { "content.bio": "x".repeat(500) }),
    await save(model, { "not.a.field": 1 }),
    await save(model, { "appearance.profileBackgroundPaint": { mode: "solid", color: "#FFFFFF" } }),
    await save(model, {}, { verseId: 77 }),
  ];
  for (const result of results) {
    const serialized = JSON.stringify(result);
    for (const needle of ["stack", "SELECT", "supabase", "node_modules", "at Object", "profiledata", "verse_sub_accounts"]) {
      assert(!serialized.includes(needle), `"${needle}" leaked in an error body`);
    }
  }
});

console.log(`\n${passed} matrix rows certified, ${failed} failed`);
if (failed) {
  console.error(`\nFailures:\n  - ${failures.join("\n  - ")}`);
  process.exit(1);
}
