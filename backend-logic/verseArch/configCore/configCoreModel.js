// =====================================================================
// Variant Layer — Config Core — Model (supabase RPC + reads) (Phase 2)
// =====================================================================
//
// The ONLY place the Node backend touches Config Core storage. It never writes
// the tables directly — every write goes through a SECURITY DEFINER RPC
// (apply_verse_config_mutation / _rollback / _init). Reads use the service-role
// client (which bypasses RLS) for owner/authority/revision resolution.
//
// The parameter object keys MUST match the SQL function parameter names
// (p_verse_id, …). PostgREST maps named args; arrays -> text[]/jsonb.
//
// F-02 (independent audit): the model is built by an INJECTABLE factory
// (makeConfigCoreModel) so the exact PostgREST query construction can be proven
// in a focused query-contract test (e.g. readLatestVerseEvent selects/orders by
// `occurred_at`, NOT the nonexistent `created_at` that escaped the live proof).
// Production uses the default instance bound to the real service-role client; the
// public named exports + the `configCoreModel` object are preserved unchanged.

import { supabase } from "../../shared/db.js";

function firstRow(data) {
  if (Array.isArray(data)) return data[0] || null;
  return data || null;
}

// Build a Config Core model bound to a specific Supabase-shaped client. The
// bodies are identical to the historical module functions with `supabase`
// replaced by the injected `client`; behavior is unchanged for the default
// client. Tests may inject a fake/instrumented client to assert query shape.
export function makeConfigCoreModel(client = supabase) {
  async function rpcApplyMutation(p) {
    const { data, error } = await client.rpc("apply_verse_config_mutation", {
      p_verse_id: p.verseId,
      p_expected_revision: p.expectedRevision,
      p_actor_type: p.actorType,
      p_actor_id: p.actorId,
      p_mutation_class: p.mutationClass,
      p_patch: p.patch,
      p_after_config: p.afterConfig,
      p_after_config_hash: p.afterConfigHash,
      p_effective_hash: p.effectiveHash,
      p_touched_paths: p.touchedPaths,
      p_impact: p.impact,
      p_side_effect_class: p.sideEffectClass,
      p_idempotency_key: p.idempotencyKey,
      p_idempotency_fingerprint: p.idempotencyFingerprint,
      p_rollback_of: p.rollbackOf ?? null,
      p_events: p.events || [],
      p_compiled_payload: p.compiledPayload ?? null,
      p_payload_version: p.payloadVersion ?? null,
      // Gate E relational-twin: mirror slug/visibility onto `verses` atomically with
      // the canonical mutation. NULL (the default) leaves the columns untouched;
      // supplied only when a W-1 owner patch changed a relational-twin control.
      p_relational_slug: p.relationalSlug ?? null,
      p_relational_visibility: p.relationalVisibility ?? null,
    });
    if (error) throw error;
    return firstRow(data);
  }

  // D-024: rollback selects historical configured INTENT and commits a FRESH,
  // current-rule-resolved effective hash + freshly compiled runtime projection.
  // The Node service loads/validates/resolves/compiles the target intent and
  // passes the fresh values here; the RPC verifies target fidelity then delegates
  // to the shared committer. The historical effective hash is audit-only (impact).
  async function rpcApplyRollback(p) {
    const { data, error } = await client.rpc("apply_verse_config_rollback", {
      p_verse_id: p.verseId,
      p_expected_revision: p.expectedRevision,
      p_actor_type: p.actorType,
      p_actor_id: p.actorId,
      p_target_revision: p.targetRevision,
      p_after_config: p.afterConfig,
      p_after_config_hash: p.afterConfigHash,
      p_effective_hash: p.effectiveHash,
      p_side_effect_class: p.sideEffectClass,
      p_idempotency_key: p.idempotencyKey,
      p_impact: p.impact,
      p_idempotency_fingerprint: p.idempotencyFingerprint,
      p_events: p.events || [],
      p_compiled_payload: p.compiledPayload ?? null,
      p_payload_version: p.payloadVersion ?? null,
    });
    if (error) throw error;
    return firstRow(data);
  }

  // Gate H (D-029): ATOMIC W-3 recipe migration. One SECURITY DEFINER transaction
  // commits the canonical migration revision + stamped projection + events AND
  // archives the previous recipe instance + activates the target instance. A
  // failure in the recipe-instance transition rolls the config commit back too, so
  // a committed migration revision can never lack its matching active instance. The
  // Node service pre-derives every field (config/hashes/effective/projection and
  // the new instance's server-owned fields); the RPC verifies fidelity and commits.
  // Returns { revision, replayed, recipe_instance_id, archived_instance_id }.
  async function rpcApplyRecipeMigration(p) {
    const { data, error } = await client.rpc("apply_verse_config_recipe_migration", {
      p_verse_id: p.verseId,
      p_expected_revision: p.expectedRevision,
      p_actor_type: p.actorType,
      p_actor_id: p.actorId,
      p_patch: p.patch,
      p_after_config: p.afterConfig,
      p_after_config_hash: p.afterConfigHash,
      p_effective_hash: p.effectiveHash,
      p_touched_paths: p.touchedPaths,
      p_impact: p.impact,
      p_side_effect_class: p.sideEffectClass,
      p_idempotency_key: p.idempotencyKey,
      p_idempotency_fingerprint: p.idempotencyFingerprint,
      p_events: p.events || [],
      p_compiled_payload: p.compiledPayload ?? null,
      p_payload_version: p.payloadVersion ?? null,
      // Server-derived target recipe-instance fields (same set insertRecipeInstance
      // builds). Archived + activated atomically with the config commit.
      p_recipe_instance: p.recipeInstance,
    });
    if (error) throw error;
    return firstRow(data);
  }

  async function rpcApplyInit(p) {
    const { data, error } = await client.rpc("apply_verse_config_init", {
      p_verse_id: p.verseId,
      p_actor_type: p.actorType,
      p_actor_id: p.actorId,
      p_config: p.config,
      p_config_hash: p.configHash,
      p_effective_hash: p.effectiveHash,
      p_impact: p.impact,
      p_idempotency_key: p.idempotencyKey,
      p_idempotency_fingerprint: p.idempotencyFingerprint,
      p_events: p.events || [],
      p_expected_builder_config: p.expectedBuilderConfig ?? null,
      p_compiled_payload: p.compiledPayload ?? null,
      p_payload_version: p.payloadVersion ?? null,
    });
    if (error) throw error;
    return firstRow(data);
  }

  // D-032 authority fallback (Gate L §17) — atomic canonical -> legacy authority
  // transition. The Node service has already verified protected-lane classification,
  // baseline/representability, and compiled a valid legacy projection; this SECURITY
  // DEFINER wrapper flips config_authority to 'legacy' (which lifts the VL018 freeze
  // for this verse), writes the derived legacy builder_config + projection in the
  // SAME txn (never dual-writable), appends an audit event, and preserves all
  // revision history. Service-role only.
  async function rpcAuthorityFallback(p) {
    const { data, error } = await client.rpc("apply_verse_authority_fallback", {
      p_verse_id: p.verseId,
      p_expected_revision: p.expectedRevision,
      p_actor_id: p.actorId,
      p_builder_config: p.builderConfig,
      p_compiled_payload: p.compiledPayload,
      p_payload_version: p.payloadVersion ?? null,
      p_idempotency_key: p.idempotencyKey ?? null,
      p_audit: p.audit ?? {},
    });
    if (error) throw error;
    return firstRow(data);
  }

  // D-032 return-to-canonical (Gate L §17) — atomic legacy -> canonical transition
  // (reverse of the fallback). Re-freezes builder_config, stamps the recompiled
  // canonical projection, appends an audit event, preserves history. Service-role only.
  async function rpcReturnToCanonical(p) {
    const { data, error } = await client.rpc("apply_verse_return_to_canonical", {
      p_verse_id: p.verseId,
      p_expected_revision: p.expectedRevision,
      p_actor_id: p.actorId,
      p_compiled_payload: p.compiledPayload,
      p_payload_version: p.payloadVersion ?? null,
      p_idempotency_key: p.idempotencyKey ?? null,
      p_audit: p.audit ?? {},
    });
    if (error) throw error;
    return firstRow(data);
  }

  // Verify support: count preserved config-revision history + read the latest
  // authority audit event (post-transition verification, §17). Read-only.
  async function countVerseConfigRevisions(verseId) {
    const { count, error } = await client
      .from("verse_config_revisions")
      .select("revision", { count: "exact", head: true })
      .eq("verse_id", verseId);
    if (error) throw error;
    return Number(count || 0);
  }

  async function readLatestVerseEvent(verseId, eventType) {
    // NOTE: the audit column is `occurred_at` (NOT `created_at`). The live Gate P
    // proof escaped this because it never ran verify() against a real DB; the
    // query-contract test (variantLayerConfigCoreModelQueryContract.mjs) now pins
    // this exact select/order shape.
    let q = client
      .from("verse_events")
      .select("id, verse_id, event_type, config_revision, occurred_at")
      .eq("verse_id", verseId)
      .order("id", { ascending: false })
      .limit(1);
    if (eventType) q = q.eq("event_type", eventType);
    const { data, error } = await q;
    if (error) throw error;
    return (data && data[0]) || null;
  }

  // Advance a durable event-consumer cursor (the ONLY writer path — service_role
  // has SELECT-only on the cursor table; brief §22.1).
  async function rpcAdvanceEventCursor(p) {
    const { data, error } = await client.rpc("advance_event_consumer_cursor", {
      p_consumer_name: p.consumerName,
      p_expected_last_event_id: p.expectedLastEventId ?? 0,
      p_new_last_event_id: p.newLastEventId,
    });
    if (error) throw error;
    return firstRow(data);
  }

  // Durable poller reads (Phase 3, §22). service_role has SELECT on these tables;
  // the cursor is ONLY writable through rpcAdvanceEventCursor (SECURITY DEFINER).
  async function readConsumerCursor(consumerName) {
    const { data, error } = await client
      .from("event_consumer_cursors")
      .select("last_event_id")
      .eq("consumer_name", consumerName)
      .maybeSingle();
    if (error) throw error;
    return data ? Number(data.last_event_id) : 0;
  }

  async function readEventsAfter(afterId, batchSize = 100) {
    const { data, error } = await client
      .from("verse_events")
      .select("id, verse_id, event_type, subject_type, config_revision")
      .gt("id", Number(afterId) || 0)
      .order("id", { ascending: true })
      .limit(batchSize);
    if (error) throw error;
    return data || [];
  }

  // Read the verse ownership row (service-role bypasses RLS on `verses`).
  async function readVerseOwnership(verseId) {
    const { data, error } = await client
      .from("verses")
      .select("verse_id, owner_user_id, is_predefined, status")
      .eq("verse_id", verseId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return { exists: false };
    return {
      exists: true,
      verseId: data.verse_id,
      ownerUserId: data.owner_user_id,
      isPredefined: data.is_predefined === true || data.owner_user_id == null,
      status: data.status,
    };
  }

  // Read the current canonical config row (authority + revision).
  async function readVerseConfig(verseId) {
    const { data, error } = await client
      .from("verse_configs")
      .select("verse_id, config_revision, config_authority, config_hash, schema_version, effective_hash")
      .eq("verse_id", verseId)
      .maybeSingle();
    if (error) throw error;
    return data || null;
  }

  // Read the full canonical config (config JSON included) for the provider's
  // canonical lane. Reads ONLY canonical config — never falls through to
  // builder_config (brief §11).
  async function readVerseConfigFull(verseId) {
    const { data, error } = await client
      .from("verse_configs")
      .select("verse_id, config_authority, config_revision, config, config_hash, effective_hash, compiled_config_revision")
      .eq("verse_id", verseId)
      .maybeSingle();
    if (error) throw error;
    return data || null;
  }

  // Read a single historical config revision's configured intent (D-024 rollback:
  // the SERVICE loads the target intent here, then validates/resolves/compiles it
  // under CURRENT rules). Returns the stored after_config + its hashes, or null.
  async function readVerseConfigRevision(verseId, targetRevision) {
    const { data, error } = await client
      .from("verse_config_revisions")
      .select("verse_id, revision, after_config, after_config_hash, after_effective_hash, mutation_class")
      .eq("verse_id", verseId)
      .eq("revision", targetRevision)
      .maybeSingle();
    if (error) throw error;
    return data || null;
  }

  // Read the legacy builder state (builder_config, active recipe instance, and
  // whether the verse is pinned-legacy) for the provider's legacy lanes.
  async function readVerseBuilderState(verseId) {
    const { data: verseRow, error: verseErr } = await client
      .from("verses")
      .select("verse_id, template_key, builder_config, compiled_payload, payload_version")
      .eq("verse_id", verseId)
      .maybeSingle();
    if (verseErr) throw verseErr;
    const { data: ri, error: riErr } = await client
      .from("verse_recipe_instances")
      .select("id, verse_id, archetype_key, recipe_key, variant_key, mode_key, starter_key, recipe_version, catalog_version")
      .eq("verse_id", verseId)
      .eq("status", "active")
      .maybeSingle();
    if (riErr && riErr.code !== "PGRST116") throw riErr;
    const builderConfig = verseRow?.builder_config || null;
    const manifest = verseRow?.compiled_payload?.manifest || null;
    // pinned-legacy = an eligible self-verse with NO usable recipe identity.
    const pinnedLegacy = !ri || !ri.recipe_key || !ri.archetype_key;
    return {
      builderConfig,
      recipeInstance: ri || null,
      manifest,
      storedCompiledPayload: verseRow?.compiled_payload || null,
      templateKey: verseRow?.template_key || null,
      payloadVersion: verseRow?.payload_version || null,
      pinnedLegacy,
    };
  }

  return {
    rpcApplyMutation,
    rpcApplyRollback,
    rpcApplyRecipeMigration,
    rpcApplyInit,
    rpcAuthorityFallback,
    rpcReturnToCanonical,
    rpcAdvanceEventCursor,
    readVerseOwnership,
    readVerseConfig,
    readVerseConfigFull,
    readVerseConfigRevision,
    readVerseBuilderState,
    countVerseConfigRevisions,
    readLatestVerseEvent,
    readConsumerCursor,
    readEventsAfter,
  };
}

// Default instance bound to the real service-role Supabase client. The named
// exports + the `configCoreModel` object below preserve the historical public API
// exactly (13 modules import from here).
export const configCoreModel = makeConfigCoreModel(supabase);

export const {
  rpcApplyMutation,
  rpcApplyRollback,
  rpcApplyRecipeMigration,
  rpcApplyInit,
  rpcAuthorityFallback,
  rpcReturnToCanonical,
  rpcAdvanceEventCursor,
  readVerseOwnership,
  readVerseConfig,
  readVerseConfigFull,
  readVerseConfigRevision,
  readVerseBuilderState,
  countVerseConfigRevisions,
  readLatestVerseEvent,
  readConsumerCursor,
  readEventsAfter,
} = configCoreModel;
