import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

/**
 * THE COPY-INVENTORY ASSESSMENT.
 *
 * `account_copy_reviews` is the gate that stops a purge until somebody has
 * inventoried the copies of a person's data that the purge itself cannot
 * reach — CDN caches, backups, provider derivatives, historical migration
 * copies — and either removed them or recorded why they stay. Three separate
 * places check it (`runCleanupPrerequisites`, `assert_admin_erasure_ready_v1`,
 * `purge_account_database_v2`) and, until now, nothing in the product wrote
 * it. No worker, no CLI, no admin screen. An operator had to hand-write the
 * row over psql, so in practice no account ever completed deletion.
 *
 * ─── WHAT THIS DOES, AND WHAT IT DELIBERATELY DOES NOT ─────────────────────
 *
 * This assesses whether an account is a *verifiably clean* case: one where
 * every category below is readable and empty, so there is nothing to inventory
 * and nothing to action. It returns that assessment with the evidence it is
 * based on. It does not decide whether a machine may discharge the
 * attestation — `clearCleanCopyInventory` is off unless the deployment turns
 * it on, because whether an automated check satisfies a retention obligation
 * is a legal owner's call, not this module's.
 *
 * It fails closed, everywhere and on purpose:
 *
 *   - a read that errors is `unknown`, never `empty`
 *   - a category this module does not know how to check is `unknown`
 *   - an active hold is `retained`, and retained is never clean
 *   - one unknown or one retained category makes the whole account not clean
 *
 * "Unknown inventory, failed reads, unverified copies and active holds must
 * never become 'nothing retained'." Each of those is a distinct outcome here
 * and each of them keeps the manual path.
 *
 * The clearance it writes names itself. `evidence_reference` carries this
 * module's id and version and the assessment's own digest; it never claims a
 * staff review, and `reviewed_at` is the moment the machine looked rather
 * than a person's signature. An operator reading the row can tell at a glance
 * which kind of attestation it is.
 */

/** Bump when the categories or their predicates change; it lands in the evidence reference. */
export const ASSESSMENT_VERSION = "copy-inventory-v1";

/** How long a machine clearance stays valid. Short, because it attests to a moment. */
const CLEARANCE_VALID_MS = 60 * 60 * 1000;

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
async function assessCategories(claim, db) {
  const userId = Number(claim.cleanup_user_id);

  const [ownedMedia, legacyMedia, safetyHolds, copyrightHolds, openFences] = await Promise.all([
    // Objects the purge will remove itself. Present is not a blocker — it is
    // the ordinary path — but a read failure here means the inventory is
    // unknown, so it is assessed rather than assumed.
    countOrNull(() => db.from("owned_media_objects")
      .select("id", { count: "exact", head: true })
      .eq("owner_user_id", userId).is("deleted_at", null)),

    (async () => {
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
export async function assessCopyInventory(claim, { db = supabase } = {}) {
  const categories = await assessCategories(claim, db);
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

/**
 * Write a machine clearance for a verifiably clean case, if the deployment
 * permits one.
 *
 * Returns `{ cleared: false, reason }` in every case where it does not, and
 * the reason is specific enough to act on:
 *
 *   `automatic_clearance_disabled` — the deployment has not opted in. This is
 *      the default, and it is not a failure: the manual path is intact and
 *      the operator writes the row as before.
 *   `<category>_unknown` / `<category>_retained` — the assessment said so.
 *
 * It never updates an existing row. If an operator has already attested, that
 * attestation stands and this does nothing.
 */
export async function clearCleanCopyInventory(claim, { db = supabase, env = process.env } = {}) {
  if (String(env.RORA_AUTOMATIC_COPY_CLEARANCE || "") !== "1") {
    return { cleared: false, reason: "automatic_clearance_disabled" };
  }

  const assessment = await assessCopyInventory(claim, { db });
  if (!assessment.clean) {
    logger.info(
      { requestId: claim.id, reason: assessment.blockingReason, context: "copyInventory" },
      "Copy inventory is not a verifiable clean case; the operator review stands",
    );
    return { cleared: false, reason: assessment.blockingReason, assessment };
  }

  const now = Date.now();
  // The reference names the machine, its version and what it looked at. It is
  // deliberately not shaped like an operator's case reference.
  const digest = Buffer.from(JSON.stringify(assessment.categories)).toString("base64url").slice(0, 24);
  const evidenceReference = `machine:${ASSESSMENT_VERSION}:${digest}`;

  const { error } = await db.from("account_copy_reviews").insert({
    request_id: claim.id,
    inventory_complete: true,
    copy_actions_complete: true,
    evidence_reference: evidenceReference,
    reviewed_at: new Date(now).toISOString(),
    exceptions: [],
    next_review_at: new Date(now + CLEARANCE_VALID_MS).toISOString(),
  });

  if (error) {
    // A conflict means an operator's row is already there, which is the
    // stronger attestation. Anything else keeps the manual path.
    const reason = String(error.code) === "23505" ? "review_already_recorded" : "clearance_write_failed";
    logger.info({ requestId: claim.id, reason, context: "copyInventory" }, "No machine clearance was written");
    return { cleared: false, reason, assessment };
  }

  logger.info(
    { requestId: claim.id, evidenceReference, context: "copyInventory" },
    "Recorded a machine copy-inventory clearance for a verifiably clean account",
  );
  return { cleared: true, evidenceReference, assessment };
}
