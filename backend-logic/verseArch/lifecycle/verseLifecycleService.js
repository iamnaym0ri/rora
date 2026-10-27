// =====================================================================
// Verse lifecycle authority (Translation Layer V2 — workstream A)
// =====================================================================
//
// D-7 of the V1 report: there was no `DELETE /verses/:id`, no owner-facing
// archive, and `verseModel.setVerseStatus` was reachable only from the ID-first
// creation finalizer. Every failed generation, reroll and abandoned experiment
// was permanent and removable only at database level.
//
// This module is the missing authority. Three operations, one mechanism:
//
//   archiveVerse  — owner-initiated, reversible. Preserves EVERYTHING: content,
//                   members, subaccounts, resources, config, recipe instance.
//                   Non-resolvable and non-listed while archived.
//   restoreVerse  — the inverse. Owner-only, and only from `archived`.
//   discardVerse  — the generation-failure and reroll path. Same mechanism,
//                   distinct terminal status so it never appears in the owner's
//                   archived list as something they meant to keep. Not exposed
//                   on any route: it is called server-side by the translation
//                   layer and is never a user-facing concept.
//
// Both are SOFT. There is no hard delete in V2 — nothing here issues a DELETE.
//
// Authority shape follows the existing Verse pattern (`updateVerseAdminConfig`):
// load the row, prove ownership, run the guards, write through the canonical
// writer, record an audit event, return a structured result. It writes status
// and nothing else, so the `verses_builder_config_freeze` (VL018) trigger is
// never engaged.
//
// FULLY INJECTABLE, on the `makeConfigCoreModel` / `finalizeIdFirstEligibleVerse`
// pattern already used in this repository: every effectful dependency arrives
// through `makeVerseLifecycleService`, so the whole guard matrix is unit-tested
// offline with fakes and no database. The default instance below is bound to the
// real modules and is what the routes import.
//
// What this module deliberately does NOT do:
//   - it does not touch memberships, subaccounts, works, resources or config;
//     archive is reversible precisely because it changes one column;
//   - it does not emit `verse_events`. That table is written only from inside
//     the Config Core apply RPCs; there is no JS-side writer, and inventing one
//     would mean touching Config Core. The owner audit log is the supported
//     durable record and is used instead.

import * as verseModel from "../verseModel.js";
import { logger as defaultLogger } from "../../shared/logger.js";
import { readVerseBuilderState } from "../configCore/configCoreModel.js";
import {
  recordOwnerAuditEvent,
  OWNER_AUDIT_ACTIONS,
} from "../controlPlane/ownerAuditService.js";
import { VERSE_STATUS, isTerminalVerseStatus } from "./verseLifecycleStatus.js";

export const LIFECYCLE_ERROR = Object.freeze({
  INVALID_VERSE_ID:   "invalid_verse_id",
  INVALID_ACTOR:      "invalid_actor",
  NOT_FOUND:          "verse_not_found",
  NOT_OWNER:          "not_verse_owner",
  PREDEFINED:         "predefined_verse",
  PINNED_LEGACY:      "pinned_legacy_verse",
  NOT_ARCHIVED:       "verse_not_archived",
  WRITE_FAILED:       "lifecycle_write_failed",
});

const HTTP_FOR_ERROR = Object.freeze({
  [LIFECYCLE_ERROR.INVALID_VERSE_ID]: 400,
  [LIFECYCLE_ERROR.INVALID_ACTOR]:    401,
  [LIFECYCLE_ERROR.NOT_FOUND]:        404,
  [LIFECYCLE_ERROR.NOT_OWNER]:        403,
  [LIFECYCLE_ERROR.PREDEFINED]:       403,
  [LIFECYCLE_ERROR.PINNED_LEGACY]:    409,
  [LIFECYCLE_ERROR.NOT_ARCHIVED]:     409,
  [LIFECYCLE_ERROR.WRITE_FAILED]:     500,
});

// Why a Verse was discarded. Recorded on the audit row; never shown to a user.
export const DISCARD_ORIGIN = Object.freeze({
  GENERATION_FAILURE: "generation_failure",
  REROLL:             "reroll",
  OPERATOR_CLEANUP:   "operator_cleanup",
});

export function httpStatusForLifecycleError(code) {
  return HTTP_FOR_ERROR[code] || 500;
}

function fail(code, message, extra = {}) {
  return { ok: false, code, message, httpStatus: httpStatusForLifecycleError(code), ...extra };
}

function numericId(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * @param {object} deps
 * @param {(id:any, opts?:object) => Promise<object|null>} deps.fetchVerseById
 * @param {(id:any, status:string) => Promise<any>}        deps.setVerseStatus
 * @param {(ownerId:any, statuses:string[]) => Promise<object[]>} deps.fetchOwnedVersesByStatus
 * @param {(id:any) => Promise<object>}                    deps.readVerseBuilderState
 * @param {(event:object) => Promise<any>}                 deps.recordOwnerAuditEvent
 * @param {object} [deps.logger]
 */
/**
 * Which inbox event each terminal status produces.
 *
 * `discarded` maps to `verse_removed` rather than a "discarded" word of its
 * own: discard is a platform-internal outcome (a failed generation, a reroll,
 * an account purge) and the concept is deliberately never surfaced to people.
 * What a member needs to know is that the Verse is gone.
 */
const LIFECYCLE_NOTICE_EVENT = Object.freeze({
  archived: "verse_archived",
  active: "verse_restored",
  discarded: "verse_removed",
});

export function makeVerseLifecycleService(deps) {
  const {
    fetchVerseById,
    setVerseStatus,
    fetchOwnedVersesByStatus,
    readVerseBuilderState: readBuilderState,
    recordOwnerAuditEvent: recordAudit,
    logger = defaultLogger,
  } = deps || {};

  for (const [name, fn] of Object.entries({
    fetchVerseById, setVerseStatus, fetchOwnedVersesByStatus,
    readVerseBuilderState: readBuilderState, recordOwnerAuditEvent: recordAudit,
  })) {
    if (typeof fn !== "function") throw new Error(`makeVerseLifecycleService: missing dep '${name}'`);
  }

  /**
   * Load a Verse for a lifecycle decision and run the guards that are identical
   * for every operation. Reads with `includeTerminal: true` — restore has to be
   * able to see an archived Verse, and an already-terminal Verse must produce an
   * idempotent no-op rather than a 404 that reads like "it never existed".
   */
  async function loadForLifecycle({ verseId, actorUserId, requireRecipeIdentity = true }) {
    const numericVerseId = numericId(verseId);
    if (numericVerseId === null) return fail(LIFECYCLE_ERROR.INVALID_VERSE_ID, "Invalid verse id");

    const numericActorId = numericId(actorUserId);
    if (numericActorId === null) return fail(LIFECYCLE_ERROR.INVALID_ACTOR, "Unauthorized");

    let verse;
    try {
      verse = await fetchVerseById(numericVerseId, { includeTerminal: true });
    } catch (err) {
      logger.error?.({ err, verseId: numericVerseId, where: "verseLifecycle.load" }, "Verse load failed");
      return fail(LIFECYCLE_ERROR.WRITE_FAILED, "Could not load the Verse");
    }
    if (!verse) return fail(LIFECYCLE_ERROR.NOT_FOUND, "Verse not found");

    // Ownership. A non-owner gets a distinct code from a stranger so the route
    // can answer 403 for a member who is simply not the owner, rather than
    // pretending the Verse does not exist to someone who can already see it.
    if (Number(verse.owner_user_id) !== numericActorId) {
      return fail(LIFECYCLE_ERROR.NOT_OWNER, "Only the Verse owner can change its lifecycle state");
    }

    // Predefined Verses are platform fixtures with no owner lifecycle at all.
    // `owner_user_id === null` is the older shape of the same fact; the ownership
    // check above already rejects it, and this keeps the reason honest.
    if (verse.is_predefined === true || verse.owner_user_id === null) {
      return fail(LIFECYCLE_ERROR.PREDEFINED, "Predefined Verses cannot be archived");
    }

    // Pinned-legacy = an eligible self-Verse with no usable recipe identity
    // (`configCoreModel.readVerseBuilderState`: no active `verse_recipe_instances`
    // row carrying both recipe_key and archetype_key). It is the same guard
    // `migrateVerseRecipeHandler` applies, and for the same reason: such a Verse
    // needs an explicit recovery, not a lifecycle transition layered on top of a
    // broken authority state.
    if (requireRecipeIdentity) {
      let builderState = null;
      try {
        builderState = await readBuilderState(numericVerseId);
      } catch (err) {
        logger.warn?.({ err, verseId: numericVerseId, where: "verseLifecycle.pinnedLegacyGuard" },
          "Could not read builder state for the pinned-legacy guard");
        return fail(LIFECYCLE_ERROR.WRITE_FAILED, "Could not verify Verse recipe identity");
      }
      if (builderState?.pinnedLegacy === true) {
        return fail(LIFECYCLE_ERROR.PINNED_LEGACY,
          "This Verse must complete an explicit pinned-legacy recovery before its lifecycle can change");
      }
    }

    return {
      ok: true,
      verse,
      currentStatus: String(verse.status || "").trim().toLowerCase(),
    };
  }

  async function writeStatus({ verse, nextStatus, actorUserId, actionType, summary, traceId, metadata }) {
    const verseId = Number(verse.verse_id);
    const before = String(verse.status || "").trim().toLowerCase();
    try {
      await setVerseStatus(verseId, nextStatus);
    } catch (err) {
      logger.error?.({ err, verseId, nextStatus, where: "verseLifecycle.setVerseStatus" },
        "Verse lifecycle status write failed");
      return fail(LIFECYCLE_ERROR.WRITE_FAILED, "Could not change the Verse lifecycle state");
    }

    // Audit is durable but never load-bearing: `recordOwnerAuditEvent` swallows
    // its own failures by design, and a lifecycle transition that succeeded must
    // not be reported as failed because the log was unavailable.
    try {
      await recordAudit({
        verseId,
        actorUserId,
        actionType,
        targetType: "verse",
        targetId: String(verseId),
        summary,
        beforeState: { status: before },
        afterState: { status: nextStatus },
        metadata: { slug: verse.slug || null, template_key: verse.template_key || null, ...(metadata || {}) },
        traceId,
      });
    } catch (err) {
      logger.warn?.({ err, verseId, where: "verseLifecycle.audit" }, "Lifecycle audit write failed");
    }

    // Tell the Verse's members. Until this existed, archive/restore/discard all
    // changed `verses.status` and notified nobody, so a Verse could disappear
    // from under the people using it with no signal at all.
    //
    // Fire-and-forget for the same reason the audit write above is: a lifecycle
    // transition that SUCCEEDED must not be reported as failed because a notice
    // could not be delivered. Only real transitions notify — re-archiving an
    // already-archived Verse changes nothing and should say nothing.
    if (before !== nextStatus) {
      // VERSE-B6S2 (B6-2.09): Main's Overview serves a per-user snapshot for
      // up to 45 s. An archive or restore drops every snapshot this process
      // holds, so the Verse leaves (or returns to) Overview at once here,
      // for the owner who just acted and for its members. Other replicas'
      // snapshots expire within their 45 s. Best effort, like the notice.
      try {
        const { invalidateSnapshotCache } = await import("../../roraArch/services/recommendationService.js");
        invalidateSnapshotCache();
      } catch (err) {
        logger.warn?.({ err, verseId, nextStatus, where: "verseLifecycle.snapshot" }, "Overview snapshot invalidation failed");
      }
      const eventType = LIFECYCLE_NOTICE_EVENT[nextStatus];
      if (eventType) {
        try {
          const { emitVerseLifecycleChanged } = await import("../../roraArch/services/inboxService.js");
          await emitVerseLifecycleChanged({
            eventType,
            verseId,
            verseName: verse.compiled_payload?.name || null,
            verseSlug: verse.slug || null,
            actorUserId: Number(actorUserId),
          });
        } catch (err) {
          logger.warn?.({ err, verseId, nextStatus, where: "verseLifecycle.notice" },
            "Lifecycle notice fan-out failed");
        }
      }
    }

    return {
      ok: true,
      verseId,
      slug: verse.slug || null,
      previousStatus: before,
      status: nextStatus,
      changed: before !== nextStatus,
    };
  }

  /**
   * Archive — owner-initiated, reversible, preserves everything.
   *
   * Idempotent: archiving an already-archived Verse succeeds and reports
   * `changed: false`. Archiving a DISCARDED Verse is refused as not-found: a
   * discarded Verse is not the owner's to manage and naming it would leak the
   * concept into the product surface.
   */
  async function archiveVerse({ verseId, actorUserId, traceId = null, reason = null } = {}) {
    const loaded = await loadForLifecycle({ verseId, actorUserId });
    if (!loaded.ok) return loaded;
    const { verse, currentStatus } = loaded;

    if (currentStatus === VERSE_STATUS.ARCHIVED) {
      return { ok: true, verseId: Number(verse.verse_id), slug: verse.slug || null,
        previousStatus: currentStatus, status: VERSE_STATUS.ARCHIVED, changed: false };
    }
    if (isTerminalVerseStatus(currentStatus)) {
      return fail(LIFECYCLE_ERROR.NOT_FOUND, "Verse not found");
    }

    return writeStatus({
      verse,
      nextStatus: VERSE_STATUS.ARCHIVED,
      actorUserId: Number(actorUserId),
      actionType: OWNER_AUDIT_ACTIONS.LIFECYCLE_ARCHIVED,
      summary: `Owner archived the Verse${verse.slug ? ` (${verse.slug})` : ""}`,
      traceId,
      metadata: reason ? { reason: String(reason).slice(0, 200) } : null,
    });
  }

  /**
   * Restore — the inverse of archive, and ONLY of archive.
   *
   * A discarded Verse is not restorable: the platform threw it away, the owner
   * did not put it aside, and reroll depends on the replaced Verse staying gone.
   */
  async function restoreVerse({ verseId, actorUserId, traceId = null } = {}) {
    const loaded = await loadForLifecycle({ verseId, actorUserId });
    if (!loaded.ok) return loaded;
    const { verse, currentStatus } = loaded;

    if (currentStatus === VERSE_STATUS.ACTIVE) {
      return { ok: true, verseId: Number(verse.verse_id), slug: verse.slug || null,
        previousStatus: currentStatus, status: VERSE_STATUS.ACTIVE, changed: false };
    }
    if (currentStatus !== VERSE_STATUS.ARCHIVED) {
      // Includes `discarded`, and the never-written `deleted`/`removed`.
      return fail(LIFECYCLE_ERROR.NOT_ARCHIVED, "This Verse is not archived");
    }

    return writeStatus({
      verse,
      nextStatus: VERSE_STATUS.ACTIVE,
      actorUserId: Number(actorUserId),
      actionType: OWNER_AUDIT_ACTIONS.LIFECYCLE_RESTORED,
      summary: `Owner restored the Verse${verse.slug ? ` (${verse.slug})` : ""}`,
      traceId,
    });
  }

  /**
   * Discard — the generation-failure and reroll path.
   *
   * Called server-side only. It is owner-gated all the same: the translation
   * layer runs inside the authenticated owner's request, so the actor is always
   * the Verse's owner and the same guards apply. `requireRecipeIdentity` is
   * FALSE here on purpose — a generation that failed before its recipe instance
   * existed is exactly the litter this operation is for, and refusing to clean
   * it up because it is pinned-legacy would defeat the point.
   */
  async function discardVerse({
    verseId,
    actorUserId,
    origin = DISCARD_ORIGIN.GENERATION_FAILURE,
    traceId = null,
    detail = null,
  } = {}) {
    const loaded = await loadForLifecycle({ verseId, actorUserId, requireRecipeIdentity: false });
    if (!loaded.ok) return loaded;
    const { verse, currentStatus } = loaded;

    if (currentStatus === VERSE_STATUS.DISCARDED) {
      return { ok: true, verseId: Number(verse.verse_id), slug: verse.slug || null,
        previousStatus: currentStatus, status: VERSE_STATUS.DISCARDED, changed: false };
    }

    return writeStatus({
      verse,
      nextStatus: VERSE_STATUS.DISCARDED,
      actorUserId: Number(actorUserId),
      actionType: OWNER_AUDIT_ACTIONS.LIFECYCLE_DISCARDED,
      summary: `Verse discarded (${origin})${verse.slug ? ` — ${verse.slug}` : ""}`,
      traceId,
      metadata: {
        origin: String(origin || "unknown").slice(0, 64),
        ...(detail ? { detail: String(detail).slice(0, 500) } : {}),
      },
    });
  }

  /**
   * The owner's archived list — what `restoreVerse` can act on.
   *
   * `archived` ONLY. Discarded Verses are never listed: that is the whole reason
   * the two states are distinct values rather than one flag.
   */
  async function listArchivedVerses({ actorUserId } = {}) {
    const numericActorId = numericId(actorUserId);
    if (numericActorId === null) return fail(LIFECYCLE_ERROR.INVALID_ACTOR, "Unauthorized");
    const rows = await fetchOwnedVersesByStatus(numericActorId, [VERSE_STATUS.ARCHIVED]);
    return { ok: true, verses: Array.isArray(rows) ? rows : [] };
  }

  return { archiveVerse, restoreVerse, discardVerse, listArchivedVerses };
}

// The default instance, bound to the real authorities. Routes and the
// translation layer import these named functions; tests build their own.
export const verseLifecycleService = makeVerseLifecycleService({
  fetchVerseById: verseModel.fetchVerseById,
  setVerseStatus: verseModel.setVerseStatus,
  fetchOwnedVersesByStatus: verseModel.fetchOwnedVersesByStatus,
  readVerseBuilderState,
  recordOwnerAuditEvent,
});

export const { archiveVerse, restoreVerse, discardVerse, listArchivedVerses } = verseLifecycleService;
