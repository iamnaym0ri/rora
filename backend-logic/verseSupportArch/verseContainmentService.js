// RORA CONTROL PLANE — Phase 5. APPLYING AND LIFTING VERSE CONTAINMENT.
//
// §54: "Do not create quarantine without restore. Both must be audited and
// verified." Both operations live here, both are registered control-plane
// operations with real verifiers, and both append to an immutable event log
// that survives the containment row itself.
//
// ─── WHY LIFTING DELETES THE ROW RATHER THAN SETTING `normal` ───────────────
//
// The state table holds only active containment, so a lift removes the row and
// the EVENT LOG holds the history. Two reasons. First, a `normal` row and no
// row would be two representations of one fact, and every reader would have to
// handle both — the kind of ambiguity that eventually produces a Verse that is
// contained in one query and not in another. Second, it makes the enforcement
// read a existence check, which is the cheapest and least error-prone thing to
// put on 74 routes.
//
// Nothing is lost: `verse_platform_containment_events` is append-only, has no
// UPDATE or DELETE grant, and records every application, extension and lift
// with the operator who performed it.

import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";
import {
  CONTAINMENT_STATE,
  STORED_STATES,
  containmentFor,
  invalidateContainmentCache,
} from "./verseContainmentGate.js";

function invalid(code, message) {
  return Object.assign(new Error(message), { code, status: 400, preEffect: true });
}

export function createContainmentService({ db = supabase } = {}) {
  async function appendEvent(row) {
    const { error } = await db.from("verse_platform_containment_events").insert(row);
    if (error) {
      // The event is the durable record of a platform action against someone
      // else's Verse. If it cannot be written, the caller must know.
      throw Object.assign(new Error(error.message), { code: "containment_event_write_failed", status: 503 });
    }
  }

  async function verseExists(verseId) {
    // Reads IDENTITY only — id and slug. §52: containment may not read owner
    // configuration, and these are the platform envelope's own columns.
    // `verses` has no `verse_name` column (the display name lives in owner
    // configuration, builder_config, which §52 keeps out of reach); selecting
    // it failed every preview and apply with 503 in production (8B round 3).
    const { data, error } = await db.from("verses").select("verse_id, slug").eq("verse_id", verseId).maybeSingle();
    if (error) throw Object.assign(new Error(error.message), { code: "verse_lookup_failed", status: 503 });
    return data || null;
  }

  async function preview({ verseId, state, reason }) {
    const verse = await verseExists(verseId);
    if (!verse) throw invalid("verse_unknown", "No such Verse.");
    const current = await containmentFor(verseId, { useCache: false });
    return {
      verse: { id: String(verse.verse_id), name: verse.slug },
      current: current.state,
      proposed: state,
      reason: String(reason || "").slice(0, 2000),
      // What an operator most needs before quarantining someone else's Verse:
      // the size of what they are about to switch off.
      affects: await impactOf(db, verseId),
    };
  }

  async function apply({ verseId, state, reason, accountId, actorTier, correlationId = null, incidentId = null }) {
    if (!STORED_STATES.has(state)) throw invalid("containment_state_invalid", "Containment is restricted or quarantined.");
    if (!String(reason || "").trim()) throw invalid("reason_required", "Containing a Verse requires a stated reason.");
    const verse = await verseExists(verseId);
    if (!verse) throw invalid("verse_unknown", "No such Verse.");

    const previous = await containmentFor(verseId, { useCache: false });
    const row = {
      verse_id: String(verseId),
      state,
      reason: String(reason).slice(0, 2000),
      applied_at: new Date().toISOString(),
      applied_by_account_id: accountId,
      applied_by_tier: actorTier,
      incident_id: incidentId,
      updated_at: new Date().toISOString(),
      correlation_id: correlationId,
    };
    const { error } = await db.from("verse_platform_containment").upsert(row, { onConflict: "verse_id" });
    if (error) throw Object.assign(new Error(error.message), { code: "containment_write_failed", status: 503 });

    await appendEvent({
      verse_id: String(verseId),
      action: previous.contained ? "changed" : "applied",
      from_state: previous.state,
      to_state: state,
      reason: row.reason,
      actor_account_id: accountId,
      actor_tier: actorTier,
      incident_id: incidentId,
      correlation_id: correlationId,
    });
    invalidateContainmentCache(verseId);
    logger.warn({ verseId: String(verseId), state, accountId, actorTier, context: "containment" },
      "platform containment applied to a Verse");
    return { verseId: String(verseId), state, previousState: previous.state, appliedAt: row.applied_at };
  }

  async function lift({ verseId, reason, accountId, actorTier, correlationId = null, incidentId = null }) {
    const previous = await containmentFor(verseId, { useCache: false });
    // §53's authority rule, applied to the RELEASE direction too. Restriction
    // is an admin decision and an admin may undo it; quarantine is Root's, and
    // letting an admin lift one would make the tier on the way in decorative.
    // The check is on the CURRENT state rather than on the operation, because
    // there is one release operation and what it is undoing is what matters.
    if (previous.state === CONTAINMENT_STATE.QUARANTINED && actorTier !== "root") {
      throw Object.assign(new Error("A quarantine is lifted by Root, not by the tier that can lift a restriction."), {
        code: "quarantine_release_requires_root", status: 403, preEffect: true,
      });
    }
    if (!previous.contained) {
      // Not an error: lifting a Verse that is already uncontained is the
      // correct outcome of an operator clicking twice, and an idempotent
      // operation may say so.
      return { verseId: String(verseId), state: CONTAINMENT_STATE.NORMAL, alreadyNormal: true };
    }
    const { error } = await db.from("verse_platform_containment").delete().eq("verse_id", String(verseId));
    if (error) throw Object.assign(new Error(error.message), { code: "containment_lift_failed", status: 503 });

    await appendEvent({
      verse_id: String(verseId),
      action: "lifted",
      from_state: previous.state,
      to_state: CONTAINMENT_STATE.NORMAL,
      reason: String(reason || "").trim().slice(0, 2000) || "lifted without a stated reason",
      actor_account_id: accountId,
      actor_tier: actorTier,
      incident_id: incidentId,
      correlation_id: correlationId,
    });
    invalidateContainmentCache(verseId);
    logger.warn({ verseId: String(verseId), accountId, actorTier, context: "containment" }, "platform containment lifted");
    return { verseId: String(verseId), state: CONTAINMENT_STATE.NORMAL, previousState: previous.state, alreadyNormal: false };
  }

  /**
   * Verify by RE-READING, uncached, and comparing to what was asked for.
   *
   * The cache is bypassed deliberately: verifying against the same cache the
   * write invalidated would verify the cache, not the database.
   */
  async function verify({ verseId, expected }) {
    const current = await containmentFor(verseId, { useCache: false });
    if (current.unknown) {
      return { outcome: "inconclusive", evidence: { reason: "containment_store_unreadable", verseId: String(verseId) } };
    }
    const matches = expected === CONTAINMENT_STATE.NORMAL ? !current.contained : current.state === expected;
    return {
      outcome: matches ? "verified" : "failed",
      evidence: { verseId: String(verseId), expected, observed: current.state, contained: current.contained },
    };
  }

  async function list({ limit = 200 } = {}) {
    const { data, error } = await db.from("verse_platform_containment")
      .select("verse_id, state, reason, applied_at, applied_by_account_id, applied_by_tier, incident_id")
      .order("applied_at", { ascending: false })
      .limit(Math.max(1, Math.min(500, Number.parseInt(limit, 10) || 200)));
    if (error) throw Object.assign(new Error(error.message), { code: "containment_list_failed", status: 503 });
    return data || [];
  }

  async function history(verseId, { limit = 100 } = {}) {
    const { data, error } = await db.from("verse_platform_containment_events")
      .select("id, verse_id, action, from_state, to_state, reason, actor_account_id, actor_tier, incident_id, occurred_at")
      .eq("verse_id", String(verseId))
      .order("occurred_at", { ascending: false })
      .limit(Math.max(1, Math.min(500, Number.parseInt(limit, 10) || 100)));
    if (error) throw Object.assign(new Error(error.message), { code: "containment_history_failed", status: 503 });
    return data || [];
  }

  async function counts() {
    const [restricted, quarantined] = await Promise.all([
      db.from("verse_platform_containment").select("verse_id", { count: "exact", head: true }).eq("state", CONTAINMENT_STATE.RESTRICTED),
      db.from("verse_platform_containment").select("verse_id", { count: "exact", head: true }).eq("state", CONTAINMENT_STATE.QUARANTINED),
    ]);
    return { restricted: restricted.count ?? 0, quarantined: quarantined.count ?? 0 };
  }

  return Object.freeze({ preview, apply, lift, verify, list, history, counts });
}

/**
 * How many people this would affect, counted from PLATFORM-side membership.
 *
 * `verse_memberships` is the platform's own join table — the same one the Admin
 * Verses list already counts — not owner configuration. It reads a count, never
 * a member's identity.
 */
async function impactOf(db, verseId) {
  const { count, error } = await db.from("verse_memberships")
    .select("id", { count: "exact", head: true }).eq("verse_id", String(verseId));
  if (error) return { members: null, note: "membership count unavailable" };
  return { members: count ?? 0 };
}

export const containmentService = createContainmentService();
