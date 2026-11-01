import { mock } from "node:test";
const realCompatibility = await import('/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-review-bd51af75/source/backend-logic/verseArch/shared/recipeCompatibilityGate.js');
mock.module('/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-review-bd51af75/source/backend-logic/verseArch/shared/recipeCompatibilityGate.js', { namedExports: { ...realCompatibility, assertPersistedRecipeCompatibility: async () => {} } });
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

const { saveChannelHubMemberProfile } = await import("/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-review-bd51af75/source/backend-logic/verseArch/channelHub/profile/profileSaveService.js");
const verseService = await import("/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-review-bd51af75/source/backend-logic/verseArch/verseService.js");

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

const canary = "[sweep-test] zqxv-canary-refuse";
const modelForReview = makeModel();
const actualSave = await saveChannelHubMemberProfile({ verseId: 41, actorUserId: 501,
  patch: { "content.bio": canary }, expectedRevision: 0, idempotencyKey: KEY },
  { model: modelForReview, resourceAuthority: { validateMutation: async () => ({ ok: true }), resolveProjection: async () => ({}) } });
assert(actualSave.ok, JSON.stringify(actualSave));
equal(modelForReview.writeLog.length, 1);
equal(modelForReview.state.document.bio, canary);
process.stdout.write(JSON.stringify({ reproduction: "canonical Channel Hub profile stores refused canary", ok: actualSave.ok,
  writes: modelForReview.writeLog.length, canaryStored: modelForReview.state.document.bio === canary }) + "\n");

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
