// HYBRID CLUB — Phase 3 Ambient Room State Service (backend, orchestration)
// Owner: the shared Ambient-Room-State primitive (Hearth Mood; Open Hours Theme
//   is structurally supported but its Theme UI is out of Phase 3 scope).
//
// Responsibilities:
//   * instance-native read/write over verse_ambient_state (every read + write
//     requires verseId; latest-wins on (verse_id, kind));
//   * the owner/cohost permission gate (ambientRoomStatePolicy.canSetMood);
//   * label/warmth/accent validation;
//   * the BOUNDED ambient → Design-Primitive token resolver (blueprint §6.2) —
//     mood tints the room's accent/surface/glow within a contrast-guarded range
//     and can NEVER change navigationSkin or recipe structure;
//   * live-seed-at-creation for Hearth (a real verse_ambient_state mood row at
//     t=0, label from the variant starter mood);
//   * instance-native event + analytics hooks (canonical instance context →
//     owner-audit sink; never a predefined-only key, never aesthetic_club);
//   * the ambient moderation target;
//   * setup-checklist (set-room-mood) completion from the live row.
//
// It NEVER renders manifest seed as live state — the seed is INPUT to the live
// write only; reads always come from live rows by verseId.
//
// See: docs/blueprint.md §5.2.2 + §6.2 · docs/parkingLot.md §7 + §8
//      docs/RECIPE_ERA_ARCHIVE.md (manifest maps the historical Hearth report)

import { logger } from "../../shared/logger.js";
import * as model from "./ambientRoomStateModel.js";
import {
  validateAmbientState,
  canSetMood,
  resolveAmbientTokens,
  resolveSeedAmbient,
  resolveAmbientModerationTarget,
  buildAmbientEventPayload,
  AMBIENT_EVENTS,
  normalizeAmbientKind,
  asObject,
} from "./ambientRoomStatePolicy.js";
import { buildEventInstanceContext } from "../../roraArch/services/eventInstanceContext.js";
import { getActiveRecipeInstanceForVerse } from "../services/recipeInstanceService.js";
import { recordOwnerAuditEvent } from "../controlPlane/ownerAuditService.js";

function fail(code, error, httpStatus = 400) {
  return { ok: false, code, error, httpStatus };
}

// ─── Instance context (shared shape with the Prompt Engine) ──────────────────

function buildInstanceContext({ verseRow, recipeInstance = null, membership = null, subaccount = null, userId = null }) {
  const { eventVerseContext } = buildEventInstanceContext({
    verse: verseRow || null,
    membership: membership || null,
    subaccount: subaccount || (membership?.subaccount_id ? { id: membership.subaccount_id, verse_id: verseRow?.verse_id, user_id: userId } : null),
    recipeInstance: recipeInstance || null,
    actor: userId ? { userId, subaccountId: membership?.subaccount_id ?? subaccount?.id ?? null } : null,
    route: {},
    legacy: { verseType: verseRow?.template_key || null, isPredefined: verseRow?.is_predefined === true },
  });
  return eventVerseContext;
}

async function loadInstance({ verseId, userId = null }) {
  const verseRow = await model.getVerseRow(verseId);
  if (!verseRow) return { ok: false, ...fail("VERSE_NOT_FOUND", "verse not found", 404) };
  const [recipeInstance, membership] = await Promise.all([
    getActiveRecipeInstanceForVerse(verseId).catch(() => null),
    userId ? model.getActiveMembership({ verseId, userId }).catch(() => null) : Promise.resolve(null),
  ]);
  const instanceContext = buildInstanceContext({ verseRow, recipeInstance, membership, userId });
  return {
    ok: true,
    verseRow,
    recipeInstance,
    recipeInstanceId: recipeInstance?.id || null,
    membership,
    // PHASE 6 — the Verse's custom-role definitions travel with the instance so
    // the recipe policy can honour a custom role holding `verse.recipe.configure`.
    customRoles: verseRow.governance?.roles ?? null,
    instanceContext,
  };
}

// Extract the base design tokens (accent) + allowedDesignControls from the
// verse's compiled payload so the token resolver tints the RIGHT base accent.
function extractBaseTokens(verseRow) {
  const recipe = asObject(asObject(verseRow?.compiled_payload?.manifest)?.recipe) || {};
  const designTokens = asObject(recipe.designTokens) || {};
  const designProfile = asObject(recipe.designProfile) || {};
  return {
    accent: designTokens.accent || designProfile.accent || null,
    allowedDesignControls: asObject(recipe.allowedDesignControls) || {},
  };
}

async function emitAmbientEvent({ event, verseId, instanceContext, actorUserId = null, actorSubaccountId = null, kind = null, label = null, warmth = null, extra = {} }) {
  const payload = buildAmbientEventPayload({ event, instance: instanceContext || {}, kind, label, warmth, actorSubaccountId, actorUserId, extra });
  try {
    await recordOwnerAuditEvent({
      verseId,
      actorUserId,
      actorSubaccountId,
      actionType: `ambient.${event}`,
      targetType: "ambient_state",
      targetId: `${verseId}:${kind || "mood"}`,
      summary: event,
      afterState: payload,
      metadata: payload,
    });
  } catch (err) {
    logger.warn({ err, verseId, event }, "emitAmbientEvent failed (non-fatal)");
  }
  return payload;
}

// ─── Reads ───────────────────────────────────────────────────────────────────

export async function getAmbientState({ verseId, kind = "mood" }) {
  return model.getAmbientState({ verseId, kind: normalizeAmbientKind(kind) || "mood" });
}

export async function getAmbientForVerse({ verseId }) {
  return model.getAmbientForVerse({ verseId });
}

/**
 * Resolve the bounded ambient → token overrides for a verse. Reads the live
 * ambient row by verseId, looks up the base accent + allowedDesignControls from
 * the compiled payload, and returns the `--hc-ambient-*` slice the lounge
 * applies. Missing ambient → empty overrides (blocks fall back to variant).
 */
export async function getResolvedAmbient({ verseId, kind = "mood" }) {
  const instance = await loadInstance({ verseId });
  if (!instance.ok) return instance;
  const ambient = await model.getAmbientState({ verseId, kind: normalizeAmbientKind(kind) || "mood" });
  const base = extractBaseTokens(instance.verseRow);
  const resolved = resolveAmbientTokens({
    ambientState: ambient
      ? { kind: ambient.kind, label: ambient.label, warmth: ambient.warmth, accent: ambient.accent }
      : null,
    variantTokens: { accent: base.accent },
    ownerOverrides: {},
    allowedDesignControls: base.allowedDesignControls,
  });
  return {
    ok: true,
    ambient: ambient
      ? { kind: ambient.kind, label: ambient.label, warmth: ambient.warmth, accent: ambient.accent, setBy: ambient.set_by, setAt: ambient.set_at }
      : null,
    tokens: resolved.tokens,
    baseAccent: resolved.baseAccent,
    contrastGuarded: resolved.contrastGuarded,
    fellBack: resolved.fellBack,
    warmthApplied: resolved.warmthApplied,
  };
}

// Pure resolver passthrough (used by the contract + callers with rows in hand).
export { resolveAmbientTokens };

// ─── Set mood (owner / cohost) ───────────────────────────────────────────────

export async function setAmbientState({ verseId, userId, kind = "mood", label, warmth = null, accent = null, actorSubaccountId = null, source = "owner_set" }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canSetMood(instance.membership, instance.customRoles)) return fail("FORBIDDEN", "owner or cohost role required to set the room mood", 403);

  const valid = validateAmbientState({ kind, label, warmth, accent });
  if (!valid.ok) return fail(valid.code, valid.error, 422);

  const prior = await model.getAmbientState({ verseId, kind: valid.value.kind });
  const setBy = actorSubaccountId ?? instance.membership.subaccount_id ?? null;
  const result = await model.upsertAmbientState({
    verseId,
    kind: valid.value.kind,
    label: valid.value.label,
    warmth: valid.value.warmth,
    accent: valid.value.accent,
    recipeInstanceId: instance.recipeInstanceId,
    setBy,
  });
  if (!result.ok) {
    if (result.code === model.AMBIENT_TABLE_ABSENT) return fail("AMBIENT_TABLE_ABSENT", "Ambient Room State table is not applied yet", 503);
    return fail(result.code || "MOOD_SET_FAILED", "could not set the mood", 400);
  }

  await emitAmbientEvent({
    event: prior ? AMBIENT_EVENTS.MOOD_UPDATED : AMBIENT_EVENTS.MOOD_SET,
    verseId, instanceContext: instance.instanceContext, actorUserId: userId, actorSubaccountId: setBy,
    kind: valid.value.kind, label: valid.value.label, warmth: valid.value.warmth, extra: { source },
  });

  // Return the row + the freshly resolved tokens so the caller can re-tint.
  const base = extractBaseTokens(instance.verseRow);
  const resolved = resolveAmbientTokens({
    ambientState: { kind: valid.value.kind, label: valid.value.label, warmth: valid.value.warmth, accent: valid.value.accent },
    variantTokens: { accent: base.accent },
    ownerOverrides: {},
    allowedDesignControls: base.allowedDesignControls,
  });
  return { ok: true, ambient: result.ambient, created: result.created, tokens: resolved.tokens };
}

// Accept a suggested mood → set a real live row (renders only after it exists).
export function acceptSuggestedMood({ verseId, userId, label, warmth = null, accent = null }) {
  return setAmbientState({ verseId, userId, kind: "mood", label, warmth, accent, source: "suggestion_accept" });
}

// ─── Setup checklist ─────────────────────────────────────────────────────────
//
// "Set the room mood" completes ONLY from a real live verse_ambient_state row
// (kind=mood, verseId matches, non-empty label) — never from the manifest seed,
// placeholder text, a variant default with no row, or CSS-token existence. The
// live-seeded starter mood row satisfies it (it is a real DB row set_by the
// owner, exactly like the Phase 2 seeded prompt completes write-first-prompt).
export async function isMoodSetComplete({ verseId }) {
  const instance = await loadInstance({ verseId });
  if (!instance.ok) return { ok: false, complete: false };
  const ambient = await model.getAmbientState({ verseId, kind: "mood" });
  const complete = !!(ambient && String(ambient.label || "").trim());
  return { ok: true, complete, label: ambient?.label || null };
}

// ─── Analytics ───────────────────────────────────────────────────────────────

export async function getAmbientAnalytics({ verseId, now = Date.now() }) {
  const [mood, moodChangeCount] = await Promise.all([
    model.getAmbientState({ verseId, kind: "mood" }),
    model.countMoodChangeEvents({ verseId }),
  ]);
  const latestMoodAge = mood?.set_at ? Math.max(0, now - new Date(mood.set_at).getTime()) : null;
  return {
    ok: true,
    summary: {
      hasMood: !!mood,
      moodLabel: mood?.label || null,
      moodChangeCount,
      latestMoodAgeMs: latestMoodAge,
    },
  };
}

// ─── Moderation target ───────────────────────────────────────────────────────

export async function getAmbientModerationTarget({ verseId, kind = "mood" }) {
  const instance = await loadInstance({ verseId });
  if (!instance.ok) return instance;
  const ambient = await model.getAmbientState({ verseId, kind: normalizeAmbientKind(kind) || "mood" });
  if (!ambient) return fail("AMBIENT_NOT_FOUND", "no ambient state set in this verse", 404);
  const target = resolveAmbientModerationTarget({
    verseId, recipeInstanceId: instance.recipeInstanceId, ambient, navTarget: instance.instanceContext.navTarget,
  });
  return { ok: target.ok, target };
}

// ─── Live-seed-at-creation (Hearth mood) ─────────────────────────────────────
//
// Called by createVerseInstance after the verse + recipe instance + owner
// subaccount exist. Writes the variant's starter mood as a LIVE row (kind=mood).
// Open Hours' theme seed is structurally supported but optional; non-ambient
// recipes no-op. Fail-open: a seed failure never blocks verse creation.
export async function seedAmbientForNewVerse({ verseId, recipeInstanceId = null, compiledPayload, ownerSubaccountId = null, ownerUserId = null }) {
  try {
    const seed = resolveSeedAmbient(compiledPayload);
    if (!seed) return { ok: true, seeded: false, reason: "no_ambient_seed" };
    // Phase 3 ships the Hearth Mood UI only; do not seed Open Hours theme rows
    // here (its Theme surface is out of scope — avoids a half-wired theme).
    if (seed.kind !== "mood") return { ok: true, seeded: false, reason: "non_mood_seed_deferred" };

    const verseRow = await model.getVerseRow(verseId);
    const recipeInstance = recipeInstanceId
      ? { id: recipeInstanceId, verse_id: Number(verseId) }
      : await getActiveRecipeInstanceForVerse(verseId).catch(() => null);
    const resolvedRecipeInstanceId = recipeInstanceId || recipeInstance?.id || null;
    const instanceContext = buildInstanceContext({
      verseRow,
      recipeInstance,
      subaccount: ownerSubaccountId ? { id: ownerSubaccountId, verse_id: Number(verseId), user_id: ownerUserId } : null,
      userId: ownerUserId,
    });

    const result = await model.upsertAmbientState({
      verseId,
      kind: "mood",
      label: seed.label,
      warmth: seed.warmth,
      accent: seed.accent,
      recipeInstanceId: resolvedRecipeInstanceId,
      setBy: ownerSubaccountId != null ? Number(ownerSubaccountId) : null,
    });
    if (!result.ok) return { ok: true, seeded: false, tablesAbsent: result.code === model.AMBIENT_TABLE_ABSENT };

    await emitAmbientEvent({
      event: AMBIENT_EVENTS.MOOD_SET, verseId, instanceContext,
      actorUserId: ownerUserId, actorSubaccountId: ownerSubaccountId,
      kind: "mood", label: seed.label, warmth: seed.warmth, extra: { source: "starter_seed" },
    });
    return { ok: true, seeded: true, ambient: result.ambient };
  } catch (err) {
    logger.warn({ err, verseId }, "seedAmbientForNewVerse failed (non-fatal) — verse created without a seeded mood");
    return { ok: false, seeded: false, error: err?.message };
  }
}

export { AMBIENT_EVENTS };
