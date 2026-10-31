/**
 * Channel Hub Profile Overlay V1 — authoritative save contract.
 *
 * Drives the REAL save service against an in-memory model that faithfully
 * reproduces the one behaviour that matters for correctness: the compare-and-set
 * write matches zero rows when the stored revision has moved. No network, no
 * database, no migration.
 *
 * Run with:
 *   node tests/channelHubProfileSave.mjs
 *
 * Proves (brief §22.5, §22.8, §23.2):
 *   - self-only writes — the target is derived, never taken from the request;
 *   - an owner/moderator cannot patch another member's profile by any means;
 *   - cross-Verse writes are refused;
 *   - editability is RE-CHECKED at save time, not trusted from the projection;
 *   - unknown, forbidden and out-of-range values are rejected with structured
 *     reasons and NOTHING is written;
 *   - a stale revision conflicts and never overwrites newer data;
 *   - two concurrent saves produce exactly one winner;
 *   - a retry that reuses its idempotency key writes ONCE and returns the same
 *     revision;
 *   - a paint that fails the analytic contrast bound cannot be saved;
 *   - picture removal actually clears the stored value (the legacy deep-merge
 *     treats `null` as "no change", so removal must not be expressed that way).
 */

process.env.SUPABASE_URL = process.env.SUPABASE_URL || "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "test_service_role_key_placeholder";

const { saveChannelHubMemberProfile } = await import("../verseArch/channelHub/profile/profileSaveService.js");
const verseService = await import("../verseArch/verseService.js");

let passed = 0;
let failed = 0;
const failures = [];

async function check(name, fn) {
  try {
    await fn();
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

// The recipe policy authority is stubbed through its sanctioned test seam so
// this stays a pure unit — the seam already exists for exactly this purpose.
const FULL_POLICY = {
  style: "creator_card",
  requiredFields: ["displayName", "pfp"],
  optionalFields: ["banner", "bio"],
  editableFields: ["displayName", "pfp", "banner", "bio"],
  publicFields: ["displayName", "pfp", "banner", "bio", "metadata.identifier"],
  metadata: { identifierMode: "default" },
  caps: { displayName: { max: 80 }, bio: { max: 400 } },
};

verseService.__channelHubProjectionDeps.getRuntimeProjection = async () => ({
  lane: "test",
  projection: {
    manifest: {
      recipe: { key: "channel_hub" },
      runtime: { channelHubAccount: FULL_POLICY },
    },
  },
});

const VERSE = { verse_id: 41, owner_user_id: 900 };

/** An in-memory model with a REAL compare-and-set. */
function makeModel({ document = {}, membershipStatus = "active", writeLog = [] } = {}) {
  const state = {
    document: {
      displayName: "Rhea",
      name: "Rhea",
      pfp: "https://cdn.example.com/a.png",
      banner: "https://cdn.example.com/b.png",
      bio: "Signal operator.",
      metadata: { identifier: "ch-41-501" },
      ...document,
    },
  };
  return {
    state,
    writeLog,
    async getVerse() { return VERSE; },
    async getActiveMembershipForUser({ userId }) {
      if (membershipStatus !== "active") return null;
      if (Number(userId) !== 501) return null;
      return {
        id: 11, verse_id: 41, user_id: 501, subaccount_id: 7001,
        role: "member", status: "active", joined_at: "2026-03-04T10:00:00.000Z",
      };
    },
    async getSubaccount({ verseId, subaccountId }) {
      if (Number(verseId) !== 41 || Number(subaccountId) !== 7001) return null;
      return { id: 7001, user_id: 501, verse_id: 41, versetype: "self_verse", profiledata: state.document };
    },
    async getMembershipBySubaccount() {
      return { verse_id: 41, user_id: 501, subaccount_id: 7001, role: "member", status: "active" };
    },
    async getPresenceState() { return null; },
    async mutateProfileDocument({ nextDocument, expectedRevision, idempotencyKey, fingerprint, changedFields }) {
      const stored = Number(state.document?.chProfile?.revision) || 0;
      const receipts = Array.isArray(state.document?.chProfile?.writeReceipts)
        ? state.document.chProfile.writeReceipts : [];
      const receipt = receipts.find((entry) => entry.key === idempotencyKey);
      if (receipt) {
        if (receipt.fingerprint !== fingerprint) {
          return { outcome: "idempotency_mismatch", current_revision: stored };
        }
        return {
          outcome: "accepted", replayed: true, revision: receipt.revision,
          current_revision: stored, changed_fields: receipt.changedFields,
          profiledata: receipt.resultProfile,
        };
      }
      if (stored !== expectedRevision) return { outcome: "revision_conflict", current_revision: stored };
      const revision = stored + 1;
      const resultProfile = {
        ...nextDocument,
        chProfile: { revision },
      };
      const next = {
        ...nextDocument,
        chProfile: {
          ...(state.document.chProfile || {}),
          revision,
          writeReceipts: [{
            key: idempotencyKey, fingerprint, revision, changedFields, resultProfile,
          }, ...receipts].slice(0, 16),
        },
      };
      writeLog.push({ expectedRevision, revision });
      state.document = next;
      return {
        outcome: "accepted", replayed: false, revision, current_revision: revision,
        changed_fields: changedFields, profiledata: next,
      };
    },
  };
}

const KEY = "idem_key_00000001";

function save(model, patch, overrides = {}) {
  return saveChannelHubMemberProfile({
    verseId: 41,
    actorUserId: 501,
    patch,
    expectedRevision: 0,
    idempotencyKey: KEY,
    ...overrides,
  }, { model });
}

console.log("\nChannel Hub Profile save — authority");

await check("a valid self save writes once and bumps the revision", async () => {
  const model = makeModel();
  const result = await save(model, { "content.bio": "New bio." });
  assert(result.ok, `save failed: ${result.error}`);
  equal(result.revision, 1);
  equal(result.changedFields, ["bio"]);
  equal(model.writeLog.length, 1, "exactly one write");
  equal(model.state.document.bio, "New bio.");
  assert(result.projection, "an accepted save answers with the refreshed projection");
});

await check("the save target is DERIVED — a request cannot address another member", async () => {
  const model = makeModel();
  // Every shape of hostile targeting the wire allows.
  const result = await saveChannelHubMemberProfile({
    verseId: 41,
    actorUserId: 501,
    patch: { "content.bio": "x", subaccountId: 9999, userId: 900, targetSubaccountId: 9999 },
    expectedRevision: 0,
    idempotencyKey: KEY,
  }, { model });
  assert(!result.ok, "an unknown key must be rejected outright");
  equal(result.validation.reason, "unknown_field");
  equal(model.writeLog.length, 0, "nothing may be written");
});

await check("an actor with no active membership cannot save", async () => {
  const model = makeModel({ membershipStatus: "removed" });
  const result = await save(model, { "content.bio": "x" });
  assert(!result.ok);
  equal(result.code, 403);
  equal(model.writeLog.length, 0);
});

await check("an owner of the Verse who is not this member writes nothing", async () => {
  const model = makeModel();
  // Actor 900 is the Verse owner but has no membership row of their own here.
  const result = await saveChannelHubMemberProfile({
    verseId: 41, actorUserId: 900, patch: { "content.bio": "hacked" },
    expectedRevision: 0, idempotencyKey: KEY,
  }, { model });
  assert(!result.ok, "the Verse owner must not be able to save through this path");
  equal(result.code, 403);
  equal(model.writeLog.length, 0);
  equal(model.state.document.bio, "Signal operator.", "the target's bio is untouched");
});

await check("a cross-Verse save is refused", async () => {
  const model = makeModel();
  const result = await saveChannelHubMemberProfile({
    verseId: 99, actorUserId: 501, patch: { "content.bio": "x" },
    expectedRevision: 0, idempotencyKey: KEY,
  }, { model });
  assert(!result.ok);
  equal(model.writeLog.length, 0);
});

await check("editability is re-derived at save time, not trusted", async () => {
  // The policy no longer grants `bio`, so a client that was told it could edit
  // it when the profile opened is refused now.
  const previous = verseService.__channelHubProjectionDeps.getRuntimeProjection;
  verseService.__channelHubProjectionDeps.getRuntimeProjection = async () => ({
    projection: {
      manifest: {
        recipe: { key: "channel_hub" },
        runtime: { channelHubAccount: { ...FULL_POLICY, editableFields: ["displayName"], optionalFields: [] } },
      },
    },
  });
  const model = makeModel();
  const result = await save(model, { "content.bio": "x" });
  verseService.__channelHubProjectionDeps.getRuntimeProjection = previous;

  assert(!result.ok, "a field the CURRENT policy doesn't grant must be refused");
  equal(result.validation.reason, "forbidden_field");
  equal(model.writeLog.length, 0);
});

console.log("\nChannel Hub Profile save — strict validation, no partial writes");

await check("an unknown field is rejected and nothing is written", async () => {
  const model = makeModel();
  const result = await save(model, { "content.bio": "fine", "membership.displayRole": "owner" });
  assert(!result.ok);
  equal(result.validation.reason, "unknown_field");
  equal(result.validation.field, "membership.displayRole");
  equal(model.writeLog.length, 0, "a rejected patch writes NOTHING, not even its valid part");
  equal(model.state.document.bio, "Signal operator.");
});

await check("the identifier can never be written", async () => {
  const model = makeModel();
  for (const field of ["identity.publicIdentifier", "metadata.identifier", "identity.identifier"]) {
    const result = await save(model, { [field]: "ch-41-999" });
    assert(!result.ok, `${field} must be refused`);
  }
  equal(model.writeLog.length, 0);
});

await check("an over-cap value is rejected, never truncated", async () => {
  const model = makeModel();
  const result = await save(model, { "content.bio": "x".repeat(401) });
  assert(!result.ok);
  equal(result.validation.reason, "too_long");
  equal(result.validation.over, 1);
  equal(model.writeLog.length, 0);
});

await check("a URL in the music note is rejected with a field error", async () => {
  const model = makeModel();
  const result = await save(model, { "content.music": { note: "listen at https://x.com" } });
  assert(!result.ok);
  equal(result.validation.reason, "url_not_allowed");
  equal(result.validation.field, "content.music.note");
});

await check("markup is stripped rather than stored", async () => {
  const model = makeModel();
  const result = await save(model, { "identity.displayName": "Rhea <script>x</script>" });
  assert(result.ok);
  assert(!model.state.document.displayName.includes("<"), "no markup may be stored");
});

await check("an unsafe picture URL is refused", async () => {
  const model = makeModel();
  for (const src of ["javascript:alert(1)", "//evil.example.com/x.png", 'https://a.com/"x']) {
    const result = await save(model, { "identity.avatar": { availability: "available", src } });
    assert(!result.ok, `${src} must be refused`);
  }
  equal(model.writeLog.length, 0);
});

await check("a client cannot declare a picture 'unavailable' — that is a server verdict", async () => {
  const model = makeModel();
  const result = await save(model, { "identity.avatar": { availability: "unavailable" } });
  assert(!result.ok);
  equal(model.writeLog.length, 0);
});

await check("an out-of-range focal point is rejected, never clamped", async () => {
  const model = makeModel();
  const result = await save(model, {
    "identity.avatar": {
      availability: "available",
      resourceId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      renditionKey: "avatar.sq",
      focalPoint: { x: 1.4, y: 0.5 },
    },
  });
  assert(!result.ok);
  equal(result.validation.reason, "out_of_range");
  equal(model.writeLog.length, 0);
});

await check("picture removal actually CLEARS the stored value", async () => {
  // Guards the legacy deep-merge trap: `null` means "no change" to the existing
  // writer, so a removal expressed as null would silently be a no-op.
  const model = makeModel();
  const result = await save(model, { "identity.avatar": { availability: "absent" } });
  assert(result.ok, `save failed: ${result.error}`);
  equal(model.state.document.pfp, null, "the avatar must actually be gone");
  equal(result.projection.identity.avatarAvailability, "absent");
});

await check("new picture writes persist only a Resource Core descriptor", async () => {
  const model = makeModel();
  let validated = 0;
  const resourceAuthority = {
    async validateMutation() { validated += 1; return { ok: true }; },
    async resolveProjection({ document }) {
      return {
        avatar: {
          availability: "available",
          descriptor: {
            ...document.pfp,
            src: `/verses/41/resources/${document.pfp.resourceId}/renditions/${document.pfp.renditionKey}`,
          },
        },
      };
    },
  };
  const result = await saveChannelHubMemberProfile({
    verseId: 41,
    actorUserId: 501,
    expectedRevision: 0,
    idempotencyKey: "profile_media_key_01",
    patch: {
      "identity.avatar": {
        availability: "available",
        resourceId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        renditionKey: "avatar.sq",
      },
    },
  }, { model, resourceAuthority });
  assert(result.ok, result.error);
  equal(validated, 1);
  equal(model.state.document.pfp, {
    resourceId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    renditionKey: "avatar.sq",
  });
  assert(!JSON.stringify(model.state.document.pfp).includes("src"), "display URL must not persist");
});

console.log("\nChannel Hub Profile save — paint");

await check("a contrast-failing paint cannot be saved", async () => {
  const model = makeModel();
  const result = await save(model, {
    "appearance.profileBackgroundPaint": { mode: "solid", color: "#FFFFFF" },
  });
  assert(!result.ok);
  equal(result.validation.reason, "contrast_failed");
  equal(model.writeLog.length, 0);
});

await check("a gradient whose stops pass but whose field fails cannot be saved", async () => {
  const model = makeModel();
  const result = await save(model, {
    "appearance.profileBackgroundPaint": {
      mode: "linear_gradient",
      angle: 90,
      stops: [{ position: 0, color: "#000000" }, { position: 1, color: "#FFFFFF" }],
    },
  });
  assert(!result.ok, "the analytic whole-field bound must decide");
  equal(result.validation.reason, "contrast_failed");
});

await check("an out-of-range angle is rejected, never wrapped", async () => {
  const model = makeModel();
  for (const angle of [361, -1, 720, 45.5]) {
    const result = await save(model, {
      "appearance.profileBackgroundPaint": {
        mode: "linear_gradient", angle,
        stops: [{ position: 0, color: "#0A0A0C" }, { position: 1, color: "#181820" }],
      },
    });
    assert(!result.ok, `angle ${angle} must be refused`);
    equal(result.validation.reason, "invalid_paint");
  }
  equal(model.writeLog.length, 0);
});

await check("a sanctioned paint saves, and null clears the override", async () => {
  const model = makeModel();
  const applied = await save(model, {
    "appearance.profileBackgroundPaint": {
      mode: "linear_gradient", angle: 135,
      stops: [{ position: 0, color: "#0A0A0C" }, { position: 1, color: "#181820" }],
    },
  });
  assert(applied.ok, `save failed: ${applied.error}`);
  equal(applied.projection.appearance.appearanceSource, "member_override");

  const cleared = await save(model, { "appearance.profileBackgroundPaint": null }, {
    expectedRevision: 1, idempotencyKey: "idem_key_00000002",
  });
  assert(cleared.ok, `reset failed: ${cleared.error}`);
  equal(cleared.projection.appearance.appearanceSource, "recipe_default");
});

console.log("\nChannel Hub Profile save — concurrency and idempotency");

await check("a stale revision conflicts and never overwrites newer data", async () => {
  const model = makeModel();
  await save(model, { "content.bio": "first" });
  const stale = await save(model, { "content.bio": "second" }, {
    expectedRevision: 0, idempotencyKey: "idem_key_00000003",
  });
  assert(!stale.ok);
  equal(stale.code, 409);
  equal(stale.errorCode, "REVISION_CONFLICT");
  equal(stale.currentRevision, 1, "the conflict tells the client where to reload to");
  equal(model.state.document.bio, "first", "newer data survives");
  equal(model.writeLog.length, 1);
});

await check("two concurrent saves produce exactly ONE winner", async () => {
  const model = makeModel();
  const [a, b] = await Promise.all([
    save(model, { "content.bio": "racer A" }, { idempotencyKey: "idem_key_racer_aaa" }),
    save(model, { "content.bio": "racer B" }, { idempotencyKey: "idem_key_racer_bbb" }),
  ]);
  const winners = [a, b].filter((r) => r.ok);
  const losers = [a, b].filter((r) => !r.ok);
  equal(winners.length, 1, "exactly one save may win");
  equal(losers.length, 1, "the other must conflict");
  equal(losers[0].errorCode, "REVISION_CONFLICT");
  equal(model.writeLog.length, 1, "exactly one write reaches the document");
});

await check("a retry reusing its key writes ONCE and returns the same revision", async () => {
  const model = makeModel();
  const first = await save(model, { "content.bio": "retried" });
  assert(first.ok);
  equal(first.replayed, false);

  // The client never saw the response and retries with the SAME key. Note the
  // expectedRevision is also stale now — replay must win over conflict, or a
  // lost response would look like someone else edited the profile.
  const replay = await save(model, { "content.bio": "retried" }, { expectedRevision: 0, idempotencyKey: KEY });
  assert(replay.ok, "a replay must succeed, not conflict");
  equal(replay.replayed, true);
  equal(replay.revision, first.revision, "the same revision is returned");
  equal(model.writeLog.length, 1, "the replay must NOT write again");
});

await check("a different key after a successful save is a normal new write", async () => {
  const model = makeModel();
  await save(model, { "content.bio": "one" });
  const second = await save(model, { "content.bio": "two" }, {
    expectedRevision: 1, idempotencyKey: "idem_key_00000004",
  });
  assert(second.ok);
  equal(second.replayed, false);
  equal(second.revision, 2);
  equal(model.writeLog.length, 2);
});

await check("a no-op save writes nothing but is not an error", async () => {
  const model = makeModel();
  const result = await save(model, { "content.bio": "Signal operator." });
  assert(result.ok, "an unchanged value is not a failure");
  equal(result.noop, true);
  equal(model.writeLog.length, 0, "an unchanged patch must not write");
});

console.log("\nChannel Hub Profile save — PS-SAFE-API-011 text screening (canary only)");

const CANARY = "[sweep-test] zqxv-canary-refuse";
function screenedSave(model, patch, overrides = {}, deps = {}) {
  return saveChannelHubMemberProfile({
    verseId: 41, actorUserId: 501, patch, expectedRevision: 0, idempotencyKey: KEY, ...overrides,
  }, { model, ...deps });
}

await check("a refused text in any editable text field is 422 content_refused and NOTHING is written", async () => {
  for (const patch of [
    { "content.bio": CANARY },
    { "identity.displayName": "zqxv-canary-refuse" },
    { "content.music": { note: CANARY } },
    { "content.music": { favoriteArtists: ["ok", "zqxv-canary-refuse"] } },
    { "content.music": { favoriteGenres: ["zqxv-canary-refuse"] } },
    { "content.bio": "fine", "identity.displayName": "zqxv-canary-refuse" },
  ]) {
    const model = makeModel();
    const result = await screenedSave(model, patch);
    assert(!result.ok, `refused: ${JSON.stringify(patch)}`);
    equal(result.code, 422);
    equal(result.errorCode, "content_refused");
    equal(result.textScreening, { surface: "verse_profile", guidelinesPath: "/community-guidelines" });
    equal(model.writeLog.length, 0, "a refused save must not write");
    equal(model.state.document.bio, "Signal operator.");
  }
});

await check("android #1326: a refuse-only surface: hold-tier text is refused (reason hold_refuse_only_surface), never held, and NOTHING is written", async () => {
  const model = makeModel();
  const result = await screenedSave(model, { "content.bio": "[sweep-test] zqxv-canary-hold" });
  equal(result.code, 422);
  equal(result.errorCode, "content_refused");
  equal(result.textScreening, { surface: "verse_profile", guidelinesPath: "/community-guidelines", reason: "hold_refuse_only_surface" });
  equal(model.writeLog.length, 0);
});

await check("ordinary text saves exactly as before", async () => {
  const model = makeModel();
  const result = await screenedSave(model, { "content.bio": "[sweep-test] hello", "content.music": { note: "[sweep-test] tune", favoriteArtists: ["A"] } });
  assert(result.ok, JSON.stringify(result));
  equal(model.writeLog.length, 1);
});

await check("screening that fails is 503 text_screening_unavailable and nothing is written (fail closed)", async () => {
  const model = makeModel();
  const result = await screenedSave(model, { "content.bio": "[sweep-test] hello" }, {}, { screen: () => { throw new Error("list unavailable"); } });
  equal(result.code, 503);
  equal(result.errorCode, "text_screening_unavailable");
  equal(model.writeLog.length, 0);
});

await check("a committed save's retry (same key) replays from its receipt, unscreened: never told it was refused", async () => {
  const model = makeModel();
  // Committed before the term was on the list.
  const first = await screenedSave(model, { "content.bio": CANARY }, {}, { screen: () => ({ decision: "allow" }) });
  assert(first.ok && first.replayed === false);
  const replay = await screenedSave(model, { "content.bio": CANARY }, { expectedRevision: 0 });
  assert(replay.ok, `the replay answers from the receipt: ${JSON.stringify(replay)}`);
  equal(replay.replayed, true);
  equal(replay.revision, first.revision);
  equal(model.writeLog.length, 1, "the replay must NOT write again");
  // The same key with DIFFERENT text is still the DB's mismatch, not a new screened write.
  const reused = await screenedSave(model, { "content.bio": "[sweep-test] other" }, { expectedRevision: 1 });
  equal(reused.errorCode, "IDEMPOTENCY_KEY_REUSED");
  equal(model.writeLog.length, 1);
});

await check("authority still comes first: a non-member's canary is 403, not a screening answer", async () => {
  const model = makeModel({ membershipStatus: "left" });
  const result = await screenedSave(model, { "content.bio": CANARY });
  equal(result.code, 403);
  equal(model.writeLog.length, 0);
});

await check("a no-op save (unchanged text) is still not a write and not screened", async () => {
  const model = makeModel({ document: { bio: CANARY } });
  const result = await screenedSave(model, { "content.bio": CANARY });
  assert(result.ok && result.noop === true, JSON.stringify(result));
  equal(model.writeLog.length, 0);
});

console.log("\nChannel Hub Profile save — public-safe errors");

await check("no error body leaks an internal", async () => {
  const model = makeModel();
  const results = [
    await save(model, { "content.bio": "x".repeat(500) }),
    await save(model, { "nope.field": 1 }),
    await save(model, { "appearance.profileBackgroundPaint": { mode: "solid", color: "#FFFFFF" } }),
  ];
  for (const result of results) {
    const serialized = JSON.stringify(result);
    for (const leak of ["stack", "supabase", "SELECT", "profiledata", "verse_sub_accounts", "at Object", "node_modules"]) {
      assert(!serialized.includes(leak), `"${leak}" leaked in an error body`);
    }
    assert(result.validation.message && result.validation.message.length > 0, "every error names what to do");
  }
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) {
  console.error(`\nFailures:\n  - ${failures.join("\n  - ")}`);
  process.exit(1);
}
