// Moderation hides a subject in the database. Until the purge call existed, it
// did not stop the CDN serving that subject's pictures — the post was
// suppressed and the bytes were not.
//
// The two things worth checking are the ones a "does it call purge" test would
// miss: that it fires on the TRANSITION rather than on every re-evaluation, and
// that it never purges a URL Rora does not own.
import { beforeEach, describe, expect, test, vi } from "vitest";

const spies = vi.hoisted(() => ({ purged: [], upserted: [], previous: null }));

vi.mock("../mediaArch/cdnPurge.js", () => ({
  purgeMediaReferences: async (refs, opts) => {
    spies.purged.push({ refs, context: opts?.context });
    return { outcome: "purged", requested: refs };
  },
}));
vi.mock("../moderationArch/moderation/repository.js", () => ({
  getSubjectState: async () => spies.previous,
  upsertSubjectState: async (row) => { spies.upserted.push(row); return row; },
}));
vi.mock("../moderationArch/shared/audit.js", () => ({ recordSystemEvent: async () => {} }));
vi.mock("../shared/logger.js", () => ({
  logger: { warn: () => {}, error: () => {}, info: () => {}, debug: () => {} },
}));
vi.mock("../moderationArch/moderation/policyService.js", () => ({
  isClassifierEnabled: async () => false,
  getActivePolicy: async () => ({ id: "p1" }),
}));

const decisionService = await import("../moderationArch/moderation/decisionService.js");
const { VISIBILITY_STATES } = await import("../moderationArch/shared/contracts.js");
const { resetMediaReferenceKeys, mediaUrlForObject } = await import("../mediaArch/mediaReference.js");

beforeEach(() => {
  spies.purged.length = 0;
  spies.upserted.length = 0;
  spies.previous = null;
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.rorasocial.com";
  process.env.RORA_MEDIA_REFERENCE_SECRET = "test-media-reference-secret";
  process.env.SUPABASE_URL = "https://example.supabase.co";
  resetMediaReferenceKeys();
});

// A real Rora media URL, minted the way the gateway mints them.
const ownUrl = () => mediaUrlForObject({ bucket: "rora-media", objectKey: "1700000000-abc.jpg" });

const subject = (media) => ({
  subject_type: "post",
  subject_id: "42",
  origin_architecture: "main",
  user_id: 7,
  media_payload: media,
});

const decision = (visibility) => ({
  visibility,
  decision: visibility === VISIBILITY_STATES.VISIBLE ? "clean" : "auto_removed",
  reasonCodes: [],
  confidenceScores: {},
  policyVersionId: "p1",
});

describe("removing a subject invalidates its cached media", () => {
  test("a transition into removed purges the subject's own media", async () => {
    await decisionService.applyDecision(
      subject([{ url: ownUrl(), type: "image" }]),
      decision(VISIBILITY_STATES.REMOVED),
    );
    expect(spies.purged.length).toBe(1);
    expect(spies.purged[0].refs.length).toBe(1);
    expect(spies.purged[0].context).toBe("moderationRemoval");
  });

  test("quarantine purges too — the bytes are just as reachable", async () => {
    await decisionService.applyDecision(
      subject([{ url: ownUrl() }]),
      decision(VISIBILITY_STATES.QUARANTINED),
    );
    expect(spies.purged.length).toBe(1);
  });

  test("re-applying the same removal does NOT purge again", async () => {
    // A rescan or a retry re-runs applyDecision on an already-hidden subject.
    // Purging each time would spend the zone's purge budget on nothing.
    spies.previous = { visibility_state: VISIBILITY_STATES.REMOVED };
    await decisionService.applyDecision(
      subject([{ url: ownUrl() }]),
      decision(VISIBILITY_STATES.REMOVED),
    );
    expect(spies.purged.length).toBe(0);
  });

  test("a clean decision purges nothing", async () => {
    await decisionService.applyDecision(
      subject([{ url: ownUrl() }]),
      decision(VISIBILITY_STATES.VISIBLE),
    );
    expect(spies.purged.length).toBe(0);
  });

  test("restoring content does not purge", async () => {
    spies.previous = { visibility_state: VISIBILITY_STATES.REMOVED };
    await decisionService.applyDecision(
      subject([{ url: ownUrl() }]),
      decision(VISIBILITY_STATES.VISIBLE),
    );
    expect(spies.purged.length).toBe(0);
  });

  test("a foreign URL is never purged", async () => {
    // Purging a prefix Rora does not own would evict a stranger's cache entry,
    // and a provider URL is not ours to invalidate.
    await decisionService.applyDecision(
      subject([{ url: "https://images.unsplash.com/photo-123.jpg" }]),
      decision(VISIBILITY_STATES.REMOVED),
    );
    expect(spies.purged[0]?.refs ?? []).toEqual([]);
  });

  test("a subject with no media still applies the decision", async () => {
    const row = await decisionService.applyDecision(
      subject(undefined),
      decision(VISIBILITY_STATES.REMOVED),
    );
    expect(spies.upserted.length).toBe(1);
    expect(row).toBeTruthy();
  });

  test("the decision is returned even though the purge is fire-and-forget", async () => {
    const row = await decisionService.applyDecision(
      subject([{ url: ownUrl() }]),
      decision(VISIBILITY_STATES.REMOVED),
    );
    expect(row.visibilityState).toBe(VISIBILITY_STATES.REMOVED);
  });
});
