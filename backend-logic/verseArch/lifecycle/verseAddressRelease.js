// =====================================================================
// Verse address authority (release 2.2.19e, owner brief B2/B3)
// =====================================================================
//
// Owner, 15 Nov 2026: creating a Verse on the iPhone failed on the last step, and every retry then said the address
// was taken although no such Verse existed for them to see. `verses.slug` carries a global unique index and V2 never
// deletes a Verse row, so a row that would never be finished held its address for good. The form's check
// (`/verses/resolve/:slug`) sees only live Verses and said "Available"; Assemble's Gate 1 sees every row and said
// "taken". Production on 15 Nov: verses 315 and 316, both `provisioning`, both from creations that failed after the
// row existed (the creation reported `verseId: null`, so nothing discarded them).
//
// One rule now answers "is this address free?", for the availability route AND for Gate 1:
//   - no row holds it                                                -> free
//   - the caller's own DISCARDED row holds it                         -> free; Assemble releases it first
//   - the caller's own `provisioning`/`failed` row holds it, older
//     than the longest possible assembly (ADDRESS_RECLAIM_AFTER_MS)   -> free; Assemble discards and releases it first
//   - anything else: anyone else's row, a live or archived Verse
//     (archived can be restored), a fresh unfinished row (it may
//     still be assembling)                                           -> taken
//
// Releasing goes through ONE writer, `release_verse_address_v1` (migration 57): for a discarded row only, it replaces
// the address with `released--<verse_id>`. The row, its status and its history stay. Addresses containing `--` are
// reserved for that, so nobody can choose one (the app's address field can never produce one anyway).
//
// FULLY INJECTABLE, like the lifecycle authority: the default instance below is bound to the real modules; tests
// build their own with fakes, and the disposable-Postgres proof binds it to a real database.

import { supabase as defaultClient } from "../../shared/db.js";
import { logger as defaultLogger } from "../../shared/logger.js";
import { IDENTITY_BOUNDS } from "../translation/core/planSchema.mjs";
import { VERSE_STATUS } from "./verseLifecycleStatus.js";
import { DISCARD_ORIGIN, discardVerse as defaultDiscardVerse } from "./verseLifecycleService.js";
import { OWNER_AUDIT_ACTIONS, recordOwnerAuditEvent as defaultRecordAudit } from "../controlPlane/ownerAuditService.js";

// The client gives up at 180 s and Cloudflare ends a request at about 100 s; the server's slowest measured assembly
// is 75 s. Ten minutes is well past any assembly that could still be writing to its row.
export const ADDRESS_RECLAIM_AFTER_MS = 10 * 60 * 1000;
export const RELEASED_ADDRESS_PREFIX = "released--";

export const ADDRESS_STATE = Object.freeze({
  FREE: "free",
  RECLAIMABLE: "reclaimable",
  TAKEN: "taken",
  RESERVED: "reserved",
  INVALID: "invalid",
});

const UNFINISHED_STATUSES = new Set(["provisioning", "failed"]);

/**
 * The address exactly as `POST /verses/generate` reads it (`readIdentity`): trimmed, lowercased, 2–40 characters of
 * lowercase letters, numbers and hyphens. `state` is null for an address that may be chosen, else INVALID or RESERVED.
 */
export function normalizeVerseAddress(raw) {
  const slug = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!slug || slug.length < 2 || slug.length > IDENTITY_BOUNDS.slug || !IDENTITY_BOUNDS.slugPattern.test(slug)) {
    return { slug, state: ADDRESS_STATE.INVALID };
  }
  if (slug.includes("--")) return { slug, state: ADDRESS_STATE.RESERVED };
  return { slug, state: null };
}

/** What the row holding an address means for this caller. `holder` is null when no row holds it. */
export function addressHolderState(holder, actorUserId, now = Date.now()) {
  if (!holder) return ADDRESS_STATE.FREE;
  const owner = Number(holder.owner_user_id);
  const actor = Number(actorUserId);
  const own = Number.isFinite(owner) && owner > 0 && owner === actor && holder.is_predefined !== true;
  if (!own) return ADDRESS_STATE.TAKEN;
  const status = String(holder.status || "").trim().toLowerCase();
  if (status === VERSE_STATUS.DISCARDED) return ADDRESS_STATE.RECLAIMABLE;
  if (UNFINISHED_STATUSES.has(status)) {
    const born = Date.parse(holder.created_at);
    if (Number.isFinite(born) && now - born >= ADDRESS_RECLAIM_AFTER_MS) return ADDRESS_STATE.RECLAIMABLE;
  }
  return ADDRESS_STATE.TAKEN;
}

/** True when a release result left the row on a tombstone (released now or before). */
export function addressIsReleased(slug) {
  return String(slug || "").startsWith(RELEASED_ADDRESS_PREFIX);
}

export function makeVerseAddressService({
  client,
  discardVerse,
  recordAudit,
  logger = defaultLogger,
  now = () => Date.now(),
} = {}) {
  // The client is checked when it is used, not here: modules that import this one under a stubbed database (route
  // tests) must still load.
  if (!client) throw new Error("makeVerseAddressService: missing dep 'client'");
  if (typeof discardVerse !== "function") throw new Error("makeVerseAddressService: missing dep 'discardVerse'");
  const audit = typeof recordAudit === "function" ? recordAudit : async () => null;

  /** The row holding an address, or null. Throws on a read failure: the caller must not guess. */
  async function fetchHolder(slug) {
    const { data, error } = await client
      .from("verses")
      .select("verse_id, owner_user_id, status, created_at, is_predefined")
      .eq("slug", slug)
      .maybeSingle();
    if (error) throw error;
    return data || null;
  }

  /** `GET /verses/address-availability/:slug`: what Assemble would answer, without changing anything. */
  async function availability(rawSlug, actorUserId) {
    const { slug, state } = normalizeVerseAddress(rawSlug);
    if (state) return { slug, available: false, state };
    const holderState = addressHolderState(await fetchHolder(slug), actorUserId, now());
    return { slug, available: holderState !== ADDRESS_STATE.TAKEN, state: holderState };
  }

  /**
   * Free the address of a DISCARDED Verse through `release_verse_address_v1`. Never throws.
   * `free` is true when the row is on a tombstone afterwards, whether released now or earlier.
   */
  async function releaseAddress(verseId, { actorUserId = null, reason = null, traceId = null } = {}) {
    const id = Number(verseId);
    if (!Number.isFinite(id) || id <= 0) return { ok: false, free: false, released: false, code: "invalid_verse_id" };
    try {
      const { data, error } = await client.rpc("release_verse_address_v1", { p_verse_id: id });
      if (error) throw error;
      const result = (Array.isArray(data) ? data[0] : data) || {};
      const released = result.released === true;
      if (released) {
        await audit({
          verseId: id,
          actorUserId,
          actionType: OWNER_AUDIT_ACTIONS.LIFECYCLE_ADDRESS_RELEASED,
          targetType: "verse",
          targetId: String(id),
          summary: `Address released${result.previousSlug ? ` — ${result.previousSlug}` : ""}`,
          beforeState: { slug: result.previousSlug || null },
          afterState: { slug: result.slug || null },
          metadata: { ...(reason ? { reason: String(reason).slice(0, 200) } : {}) },
          traceId,
        });
      }
      return { ok: true, free: addressIsReleased(result.slug), released, slug: result.slug || null };
    } catch (err) {
      logger.error?.({ err, verseId: id, where: "verseAddress.release" }, "Could not release a discarded Verse's address");
      return { ok: false, free: false, released: false, code: err?.code || "address_release_failed" };
    }
  }

  /**
   * A Verse that will never be finished: discard it through the lifecycle authority (owner-gated, audited), then
   * free its address. Never throws. `discarded` and `addressReleased` say what actually happened.
   *
   * Only a row that is still unfinished (`provisioning`/`failed`) or already discarded is touched. An ACTIVE row is a
   * Verse that exists for its owner (the legacy lane creates rows active, and a late failure can follow activation):
   * it is left alone, `attempted: false`, exactly as before 2.2.19e, so the app's recovery can still find it.
   */
  async function abandonUnfinishedVerse({ verseId, actorUserId, detail = null, traceId = null } = {}) {
    const id = Number(verseId);
    if (!Number.isFinite(id) || id <= 0) return { attempted: false, discarded: false, addressReleased: false };
    let status = null;
    try {
      const { data, error } = await client.from("verses").select("status").eq("verse_id", id).maybeSingle();
      if (error) throw error;
      status = String(data?.status || "").trim().toLowerCase() || null;
    } catch (err) {
      logger.error?.({ err, verseId: id, where: "verseAddress.abandon.read" }, "Could not read an unfinished Verse's status");
      return { attempted: false, discarded: false, addressReleased: false, code: "status_unreadable" };
    }
    if (!status || !(UNFINISHED_STATUSES.has(status) || status === VERSE_STATUS.DISCARDED)) {
      return { attempted: false, discarded: false, addressReleased: false, status };
    }
    let discarded = false;
    let discardCode = null;
    try {
      const result = await discardVerse({
        verseId: id,
        actorUserId,
        origin: DISCARD_ORIGIN.GENERATION_FAILURE,
        traceId,
        detail: detail ? String(detail).slice(0, 500) : null,
      });
      discarded = result?.ok === true;
      discardCode = discarded ? null : (result?.code || "discard_failed");
    } catch (err) {
      discardCode = err?.code || "discard_threw";
    }
    if (!discarded) {
      logger.error?.({ verseId: id, code: discardCode, where: "verseAddress.abandon" },
        "An unfinished Verse could not be discarded — its address stays held");
      return { attempted: true, discarded: false, addressReleased: false, code: discardCode };
    }
    const release = await releaseAddress(id, { actorUserId, reason: detail, traceId });
    return { attempted: true, discarded: true, addressReleased: release.free === true, ...(release.ok ? {} : { code: release.code }) };
  }

  /**
   * Gate 1 of `POST /verses/generate`. `{ ok: true }` when Assemble may use the address (an address reclaimed from the
   * caller's own unfinished or discarded Verse is named in `reclaimedVerseId`), `{ ok: false, code }` when it is taken.
   * A failed read throws, exactly as the old Gate 1 did; a failed reclaim answers taken (the address is still held).
   */
  async function reclaimForAssemble(rawSlug, actorUserId, { traceId = null } = {}) {
    const { slug, state } = normalizeVerseAddress(rawSlug);
    if (state) return { ok: false, code: state };
    const holder = await fetchHolder(slug);
    const holderState = addressHolderState(holder, actorUserId, now());
    if (holderState === ADDRESS_STATE.FREE) return { ok: true, reclaimedVerseId: null };
    if (holderState === ADDRESS_STATE.TAKEN) return { ok: false, code: "slug_taken" };
    const outcome = await abandonUnfinishedVerse({
      verseId: holder.verse_id,
      actorUserId,
      detail: "address reclaimed by a new assembly",
      traceId,
    });
    if (!outcome.addressReleased) {
      return { ok: false, code: "slug_taken", reclaimFailed: true, verseId: Number(holder.verse_id) };
    }
    logger.info?.({ verseId: Number(holder.verse_id), where: "verseAddress.reclaim" },
      "An unfinished Verse's address was reclaimed by its owner's new assembly");
    return { ok: true, reclaimedVerseId: Number(holder.verse_id) };
  }

  return { fetchHolder, availability, releaseAddress, abandonUnfinishedVerse, reclaimForAssemble };
}

// The default instance, bound to the real authorities.
export const verseAddressService = makeVerseAddressService({
  client: defaultClient,
  discardVerse: (...args) => defaultDiscardVerse(...args),
  recordAudit: (...args) => defaultRecordAudit(...args),
});
