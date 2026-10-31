import { supabase } from "../../shared/db.js";

/**
 * THE COPY-INVENTORY ASSESSMENT — EVIDENCE, NOT AN ATTESTATION.
 *
 * `account_copy_reviews` is the gate that stops a purge until somebody has
 * inventoried the copies of a person's data the purge cannot reach — CDN
 * caches, backups, provider derivatives, historical migration copies — and
 * either removed them or recorded why they stay. Three places check it and,
 * for a long time, nothing wrote it: no worker, no CLI, no admin screen, no
 * RPC. An operator had to hand-write the row over psql, so in practice no
 * account completed deletion.
 *
 * ─── WHY THIS DOES NOT WRITE THE ROW ───────────────────────────────────────
 *
 * It did, briefly, behind a flag. That was wrong on two counts and the code is
 * gone:
 *
 *   1. Track A / A4R owns this. Its `TRACK_A_2026-09-23_account_copy_review_record`
 *      migration adds the decision fields the 2026-09-06 release plan always
 *      named — a named `reviewed_by_account_id`, an authorising `review_task_id`,
 *      an explicit outcome — and one function that is the only supported way to
 *      set them. A second, competing writer on the same table is exactly the
 *      thing a coordination rule exists to prevent.
 *   2. The policy that gate implements says so outright. From the release plan
 *      its template comes from: "Do not populate these booleans mechanically to
 *      unblock the scheduler." A machine clearance is a mechanical population,
 *      however carefully it names itself.
 *
 * So this module answers a narrower and more useful question: **is this account
 * a case where there is plausibly nothing to inventory?** That is evidence a
 * reviewer can act on — it shortens the work, it does not do it — and it is
 * safe precisely because it decides nothing.
 *
 * It fails closed everywhere, so the evidence never overstates:
 *
 *   - a read that errors is `unknown`, never `empty`
 *   - a category this module does not know how to check is `unknown`
 *   - an active hold is `retained`, and retained is never clean
 *   - one unknown or one retained category makes the whole account not clean
 *   - `unknown` is reported ahead of `retained`, so the worse problem surfaces
 *
 * "Unknown inventory, failed reads, unverified copies and active holds must
 * never become 'nothing retained'." Each is a distinct outcome here.
 */

/** Bump when the categories or their predicates change; it lands in the evidence reference. */
export const ASSESSMENT_VERSION = "copy-inventory-v1";

export const CATEGORY_STATE = Object.freeze({
  EMPTY: "empty",
  RETAINED: "retained",
  UNKNOWN: "unknown",
});

/**
 * Count rows without reading them. A count that errors returns `null`, which
 * every caller treats as `unknown` — the distinction between "zero" and
 * "could not tell" is the whole point of this module.
 */
async function countOrNull(build) {
  try {
    const { count, error } = await build();
    if (error) return null;
    return Number.isFinite(Number(count)) ? Number(count) : null;
  } catch {
    return null;
  }
}

function classify(count) {
  if (count === null) return CATEGORY_STATE.UNKNOWN;
  return count === 0 ? CATEGORY_STATE.EMPTY : CATEGORY_STATE.RETAINED;
}

/**
 * The categories. Each names what it covers and how it is read, so a reviewer
 * can disagree with a specific line rather than with the idea.
 *
 * `legacy_media` is read through the claim-scoped RPC rather than the tables
 * directly, because that function is the same one the cleanup walks — if it
 * returns nothing, the cleanup has nothing to walk.
 */
async function assessCategories(claim, db, legacyMediaCount) {
  const userId = Number(claim.cleanup_user_id);

  const [ownedMedia, legacyMedia, safetyHolds, copyrightHolds, openFences] = await Promise.all([
    // Objects the purge will remove itself. Present is not a blocker — it is
    // the ordinary path — but a read failure here means the inventory is
    // unknown, so it is assessed rather than assumed.
    countOrNull(() => db.from("owned_media_objects")
      .select("id", { count: "exact", head: true })
      .eq("owner_user_id", userId).is("deleted_at", null)),

    (async () => {
      // Outside a purge claim (the portal's deletion review) there is no claim
      // token, so the caller passes the count the review status computed with
      // the same predicate (account_deletion_review_status_v1). Anything that is
      // not a finite, non-negative count stays `unknown`.
      if (legacyMediaCount !== undefined) {
        return Number.isInteger(legacyMediaCount) && legacyMediaCount >= 0 ? legacyMediaCount : null;
      }
      try {
        const { data, error } = await db.rpc("list_account_legacy_media_v1",
          { p_request: claim.id, p_token: claim.claim_token, p_after: null });
        if (error) return null;
        return Array.isArray(data) ? data.length : null;
      } catch { return null; }
    })(),

    // An active safety evidence hold on any of this account's objects. The
    // storage fence refuses to remove these, so the purge cannot finish and
    // the copies are, by definition, retained.
    countOrNull(() => db.from("safety_media_holds")
      .select("case_reference", { count: "exact", head: true })
      .gt("expires_at", new Date().toISOString())),

    countOrNull(() => db.from("copyright_use_restrictions")
      .select("case_reference", { count: "exact", head: true })
      .eq("active", true)),

    // A fence left mid-removal means an earlier attempt did not finish and
    // bytes may still exist behind the CDN.
    countOrNull(() => db.from("media_storage_fences")
      .select("bucket", { count: "exact", head: true })
      .neq("state", "live")),
  ]);

  return {
    owned_media: {
      state: classify(ownedMedia), count: ownedMedia,
      covers: "Objects this account owns, which the cleanup removes itself.",
    },
    legacy_media: {
      state: classify(legacyMedia), count: legacyMedia,
      covers: "Historical Verse resource and Channel Hub attachment copies, read through the cleanup's own claim-scoped listing.",
    },
    safety_holds: {
      state: classify(safetyHolds), count: safetyHolds,
      covers: "Live safety evidence holds. The storage fence refuses removal while one stands.",
    },
    copyright_holds: {
      state: classify(copyrightHolds), count: copyrightHolds,
      covers: "Active copyright use restrictions.",
    },
    open_fences: {
      state: classify(openFences), count: openFences,
      covers: "Storage fences left in `removing`, meaning an earlier removal did not complete.",
    },
  };
}

/**
 * A case is clean only when every category is `empty` — except `owned_media`,
 * which the cleanup removes as its ordinary work and so may be non-zero, but
 * must still be *readable*. Anything unknown, anywhere, is not clean.
 */
function isCleanCase(categories) {
  for (const [name, category] of Object.entries(categories)) {
    if (category.state === CATEGORY_STATE.UNKNOWN) return false;
    if (name === "owned_media") continue;
    if (category.state !== CATEGORY_STATE.EMPTY) return false;
  }
  return true;
}

function firstBlockingReason(categories) {
  for (const [name, category] of Object.entries(categories)) {
    if (category.state === CATEGORY_STATE.UNKNOWN) return `${name}_unknown`;
  }
  for (const [name, category] of Object.entries(categories)) {
    if (name === "owned_media") continue;
    if (category.state === CATEGORY_STATE.RETAINED) return `${name}_retained`;
  }
  return null;
}

/**
 * Assess an account. Pure: reads only, writes nothing, decides nothing.
 */
export async function assessCopyInventory(claim, { db = supabase, legacyMediaCount } = {}) {
  const categories = await assessCategories(claim, db, legacyMediaCount);
  const clean = isCleanCase(categories);
  return {
    version: ASSESSMENT_VERSION,
    requestId: claim.id,
    assessedAt: new Date().toISOString(),
    categories,
    clean,
    blockingReason: clean ? null : firstBlockingReason(categories),
  };
}
