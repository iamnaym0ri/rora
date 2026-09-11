// COMMAND PANEL V2 — Phase 5b. The moderation service, as a bound consumer.
//
// This is the fire truck. It attaches to a Verse's hydrant, asks for the
// `content` class, evaluates what comes out, files findings through the
// canonical moderation writer, publishes a summary back through the outlet, and
// acknowledges what it finished.
//
// IT DOES NOT KNOW WHAT RECIPE IT IS DRAWING FROM. Not by discipline — by
// construction. The producer does not even SELECT `recipe_key` or
// `recipe_instance_id`, so there is nothing here to branch on. A post from a
// Reader archive and a post from a Showcase wall arrive identical.
//
// ─── THE ONE RULE THAT MAKES "UNREVIEWED IS NOT APPROVED" TRUE ─────────────
//
// The cursor advances through the last CONTIGUOUSLY COMPLETED item, and nothing
// further. An item is completed when it has been resolved, classified, and — if
// the classification calls for one — had its finding filed. The first item that
// is not completed stops the acknowledgement, and every item behind it is
// re-offered on the next pull.
//
// One rule, and every failure mode falls out of it:
//
//   * image classifier has not answered yet → PENDING → cursor stops there;
//   * verdict store unreachable            → UNAVAILABLE → cursor stops;
//   * finding could not be filed           → not completed → cursor stops;
//   * item deleted before review           → DECIDED (gone) → cursor passes;
//   * database read failed                 → UNRESOLVED → cursor stops.
//
// A stalled cursor is loud: `moderation.awaiting_review` rises,
// `moderation.classifier_state` is not `ready`, and the tap's own posture is
// visible in the panel read. Nothing is ever marked clean because it could not
// be looked at.
//
// ─── WHAT IT DELIBERATELY DOES NOT DO ──────────────────────────────────────
//
// It performs NO automatic destructive action. See §F of the phase report: the
// platform floor already takes down hard violations without a human — at write
// time in `moderationArch/decisionService`, and at embed time in the worker's
// image scanner — with their own thresholds, their own audit and their own
// appeal path. A second unattended remover, running per Verse behind a binding
// an owner can detach, would be a takedown authority that disagrees with the
// first one and that nobody could reason about. What this service adds is the
// queue: a finding, in `open`, in front of a person.

import { logger as defaultLogger } from "../../shared/logger.js";
import { serviceOutlet as defaultOutlet } from "../serviceOutlet/serviceOutletService.js";
import { DATA_CLASS, PULL_STATE, RESULT_BUCKET_KIND } from "../serviceOutlet/serviceOutletContract.js";
import { VALUE_STATE } from "../../roraArch/contracts/valueState.js";
import { moderationContentResolver as defaultResolver, RESOLUTION } from "./moderationContentResolver.js";
import { moderationClassifier as defaultClassifier, VERDICT } from "./moderationClassifier.js";
import { moderationFindingWriter as defaultFindingWriter, FILING_STATE } from "./moderationFindingWriter.js";
import {
  CLASSIFIER_STATE,
  MODERATION_RESULT,
  MODERATION_SERVICE_KEY,
} from "./moderationServiceDeclaration.js";

const CONTENT_EVENT_CHANGE = Object.freeze({
  CREATED: "created",
  UPDATED: "updated",
  REMOVED: "removed",
});

export function createModerationServiceRunner({
  outlet = defaultOutlet,
  resolver = defaultResolver,
  classifier = defaultClassifier,
  findingWriter = defaultFindingWriter,
  logger = defaultLogger,
  clock = () => new Date(),
} = {}) {
  const nowIso = () => new Date(clock()).toISOString();

  function okResult(resultKey, value, computedAt, coversFrom, coversTo) {
    return {
      resultKey,
      bucketKind: RESULT_BUCKET_KIND.CURRENT,
      valueState: VALUE_STATE.OK,
      value,
      computedAt,
      coversFrom,
      coversTo,
    };
  }

  function unavailableResult(resultKey, reason, computedAt) {
    return {
      resultKey,
      bucketKind: RESULT_BUCKET_KIND.CURRENT,
      valueState: VALUE_STATE.UNAVAILABLE,
      reason,
      computedAt,
    };
  }

  /**
   * Process one item.
   *
   * Returns `{ completed, outcome }`. `completed: false` is what stops the
   * cursor, and the outcome says why in a word the summary can count.
   */
  async function reviewItem({ verseId, item }) {
    const contentKind = item?.targetKey || null;
    const contentId = item?.metadata?.content_id ?? null;
    const change = item?.metadata?.content_change ?? null;

    if (!contentKind || !contentId) {
      // A malformed event is not a reason to stop forever. It is decided —
      // there is nothing here to review — and it is logged.
      logger.warn({ verseId, seq: item?.seq }, "Content event carries no resolvable coordinate");
      return { completed: true, outcome: "unreviewable" };
    }

    // A removal event needs no classification: the item is gone by definition,
    // and evaluating it would be evaluating something nobody can see.
    if (change === CONTENT_EVENT_CHANGE.REMOVED) {
      return { completed: true, outcome: "removed" };
    }

    const resolved = await resolver.resolve({ verseId, contentKind, contentId });
    if (resolved.state === RESOLUTION.UNRESOLVED) {
      return { completed: false, outcome: "unresolved", reason: resolved.code };
    }
    if (resolved.state === RESOLUTION.GONE) {
      // Decided: the content stopped existing between the event and the review.
      // A pending finding would point at nothing, so none is filed.
      return { completed: true, outcome: "removed" };
    }

    const verdict = await classifier.classify({ contentKind, item: resolved.item });

    if (verdict.verdict === VERDICT.PENDING) {
      return { completed: false, outcome: "pending", reason: verdict.reason };
    }
    if (verdict.verdict === VERDICT.UNAVAILABLE) {
      return { completed: false, outcome: "unavailable", reason: verdict.reason };
    }
    if (verdict.verdict === VERDICT.CLEAN) {
      return { completed: true, outcome: "clean" };
    }

    const filed = await findingWriter.fileFinding({
      verseId,
      contentKind,
      contentId,
      verdict,
    });
    if (filed.state === FILING_STATE.FILED) return { completed: true, outcome: "filed" };
    if (filed.state === FILING_STATE.DUPLICATE) return { completed: true, outcome: "duplicate" };
    // FAILED means the finding did not land — a refused write, or a dedupe read
    // that could not answer. The item is not completed, so the cursor does not
    // pass it and nothing is lost.
    //
    // PHASE 5b.1 — `unconfigured` used to be reachable here and is gone. It
    // existed only because `reporter_user_id` was NOT NULL and an operator had
    // to supply an account for the service to borrow; the migration removed the
    // constraint, so there is no longer a state in which a finding cannot be
    // filed for want of an identity.
    return { completed: false, outcome: filed.state, reason: filed.reason };
  }

  /**
   * One full cycle for one Verse: pull, review, publish, acknowledge.
   *
   * Never throws. Every non-served pull state is passed straight through, so a
   * caller can tell a throttle from a gap from a refusal without inspecting
   * anything.
   */
  async function runOnce({ verseId }) {
    const startedAt = nowIso();

    const pull = await outlet.pull({
      verseId,
      serviceKey: MODERATION_SERVICE_KEY,
      classKey: DATA_CLASS.CONTENT,
    });

    if (!pull.ok) {
      return { ok: false, state: PULL_STATE.REFUSED, reason: pull.reason, reviewed: 0 };
    }
    if (pull.state === PULL_STATE.THROTTLED || pull.state === PULL_STATE.GAP) {
      return { ok: true, state: pull.state, reviewed: 0, retryAfterMs: pull.retryAfterMs ?? null };
    }

    const items = Array.isArray(pull.items) ? pull.items : [];
    const tally = {
      clean: 0, filed: 0, duplicate: 0, removed: 0, unreviewable: 0,
      pending: 0, unavailable: 0, unresolved: 0, failed: 0,
    };

    // THE CONTIGUOUS PREFIX. `acknowledgeThrough` only ever moves while items
    // keep completing; the first incomplete item ends it, and everything after
    // it stays unacknowledged even if it would have succeeded. Reviewing ahead
    // and acknowledging behind would silently reorder the stream.
    let acknowledgeThrough = null;
    let contiguous = true;
    let blockedBy = null;

    for (const item of items) {
      const review = await reviewItem({ verseId, item });
      const outcome = review.outcome === FILING_STATE.FAILED ? "failed" : review.outcome;
      if (Object.hasOwn(tally, outcome)) tally[outcome] += 1;

      if (contiguous && review.completed) {
        acknowledgeThrough = item;
      } else if (contiguous) {
        contiguous = false;
        blockedBy = { seq: item.seq, outcome, reason: review.reason ?? null };
      }
    }

    // ── Publish the summary ────────────────────────────────────────────────
    // Verse-scoped, keyed, three-state. PER-ITEM findings are NOT here: they
    // live in `verse_moderation_reports`, which already owns them.
    const reviewed = tally.clean + tally.filed + tally.duplicate + tally.removed + tally.unreviewable;
    const awaiting = items.length - reviewed;
    const computedAt = nowIso();

    const probe = await classifier.probe();
    const classifierState = !probe.ok
      ? CLASSIFIER_STATE.UNAVAILABLE
      : (tally.pending > 0 || tally.unavailable > 0 || tally.failed > 0)
        ? CLASSIFIER_STATE.DEGRADED
        : CLASSIFIER_STATE.READY;

    const results = [
      okResult(MODERATION_RESULT.REVIEWED, reviewed, computedAt, startedAt, computedAt),
      okResult(MODERATION_RESULT.AWAITING, awaiting, computedAt, startedAt, computedAt),
      okResult(MODERATION_RESULT.FINDINGS, tally.filed, computedAt, startedAt, computedAt),
      okResult(MODERATION_RESULT.CLASSIFIER, classifierState, computedAt, startedAt, computedAt),
      // "Last reviewed" is only true if something WAS reviewed. Stamping the
      // clock on a cycle that reviewed nothing would be the plausible-value
      // failure Phase 4 removed — it would read as "reviewed just now" during
      // an outage. An unavailable envelope with a reason is the honest answer.
      reviewed > 0
        ? okResult(MODERATION_RESULT.LAST_REVIEWED_AT, Date.parse(computedAt), computedAt, startedAt, computedAt)
        : unavailableResult(MODERATION_RESULT.LAST_REVIEWED_AT, "nothing_reviewed", computedAt),
    ];

    const published = await outlet.publishResults({
      verseId,
      serviceKey: MODERATION_SERVICE_KEY,
      results,
    });
    if (!published.ok) {
      logger.warn({ verseId, reason: published.reason }, "Moderation summary publish refused");
    }

    // ── Acknowledge the contiguous prefix ──────────────────────────────────
    let acknowledged = null;
    if (acknowledgeThrough) {
      const ack = await outlet.acknowledge({
        verseId,
        serviceKey: MODERATION_SERVICE_KEY,
        classKey: DATA_CLASS.CONTENT,
        position: { seq: acknowledgeThrough.seq, at: acknowledgeThrough.occurredAt, id: acknowledgeThrough.id },
      });
      if (!ack.ok) {
        logger.warn({ verseId, reason: ack.reason }, "Moderation cursor acknowledgement refused");
      } else {
        acknowledged = { seq: ack.cursorSeq, at: ack.cursorAt };
      }
    }

    return {
      ok: true,
      state: pull.state,
      served: items.length,
      reviewed,
      awaiting,
      tally,
      classifierState,
      acknowledged,
      blockedBy,
      moreAvailable: pull.moreAvailable === true,
      publishedResults: published.ok ? results.length : 0,
    };
  }

  return Object.freeze({ runOnce, reviewItem });
}

export const moderationServiceRunner = createModerationServiceRunner();
