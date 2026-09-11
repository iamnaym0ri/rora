// =====================================================================
// Variant Layer — Config Core — ID-first creation plumbing (Phase 2)
// =====================================================================
//
// Blueprint §18 / brief §13. Foundation for "the Verse identity exists BEFORE
// compilation/config persistence", so canonical config can be initialized
// atomically against that identity with no post-insert restamp.
//
// REPOSITORY-TRUTH ADAPTATION: `verses` has no uuid — the Verse identity is the
// integer `verses.verse_id` assigned at creation. "ID-first" here therefore
// means "verse identity allocated first, then atomic config init against it";
// a true client-generated UUID identity is deferred (would need a new identity
// column — a separate, captain-owned decision). This primitive proves the
// allocate-then-atomically-initialize flow WITHOUT touching the live creation
// path (W-2) and WITHOUT creating a second creation authority.
//
// LIVE WIRING (Phase 3 CP-B, Gate G): `VARIANT_ID_FIRST_ENABLED` is no longer a
// no-op. It is consumed per-request by the real creation path
// (verseService.createVerseInstance via getRolloutFlags().idFirstEnabled): when
// ON, an eligible (recipe-identified) Self-Verse is created in a HIDDEN
// `provisioning` status (its stable numeric verse_id allocated first), then
// canonicalized FAIL-CLOSED and activated only after canonical authority + a
// valid runtime projection exist (see configCore/idFirstFinalize.js). That live
// path reuses the existing atomic create machinery + canonicalizeVerse rather
// than this standalone initializer, which remains a documented, contract-tested
// primitive for the allocate-then-atomically-initialize flow. Flag OFF (default)
// keeps the legacy create-then-canonicalize behavior byte-identical.

import { configCoreService } from "./configCoreService.js";

// Prefer getRolloutFlags().idFirstEnabled at call sites (dynamic, per-request).
// This module-load constant is retained for the standalone initializer's dormant
// guard and for documentation/tests.
export const VARIANT_ID_FIRST_ENABLED = process.env.VARIANT_ID_FIRST_ENABLED === "1";

// The ID-first contract, exposed for documentation + contract tests.
export const ID_FIRST_CONTRACT = Object.freeze({
  identityAllocatedFirst: true,
  downstreamInitUsesSameIdentity: true,
  noPostInsertRestamp: true,
  atomicConfigInit: true,
  forcedFailureLeavesNoConfigState: true,
  liveCreationUnchangedInPhase2: true,
  secondCreationAuthority: false,
  identityType: "integer(verses.verse_id)",
  clientUuidFirstDeferred: true,
});

/**
 * Build an ID-first initializer.
 *
 * @param {object} opts
 * @param {() => Promise<number>|number} opts.allocateIdentity  allocates the
 *   verse identity FIRST and returns it. REQUIRED unless VARIANT_ID_FIRST_ENABLED
 *   is set (dormant guard — prevents a silent second creation authority in prod).
 * @param {object} [opts.service]  Config Core service (default: singleton).
 */
export function createIdFirstInitializer(opts = {}) {
  const service = opts.service || configCoreService;
  const allocateIdentity = opts.allocateIdentity;

  if (typeof allocateIdentity !== "function" && !VARIANT_ID_FIRST_ENABLED) {
    // Dormant: refuse to run without an explicit allocator until the assigned
    // cutover enables it. This keeps the primitive from becoming a live,
    // second creation authority.
    return {
      dormant: true,
      contract: ID_FIRST_CONTRACT,
      async initialize() {
        throw new Error(
          "ID-first initializer is dormant in Phase 2: inject allocateIdentity (tests/fixtures) " +
            "or enable VARIANT_ID_FIRST_ENABLED at the assigned cutover."
        );
      },
    };
  }

  return {
    dormant: false,
    contract: ID_FIRST_CONTRACT,
    /**
     * Allocate the identity FIRST, then atomically initialize canonical config
     * against it. If init fails, the atomic RPC leaves ZERO Config Core rows
     * (proven by the Phase 2 test matrix); the caller owns identity cleanup.
     */
    async initialize({ config, actorUserId = null, actorType = "system", events = [], idempotencyKey = null } = {}) {
      const verseId = await allocateIdentity();
      if (verseId == null) throw new Error("allocateIdentity returned no verse identity");
      const result = await service.initializeConfig({ verseId, config, actorUserId, actorType, events, idempotencyKey });
      return { verseId, ...result };
    },
  };
}
