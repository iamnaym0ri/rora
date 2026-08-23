// COMMAND PANEL V2 — Phase 5a. The hydrant.
//
// A Verse exposes a fixed connection point. A service attaches, asks for the
// class it needs, computes, and hands results back through the same point. The
// service never knows what recipe it is drawing from.
//
// PULL, NEVER PUSH. Nothing here delivers, queues or retries. Flow exists only
// while the hydrant chooses to answer, which is what makes revocation a refusal
// rather than an unsubscribe, and what makes "a service that dies takes nothing
// with it" structurally true instead of carefully engineered: there is no
// subscription to unwind, no in-flight delivery to drain, and no endpoint left
// behind.
//
// THE TAP HAS NO HTTP SURFACE. A service is an in-process consumer of this
// module. It does not authenticate to a Verse over the network, so there is no
// service credential to rotate, no external identity to revoke, and nothing
// exposed when a service goes away — four systems the owner's model says should
// not exist, all of which would only be reached by code already running in this
// process. The only HTTP is the owner-facing management and result read, and
// that is an ACTOR question answered by Phase 1's shared authority.
//
// The decision logic lives in `serviceOutletContract.js` and is pure. This
// module is orchestration: read state, ask the contract, write the outcome.

import { logger as defaultLogger } from "../../shared/logger.js";
import { VALUE_STATE } from "../../roraArch/contracts/valueState.js";
import {
  ATTACHMENT_MODE,
  BINDING_ACTION,
  BINDING_STATE,
  OUTLET_REFUSAL,
  OUTLET_SCHEMA_VERSION,
  PULL_STATE,
  RESULT_BUCKET_KIND,
  RESULT_KIND,
  TAP_OUTCOME,
  authorizeBindingWrite,
  dataClassDescriptor,
  declaredStatementFor,
  deriveTapHealth,
  normalizeResultInput,
  planAcknowledgement,
  planPull,
  planTransition,
  resultEnvelope,
} from "./serviceOutletContract.js";
import { outletProducers } from "./serviceOutletProducers.js";
import { OUTLET_STORE_ABSENT, serviceOutletModel } from "./serviceOutletModel.js";
import { PRODUCTION_SERVICE_REGISTRY } from "./serviceRegistry.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const BUCKET_RETENTION_MS = Object.freeze({
  hour: 400 * DAY_MS,
  day: 1095 * DAY_MS,
});

function refused(reason, extra = {}) {
  return Object.freeze({ ok: false, state: PULL_STATE.REFUSED, reason, ...extra });
}

function bindingView(row) {
  if (!row) return null;
  return Object.freeze({
    verseId: Number(row.verse_id),
    serviceKey: String(row.service_key),
    serviceVersion: String(row.service_version),
    outletSchemaVersion: Number(row.outlet_schema_version),
    attachmentMode: String(row.attachment_mode),
    state: String(row.state),
    grantedClasses: Object.freeze([...(row.granted_classes || [])].map(String)),
    attachedAt: row.attached_at ?? null,
    attachedBy: row.attached_by ?? null,
    stateChangedAt: row.state_changed_at ?? null,
    lastOutcome: row.last_outcome ?? null,
    lastServedAt: row.last_served_at ?? null,
    lastResultAt: row.last_result_at ?? null,
    lastResultOutcome: row.last_result_outcome ?? null,
    consecutiveFailures: Number(row.consecutive_failures || 0),
  });
}

/**
 * One stored result as a surface reads it. The label and kind travel with the
 * DECLARATION, never with panel code — and so, since Phase 5d, does a
 * statement's prose: a `state` result whose token names a declared statement
 * carries that statement's text, category and evidence keys as data. A panel
 * renders it the way it renders a label. It never composes a sentence and never
 * looks one up by service name.
 */
// PostgREST returns a timestamptz as `2026-08-10T10:00:00+00:00`; the service
// wrote `2026-08-10T10:00:00.000Z`. One canonical form leaves here, so a
// consumer keying on a timestamp it published gets the string it published.
function canonicalIso(value) {
  if (value == null) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : String(value);
}

function resultView(declaration, entry) {
  const declared = declaration?.results.find((r) => r.resultKey === entry.result_key) || null;
  const envelope = resultEnvelope(entry);
  const statement = declared?.kind === RESULT_KIND.STATE && envelope.state === VALUE_STATE.OK
    ? declaredStatementFor(declaration, entry.result_key, envelope.value)
    : null;
  return Object.freeze({
    resultKey: entry.result_key,
    label: declared?.label ?? entry.result_key,
    kind: entry.result_kind,
    bucketKind: entry.bucket_kind,
    bucketStart: canonicalIso(entry.bucket_start),
    envelope,
    computedAt: canonicalIso(entry.computed_at),
    coversFrom: canonicalIso(entry.covers_from),
    coversTo: canonicalIso(entry.covers_to),
    declared: declared != null,
    statement: statement
      ? Object.freeze({
        text: statement.text,
        category: statement.category,
        evidence: statement.evidence,
        about: statement.about,
      })
      : null,
  });
}

function tapView(row) {
  if (!row) return null;
  return Object.freeze({
    classKey: String(row.class_key),
    // PHASE 5b — the authoritative position is the sequence; the timestamps are
    // kept beside it for the replay window, the panel and `deriveTapHealth`.
    cursorSeq: row.cursor_seq == null ? null : Number(row.cursor_seq),
    servedThroughSeq: row.served_through_seq == null ? null : Number(row.served_through_seq),
    cursorAt: row.cursor_at ?? null,
    cursorId: row.cursor_id ?? null,
    servedThroughAt: row.served_through_at ?? null,
    servedThroughId: row.served_through_id ?? null,
    lastServedAt: row.last_served_at ?? null,
    lastOutcome: row.last_outcome ?? null,
    gapAcknowledgedAt: row.gap_acknowledged_at ?? null,
    gapMissedFrom: row.gap_missed_from ?? null,
    gapMissedThrough: row.gap_missed_through ?? null,
    maxBatch: row.max_batch ?? null,
    minPullIntervalMs: row.min_pull_interval_ms ?? null,
  });
}

export function createServiceOutlet({
  model = serviceOutletModel,
  registry = PRODUCTION_SERVICE_REGISTRY,
  producers = outletProducers,
  logger = defaultLogger,
  clock = () => new Date(),
  safetyLagMs,
} = {}) {
  const nowIso = () => new Date(clock()).toISOString();

  async function loadTap({ verseId, serviceKey, classKey }) {
    const read = await model.readTap({ verseId, serviceKey, classKey });
    if (!read.ok) return read;
    return { ok: true, tap: tapView(read.tap) };
  }

  async function writeTap(patch) {
    const write = await model.upsertTap(patch);
    if (!write.ok) {
      logger.error({ where: "serviceOutlet.writeTap", code: write.code }, "Outlet tap write failed");
    }
    return write;
  }

  // ── The tap ───────────────────────────────────────────────────────────────

  /**
   * Serve the next batch for one class, or say why not.
   *
   * Every non-served answer is NAMED. Nothing returns an empty batch to mean
   * "you may not"; a refusal, a throttle and a genuine "nothing new" are three
   * different facts and a consumer that cannot tell them apart cannot behave
   * correctly.
   */
  async function pull({ verseId, serviceKey, classKey }) {
    const declaration = registry.resolve(serviceKey);
    if (!declaration) return refused(OUTLET_REFUSAL.UNKNOWN_SERVICE);

    const bindingRead = await model.readBinding({ verseId, serviceKey });
    if (!bindingRead.ok) {
      return refused(bindingRead.code === OUTLET_STORE_ABSENT
        ? OUTLET_STORE_ABSENT
        : "binding_read_failed");
    }
    const binding = bindingView(bindingRead.binding);

    const tapRead = binding
      ? await loadTap({ verseId, serviceKey, classKey })
      : { ok: true, tap: null };
    if (!tapRead.ok) return refused("tap_read_failed");

    const plan = planPull({
      declaration,
      binding,
      tap: tapRead.tap,
      classKey,
      now: clock,
      ...(safetyLagMs == null ? {} : { safetyLagMs }),
    });

    if (plan.state === PULL_STATE.REFUSED) {
      if (binding) {
        await model.recordBindingOutcome({
          verseId, serviceKey, lastOutcome: TAP_OUTCOME.REFUSED,
        });
      }
      return refused(plan.reason, { classKey: plan.classKey });
    }

    if (plan.state === PULL_STATE.THROTTLED) {
      // Deliberately does NOT stamp `last_served_at`: extending the window on a
      // refused pull would let a hot-looping service throttle itself forever.
      return Object.freeze({
        ok: true, state: PULL_STATE.THROTTLED, classKey: plan.classKey,
        retryAfterMs: plan.retryAfterMs, items: [],
      });
    }

    if (plan.state === PULL_STATE.GAP) {
      await writeTap({
        verse_id: Number(verseId), service_key: String(serviceKey), class_key: plan.classKey,
        last_served_at: nowIso(), last_outcome: TAP_OUTCOME.GAP,
      });
      await model.recordBindingOutcome({ verseId, serviceKey, lastOutcome: TAP_OUTCOME.GAP });
      return Object.freeze({
        ok: true, state: PULL_STATE.GAP, classKey: plan.classKey, items: [],
        cursorAt: plan.cursorAt,
        oldestAvailableAt: plan.oldestAvailableAt,
        missedFrom: plan.missedFrom,
        missedThrough: plan.missedThrough,
        message: "This tap is older than the replay window. Acknowledge the gap to resume; the missed range will not be served.",
      });
    }

    if (plan.state === PULL_STATE.EMPTY) {
      await writeTap({
        verse_id: Number(verseId), service_key: String(serviceKey), class_key: plan.classKey,
        last_served_at: nowIso(), last_outcome: TAP_OUTCOME.EMPTY,
      });
      await model.recordBindingOutcome({
        verseId, serviceKey, lastOutcome: TAP_OUTCOME.EMPTY, lastServedAt: nowIso(),
      });
      return Object.freeze({ ok: true, state: PULL_STATE.EMPTY, classKey: plan.classKey, items: [] });
    }

    const produced = await producers.read({
      classKey: plan.classKey,
      verseId,
      from: plan.from,
      fromSeq: plan.fromSeq,
      through: plan.through,
      limit: plan.limits.maxBatch,
    });
    if (!produced.ok) {
      await model.recordBindingOutcome({ verseId, serviceKey, lastOutcome: TAP_OUTCOME.REFUSED });
      return refused(produced.code === OUTLET_STORE_ABSENT ? OUTLET_STORE_ABSENT : "producer_read_failed", {
        classKey: plan.classKey,
      });
    }

    const items = produced.items;
    const last = items.at(-1) || null;
    const outcome = items.length === 0 ? TAP_OUTCOME.EMPTY : TAP_OUTCOME.SERVED;
    const servedAt = nowIso();

    // PHASE 5c — `cursor_id` / `served_through_id` are UUID columns, and they
    // hold a producer's ROW identity. A bucket-positioned class has no such row:
    // its position names a whole bucket, and its item id is a composite string
    // that no uuid column could store. The descriptor says which kind of
    // position a class uses, so this reads the answer from the contract rather
    // than sniffing the shape of a value.
    const positionsOnBuckets = dataClassDescriptor(plan.classKey)?.positionKind === "bucket";

    await writeTap({
      verse_id: Number(verseId),
      service_key: String(serviceKey),
      class_key: plan.classKey,
      last_served_at: servedAt,
      last_outcome: outcome,
      ...(last
        ? {
          served_through_seq: last.seq,
          served_through_at: last.occurredAt,
          ...(positionsOnBuckets ? {} : { served_through_id: last.id }),
        }
        : {}),
    });
    await model.recordBindingOutcome({
      verseId, serviceKey, lastOutcome: outcome, lastServedAt: servedAt,
    });

    return Object.freeze({
      ok: true,
      state: items.length === 0 ? PULL_STATE.EMPTY : PULL_STATE.READY,
      classKey: plan.classKey,
      items,
      // What the service must acknowledge to advance. There is no other way to
      // move the cursor, and it cannot be moved past this. `seq` is the
      // position; `at` rides along so the stored cursor keeps a real timestamp.
      throughCursor: last ? Object.freeze({ seq: last.seq, at: last.occurredAt, id: last.id }) : null,
      moreAvailable: produced.truncated === true,
      servedThrough: plan.through,
    });
  }

  /**
   * Advance the cursor. At-least-once delivery is a property of this being the
   * only mover, and of the position having to lie inside the batch just served.
   */
  async function acknowledge({ verseId, serviceKey, classKey, position }) {
    const declaration = registry.resolve(serviceKey);
    if (!declaration) return refused(OUTLET_REFUSAL.UNKNOWN_SERVICE);
    const tapRead = await loadTap({ verseId, serviceKey, classKey });
    if (!tapRead.ok) return refused("tap_read_failed");

    const plan = planAcknowledgement({ tap: tapRead.tap, position });
    if (!plan.ok) return refused(plan.reason, { classKey: String(classKey) });

    const positionsOnBuckets = dataClassDescriptor(String(classKey))?.positionKind === "bucket";
    const write = await writeTap({
      verse_id: Number(verseId),
      service_key: String(serviceKey),
      class_key: String(classKey),
      cursor_seq: plan.cursorSeq,
      cursor_at: plan.cursorAt,
      // See `pull`: a bucket position has no row id, and forcing one into a uuid
      // column would fail the write that records a service's only progress.
      cursor_id: positionsOnBuckets || position?.id == null ? null : String(position.id),
    });
    if (!write.ok) return refused("tap_write_failed", { classKey: String(classKey) });
    return Object.freeze({
      ok: true, classKey: String(classKey), cursorSeq: plan.cursorSeq, cursorAt: plan.cursorAt,
    });
  }

  /**
   * A service that was away past the replay window is told so and must say it
   * understood. Acknowledging moves the cursor to the oldest available point AND
   * leaves the Verse holding the receipt: what was missed, and when it was
   * written off.
   */
  async function acknowledgeGap({ verseId, serviceKey, classKey }) {
    const declaration = registry.resolve(serviceKey);
    if (!declaration) return refused(OUTLET_REFUSAL.UNKNOWN_SERVICE);
    const bindingRead = await model.readBinding({ verseId, serviceKey });
    if (!bindingRead.ok) return refused("binding_read_failed");
    const tapRead = await loadTap({ verseId, serviceKey, classKey });
    if (!tapRead.ok) return refused("tap_read_failed");

    const plan = planPull({
      declaration,
      binding: bindingView(bindingRead.binding),
      tap: tapRead.tap ? { ...tapRead.tap, lastServedAt: null } : null,
      classKey,
      now: clock,
      ...(safetyLagMs == null ? {} : { safetyLagMs }),
    });
    if (plan.state === PULL_STATE.REFUSED) return refused(plan.reason, { classKey: String(classKey) });
    if (plan.state !== PULL_STATE.GAP) {
      return refused(OUTLET_REFUSAL.INVALID_TRANSITION, { classKey: String(classKey) });
    }

    const write = await writeTap({
      verse_id: Number(verseId),
      service_key: String(serviceKey),
      class_key: plan.classKey,
      cursor_at: plan.oldestAvailableAt,
      // The position is dropped with the clamp: a sequence identifies a row at
      // the ORIGINAL position and means nothing at the window edge. The next
      // pull therefore starts from the window floor, which is a date.
      cursor_seq: null,
      cursor_id: null,
      last_outcome: null,
      gap_acknowledged_at: nowIso(),
      gap_missed_from: plan.missedFrom,
      gap_missed_through: plan.missedThrough,
    });
    if (!write.ok) return refused("tap_write_failed", { classKey: plan.classKey });
    return Object.freeze({
      ok: true,
      classKey: plan.classKey,
      cursorAt: plan.oldestAvailableAt,
      missedFrom: plan.missedFrom,
      missedThrough: plan.missedThrough,
    });
  }

  // ── The return path ───────────────────────────────────────────────────────

  /**
   * Results land in storage the Verse owns, in the three-state envelope the
   * panel already renders. A service cannot publish a key it did not declare,
   * because a value with no declared label is exactly the unlabelled numeric
   * approximation Phase 4 removed.
   */
  async function publishResults({ verseId, serviceKey, results }) {
    const declaration = registry.resolve(serviceKey);
    if (!declaration) return refused(OUTLET_REFUSAL.UNKNOWN_SERVICE);

    const bindingRead = await model.readBinding({ verseId, serviceKey });
    if (!bindingRead.ok) return refused("binding_read_failed");
    const binding = bindingView(bindingRead.binding);
    if (!binding) return refused(OUTLET_REFUSAL.NOT_ATTACHED);
    if (binding.state === BINDING_STATE.PAUSED) return refused(OUTLET_REFUSAL.BINDING_PAUSED);
    if (binding.state !== BINDING_STATE.ACTIVE) return refused(OUTLET_REFUSAL.BINDING_DETACHED);

    const input = Array.isArray(results) ? results : [];
    if (input.length === 0) return refused(OUTLET_REFUSAL.INVALID_RESULT);

    const rows = [];
    for (const entry of input) {
      const normalized = normalizeResultInput({ declaration, input: entry });
      // The whole batch is refused rather than partially written: a half-applied
      // result set would leave the panel showing a mixture nobody can reason
      // about, and the service can simply retry.
      if (!normalized.ok) return refused(normalized.reason);
      const { result } = normalized;
      const retainUntil = result.bucketKind === RESULT_BUCKET_KIND.CURRENT
        ? null
        : new Date(Date.parse(result.bucketStart) + BUCKET_RETENTION_MS[result.bucketKind]).toISOString();
      rows.push({
        verse_id: Number(verseId),
        service_key: declaration.serviceKey,
        result_key: result.resultKey,
        result_kind: result.kind,
        bucket_kind: result.bucketKind,
        bucket_start: result.bucketStart,
        value_state: result.valueState,
        reason: result.reason,
        value_numeric: result.valueNumeric,
        value_state_token: result.valueToken,
        computed_at: result.computedAt,
        covers_from: result.coversFrom,
        covers_to: result.coversTo,
        retain_until: retainUntil,
      });
    }

    const write = await model.upsertResults(rows);
    const at = nowIso();
    if (!write.ok) {
      await model.recordBindingOutcome({
        verseId, serviceKey, lastResultAt: at, lastResultOutcome: "failed",
        consecutiveFailures: binding.consecutiveFailures + 1,
      });
      return refused(write.code === OUTLET_STORE_ABSENT ? OUTLET_STORE_ABSENT : "result_write_failed");
    }
    await model.recordBindingOutcome({
      verseId, serviceKey, lastResultAt: at, lastResultOutcome: "ok", consecutiveFailures: 0,
    });
    return Object.freeze({ ok: true, written: rows.length, computedAt: at });
  }

  /**
   * PHASE 5d — a service reads back what IT published.
   *
   * WHY THIS EXISTS. The tap is a stream: a closed bucket is served once and the
   * cursor advances on acknowledgement. A service that compares a window against
   * the Verse's own past therefore has to hold that past somewhere, and the only
   * honest place is the Verse-owned, three-state, retained result store it
   * already publishes into — bucketed results, which 5a designed and nobody had
   * used. This is the read half of that. It goes through the hydrant rather than
   * the model so a paused or detached binding is refused BY NAME, exactly as a
   * pull is, and so a service never holds a database handle of its own.
   *
   * It reads the caller's OWN rows only: `serviceKey` is the service's, and the
   * registry must know it. It grants nothing about any other service's results.
   */
  async function readOwnResults({
    verseId, serviceKey, resultKeys = null, bucketKinds = null, from = null, to = null,
  }) {
    const declaration = registry.resolve(serviceKey);
    if (!declaration) return refused(OUTLET_REFUSAL.UNKNOWN_SERVICE);

    const bindingRead = await model.readBinding({ verseId, serviceKey });
    if (!bindingRead.ok) {
      return refused(bindingRead.code === OUTLET_STORE_ABSENT ? OUTLET_STORE_ABSENT : "binding_read_failed");
    }
    const binding = bindingView(bindingRead.binding);
    if (!binding) return refused(OUTLET_REFUSAL.NOT_ATTACHED);
    if (binding.state === BINDING_STATE.PAUSED) return refused(OUTLET_REFUSAL.BINDING_PAUSED);
    if (binding.state !== BINDING_STATE.ACTIVE) return refused(OUTLET_REFUSAL.BINDING_DETACHED);

    const listed = await model.listResults({
      verseId,
      serviceKey: declaration.serviceKey,
      resultKeys,
      bucketKinds,
      from,
      to,
    });
    if (!listed.ok) {
      return refused(listed.code === OUTLET_STORE_ABSENT ? OUTLET_STORE_ABSENT : "result_read_failed");
    }
    return Object.freeze({
      ok: true,
      truncated: listed.truncated === true,
      results: Object.freeze(listed.results.map((entry) => resultView(declaration, entry))),
    });
  }

  // ── Lifecycle ─────────────────────────────────────────────────────────────

  async function transition({
    action, verseId, serviceKey, grantedClasses = null,
    initiator, actor, actorUserId = null, reason = null,
  }) {
    const declaration = registry.resolve(serviceKey);
    if (!declaration) return refused(OUTLET_REFUSAL.UNKNOWN_SERVICE);

    const writeCheck = authorizeBindingWrite({ declaration, initiator });
    if (!writeCheck.allowed) return refused(writeCheck.reason);

    const bindingRead = await model.readBinding({ verseId, serviceKey });
    if (!bindingRead.ok) {
      return refused(bindingRead.code === OUTLET_STORE_ABSENT ? OUTLET_STORE_ABSENT : "binding_read_failed");
    }
    const binding = bindingView(bindingRead.binding);

    const plan = planTransition({ action, binding, declaration, grantedClasses });
    if (!plan.ok) return refused(plan.reason);

    const applied = await model.applyBindingLifecycle({
      verseId,
      serviceKey: declaration.serviceKey,
      action,
      expectedState: binding ? binding.state : null,
      nextState: plan.nextState,
      serviceVersion: declaration.version,
      outletSchemaVersion: OUTLET_SCHEMA_VERSION,
      attachmentMode: declaration.attachmentMode,
      grantedClasses: plan.grantedClasses,
      actor: String(actor),
      actorUserId,
      reason,
    });
    if (!applied.ok) {
      return refused(applied.code === OUTLET_STORE_ABSENT ? OUTLET_STORE_ABSENT : "lifecycle_write_failed");
    }

    // D5 — an upgrade that changes the outlet schema version, or that lands
    // without a class it requires, must not silently keep a position computed
    // under different rules.
    if (action === BINDING_ACTION.ATTACH && binding && !plan.preserveCursors) {
      for (const classKey of plan.grantedClasses) {
        await writeTap({
          verse_id: Number(verseId), service_key: declaration.serviceKey, class_key: classKey,
          cursor_at: null, cursor_id: null, served_through_at: null, served_through_id: null,
          last_outcome: null,
        });
      }
    }

    return Object.freeze({
      ok: true,
      action,
      serviceKey: declaration.serviceKey,
      state: applied.result?.state ?? plan.nextState,
      replayed: applied.result?.replayed === true,
      grantedClasses: Object.freeze([...plan.grantedClasses]),
      cursorsPreserved: plan.preserveCursors === true,
    });
  }

  const attach = (params) => transition({ ...params, action: BINDING_ACTION.ATTACH });
  const pause = (params) => transition({ ...params, action: BINDING_ACTION.PAUSE });
  const resume = (params) => transition({ ...params, action: BINDING_ACTION.RESUME });
  const detach = (params) => transition({ ...params, action: BINDING_ACTION.DETACH });

  /**
   * Deliberate replay, as ONE explicit authorized operation rather than a pull
   * parameter. A service can therefore be made to recompute, and can never make
   * itself recompute.
   */
  async function resetTap({ verseId, serviceKey, classKey, initiator, actor }) {
    const declaration = registry.resolve(serviceKey);
    if (!declaration) return refused(OUTLET_REFUSAL.UNKNOWN_SERVICE);
    const writeCheck = authorizeBindingWrite({ declaration, initiator });
    if (!writeCheck.allowed) return refused(writeCheck.reason);

    const bindingRead = await model.readBinding({ verseId, serviceKey });
    if (!bindingRead.ok) return refused("binding_read_failed");
    const binding = bindingView(bindingRead.binding);
    const plan = planTransition({ action: BINDING_ACTION.RESET_TAP, binding, declaration });
    if (!plan.ok) return refused(plan.reason);
    if (!binding.grantedClasses.includes(String(classKey))) {
      return refused(OUTLET_REFUSAL.CLASS_NOT_GRANTED, { classKey: String(classKey) });
    }

    const write = await writeTap({
      verse_id: Number(verseId), service_key: declaration.serviceKey, class_key: String(classKey),
      cursor_seq: null, served_through_seq: null,
      cursor_at: null, cursor_id: null, served_through_at: null, served_through_id: null,
      last_outcome: null, gap_acknowledged_at: null, gap_missed_from: null, gap_missed_through: null,
    });
    if (!write.ok) return refused("tap_write_failed");
    logger.info({ verseId, serviceKey: declaration.serviceKey, classKey, actor },
      "Verse service tap reset to the oldest available position");
    return Object.freeze({ ok: true, classKey: String(classKey), cursorAt: null });
  }

  // ── The panel read ────────────────────────────────────────────────────────

  /**
   * Everything an operator surface needs, and NOTHING that requires the reader
   * to know a service by name. Labels, summaries and result labels are carried
   * as data from the service's own declaration; the service key appears only as
   * an opaque identifier, never as something to branch on.
   */
  async function readServices({ verseId }) {
    const [bindings, taps, results] = await Promise.all([
      model.listBindings({ verseId }),
      model.listTaps({ verseId }),
      // PHASE 5d — the panel reads CURRENT rows only. A service that keeps
      // bucketed history (the interpretation layer's hourly series) would
      // otherwise hand the panel thousands of rows it does not render, and the
      // handful it does render could fall past a page boundary. Nothing 5a or
      // 5b shipped publishes anything but `current` rows, so nothing they show
      // changes.
      model.listResults({ verseId, bucketKinds: [RESULT_BUCKET_KIND.CURRENT] }),
    ]);

    if (!bindings.ok) {
      return Object.freeze({
        ok: true,
        outletSchemaVersion: OUTLET_SCHEMA_VERSION,
        state: VALUE_STATE.UNAVAILABLE,
        reason: bindings.code === OUTLET_STORE_ABSENT ? "backend_missing" : "read_failed",
        attached: Object.freeze([]),
        available: Object.freeze([]),
      });
    }

    const tapRows = taps.ok ? taps.taps : [];
    const resultRows = results.ok ? results.results : [];
    const attachedKeys = new Set();

    const attached = bindings.bindings.map((row) => {
      const binding = bindingView(row);
      attachedKeys.add(binding.serviceKey);
      const declaration = registry.resolve(binding.serviceKey);

      const health = binding.grantedClasses.map((classKey) => {
        const tap = tapView(tapRows.find((entry) =>
          entry.service_key === binding.serviceKey && entry.class_key === classKey));
        const descriptor = dataClassDescriptor(classKey);
        return Object.freeze({
          classKey,
          label: descriptor?.label ?? classKey,
          carriesActorIdentity: descriptor?.carriesActorIdentity ?? null,
          ...(deriveTapHealth({ tap, classKey, now: clock }) || {}),
        });
      });

      // The label — and, for a statement, the prose — travels with the
      // DECLARATION, not with panel code. See `resultView`.
      const produced = resultRows
        .filter((entry) => entry.service_key === binding.serviceKey)
        .map((entry) => resultView(declaration, entry));

      return Object.freeze({
        serviceKey: binding.serviceKey,
        label: declaration?.label ?? binding.serviceKey,
        summary: declaration?.summary ?? null,
        panelSection: declaration?.panelSection ?? null,
        registered: declaration != null,
        attachmentMode: binding.attachmentMode,
        ownerManaged: binding.attachmentMode === ATTACHMENT_MODE.OWNER,
        state: binding.state,
        serviceVersion: binding.serviceVersion,
        outletSchemaVersion: binding.outletSchemaVersion,
        outletSchemaCurrent: binding.outletSchemaVersion === OUTLET_SCHEMA_VERSION,
        grantedClasses: binding.grantedClasses,
        attachedAt: binding.attachedAt,
        stateChangedAt: binding.stateChangedAt,
        boundaryHealth: Object.freeze({
          lastOutcome: binding.lastOutcome,
          lastServedAt: binding.lastServedAt,
          lastResultAt: binding.lastResultAt,
          lastResultOutcome: binding.lastResultOutcome,
          consecutiveFailures: binding.consecutiveFailures,
        }),
        taps: Object.freeze(health),
        results: Object.freeze(produced),
      });
    });

    const available = registry.list()
      .filter((declaration) => !attachedKeys.has(declaration.serviceKey))
      .map((declaration) => Object.freeze({
        serviceKey: declaration.serviceKey,
        label: declaration.label,
        summary: declaration.summary,
        panelSection: declaration.panelSection,
        attachmentMode: declaration.attachmentMode,
        ownerManaged: declaration.attachmentMode === ATTACHMENT_MODE.OWNER,
        version: declaration.version,
        requiredClasses: declaration.requiredClasses,
        optionalClasses: declaration.optionalClasses,
        // PHASE 6 — the class KEYS above are identifiers; these are the words an
        // owner reads before granting a standing read over their Verse. They
        // come from the platform's own data-class descriptors, so the attach
        // surface can say what a service will see without naming the service or
        // restating a class list of its own.
        classLabels: Object.freeze([
          ...declaration.requiredClasses.map((classKey) => Object.freeze({
            classKey,
            label: dataClassDescriptor(classKey)?.label ?? classKey,
            carriesActorIdentity: dataClassDescriptor(classKey)?.carriesActorIdentity ?? null,
            required: true,
          })),
          ...declaration.optionalClasses.map((classKey) => Object.freeze({
            classKey,
            label: dataClassDescriptor(classKey)?.label ?? classKey,
            carriesActorIdentity: dataClassDescriptor(classKey)?.carriesActorIdentity ?? null,
            required: false,
          })),
        ]),
      }));

    return Object.freeze({
      ok: true,
      outletSchemaVersion: OUTLET_SCHEMA_VERSION,
      state: VALUE_STATE.OK,
      reason: null,
      attached: Object.freeze(attached),
      available: Object.freeze(available),
      tapsReadable: taps.ok,
      resultsReadable: results.ok,
    });
  }

  return Object.freeze({
    pull,
    acknowledge,
    acknowledgeGap,
    publishResults,
    readOwnResults,
    attach,
    pause,
    resume,
    detach,
    resetTap,
    readServices,
  });
}

export const serviceOutlet = createServiceOutlet();
