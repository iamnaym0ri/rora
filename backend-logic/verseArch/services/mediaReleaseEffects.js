/**
 * VERSE-SIDE RELEASE EFFECTS — registered with the release outbox drainer
 * (roraArch/services/mediaReleaseDrainer.js, contract §3.4, §3.5).
 *
 * The drainer claims a `media_safety_release_outbox` row under a lease and
 * calls the handler registered for its subject type:
 *
 *     handler(row, { db, deps, once }) → { delivered: true } | { skipped: <reason> }
 *     row = { id, admission_id, subject_type, subject_id, delivery, effects, attempts, … }
 *     delivery: first_delivery | revision | slot (set by media_safety_release_v1)
 *     once(name, fn): runs fn unless the row's `effects` already records name,
 *                     then records it (media_safety_record_release_effect_v1)
 *
 * This module registers the subject types the Verse surfaces own:
 *
 *   verse_chat_message  chat doorbell, publication record (health signal) —
 *                       legacy Verse chat and Channel Hub attachments
 *   verse_profile       the database installed the pending picture/banner into
 *                       `profiledata` in the release transaction; this mirrors
 *                       it into the persona's settings copy, then invalidates
 *                       the media cache
 *   board_cover         media cache invalidation
 *   verse_visual        applies the released image through the canonical
 *                       Verse configuration writer (compare-and-set on the
 *                       value at admission), then Verse config invalidation
 *                       for open clients + media cache invalidation
 *   verse_resource      settles the Resource's pending marker (a Verse-level
 *                       removal made while it was being checked is honoured:
 *                       back to `removed`), then media cache invalidation
 *
 * `verse_dm_message` (Verse DMs and Look Into) is handled by the drainer's own
 * handler, which this module does not replace.
 *
 * WHAT RELEASE ALREADY DID, IN THE DATABASE, BEFORE THIS RUNS: the subject is
 * `visible`/`clean`, `visible_at` is stamped under the conversation lock, a
 * slot surface's `pending_target` is installed, and exactly one outbox row
 * exists for the admission. Only the API's logical-delivery effects remain.
 *
 * IDEMPOTENCE. Every effect runs through `once`, so a drainer that crashed half
 * way does not repeat finished effects; each effect is also safe to repeat on
 * its own (doorbells are content-free, invalidation is level-triggered, the
 * publication record is write-once, the settings mirror and the canonical
 * visual write compare first). Nothing here releases anything, and a message
 * that is not visible when this runs (re-held in between) gets no effect.
 */

import { supabase } from "../../shared/db.js";
import { logger as defaultLogger } from "../../shared/logger.js";
import { emitVerseChatChanged, emitVerseConfigInvalidated } from "../../realtimeArch/realtimeEmit.js";
import { noteMessagePublication } from "../health/healthSignalRecorder.js";
import { dispatchMediaInvalidation } from "../../mediaArch/mediaInvalidation.js";
import { registerReleaseEffect } from "../../roraArch/services/mediaReleaseDrainer.js";
import { VERSE_VISUAL_NOT_APPLIED_EFFECT } from "./verseSlotMediaAdmission.js";

export const VERSE_RELEASE_SUBJECT_TYPES = Object.freeze([
  "verse_chat_message",
  "verse_profile",
  "board_cover",
  "verse_visual",
  "verse_resource",
]);

const defaultDeps = {
  db: supabase,
  logger: defaultLogger,
  emitVerseChatChanged,
  emitVerseConfigInvalidated,
  noteMessagePublication,
  dispatchMediaInvalidation,
  // Lazy: verseService imports this module (registration), so the reverse
  // edge is resolved at call time.
  async applyReleasedVerseDesignVisual(target) {
    return (await import("../verseService.js")).applyReleasedVerseDesignVisual(target);
  },
};

async function readPendingTarget(db, admissionId) {
  if (!admissionId) return null;
  const { data, error } = await db.from("media_admissions")
    .select("state, pending_target").eq("id", admissionId).maybeSingle();
  if (error) throw error;
  return data?.state === "released" ? data.pending_target || null : null;
}

async function subjectIsVisible(db, subjectType, subjectId) {
  const { data, error } = await db.from("moderation_subject_state")
    .select("visibility_state, decision_state")
    .eq("subject_type", subjectType).eq("subject_id", String(subjectId)).maybeSingle();
  if (error) throw error;
  // No row is the legacy unheld state; a released admission always leaves a
  // visible/clean row, so absence is treated as not released.
  return Boolean(data && data.visibility_state === "visible" && data.decision_state !== "pending_review");
}

async function resolveChatVerseId(db, row) {
  if (row.channel_id != null) {
    const { data } = await db.from("verse_chat_channels").select("verse_id").eq("id", row.channel_id).maybeSingle();
    if (data?.verse_id != null) return Number(data.verse_id);
  }
  if (row.room_id != null) {
    const { data } = await db.from("verse_chat_rooms").select("verse_id").eq("id", row.room_id).maybeSingle();
    if (data?.verse_id != null) return Number(data.verse_id);
  }
  const { data } = await db.from("verse_sub_accounts").select("verse_id, user_id").eq("id", row.sender_subaccount_id).maybeSingle();
  return data?.verse_id != null ? Number(data.verse_id) : null;
}

/**
 * The release installed `profiledata.<slot>`; the settings copy the Verse
 * settings screen reads (`acc_settings.verse_settings.profile` for a self-Verse
 * persona, `verse_user_settings.settings.profile` for a predefined Verse) is
 * brought in line so a later settings save does not write the old value back.
 */
export async function mirrorVerseProfileSetting(subjectId, deps) {
  const [rawId, slot] = String(subjectId || "").split(":");
  const subAccId = Number(rawId);
  if (!Number.isSafeInteger(subAccId) || subAccId <= 0 || !["pfp", "banner"].includes(slot)) return false;
  const { data: sub, error } = await deps.db.from("verse_sub_accounts")
    .select("id, user_id, verse_id, versetype, profiledata, acc_settings").eq("id", subAccId).maybeSingle();
  if (error) throw error;
  const value = sub?.profiledata?.[slot];
  if (!sub || typeof value !== "string" || !value) return false;
  const acc = sub.acc_settings && typeof sub.acc_settings === "object" ? sub.acc_settings : null;
  // Release 2.2.17 (owner item 11): the copy the settings screen actually reads. A predefined Verse's persona (no
  // Verse id, or a predefined one) reads verse_user_settings even when an old nested blob is still on the row, so the
  // nested copy is written only for a self-Verse persona.
  let selfVerse = false;
  if (sub.verse_id != null) {
    const { data: verse, error: verseError } = await deps.db.from("verses").select("is_predefined").eq("verse_id", sub.verse_id).maybeSingle();
    if (verseError) throw verseError;
    selfVerse = verse ? verse.is_predefined !== true : false;
  }
  if (selfVerse && acc && acc.verse_settings && typeof acc.verse_settings === "object") {
    const verseSettings = acc.verse_settings;
    const profile = verseSettings.profile && typeof verseSettings.profile === "object" ? verseSettings.profile : {};
    if (profile[slot] === value) return false;
    const { error: writeError } = await deps.db.from("verse_sub_accounts")
      .update({ acc_settings: { ...acc, verse_settings: { ...verseSettings, profile: { ...profile, [slot]: value } } } })
      .eq("id", subAccId);
    if (writeError) throw writeError;
    return true;
  }
  const { data: row, error: readError } = await deps.db.from("verse_user_settings")
    .select("settings").eq("user_id", sub.user_id).eq("verse_type", sub.versetype).maybeSingle();
  if (readError) throw readError;
  if (!row?.settings || typeof row.settings !== "object") return false;
  const profile = row.settings.profile && typeof row.settings.profile === "object" ? row.settings.profile : {};
  if (profile[slot] === value) return false;
  const { error: writeError } = await deps.db.from("verse_user_settings")
    .update({ settings: { ...row.settings, profile: { ...profile, [slot]: value } } })
    .eq("user_id", sub.user_id).eq("verse_type", sub.versetype);
  if (writeError) throw writeError;
  return true;
}

async function releaseVerseChatMessage(subjectId, deps, { delivery, once }) {
  const { db } = deps;
  const { data: row, error } = await db.from("verse_chat_messages")
    .select("id, verse_type, channel_key, room_id, channel_id, recipe_instance_id, sender_subaccount_id, created_at, visible_at")
    .eq("id", subjectId).maybeSingle();
  if (error) throw error;
  if (!row) return { skipped: "subject_missing", effects: [] };
  if (row.visible_at == null) return { skipped: "not_visible", effects: [] };
  const verseId = await resolveChatVerseId(db, row);
  const effects = [];
  // An edited message that was already delivered is visible again: open views
  // reread; it is not published a second time.
  if (delivery !== "revision" && verseId != null) {
    const { data: sender } = await db.from("verse_sub_accounts").select("user_id").eq("id", row.sender_subaccount_id).maybeSingle();
    await once("publication", () => deps.noteMessagePublication({
      verseId,
      messageId: row.id,
      userId: sender?.user_id ?? null,
      recipeInstanceId: row.recipe_instance_id || null,
      // The raw timestamptz string keeps its microseconds (never a JS Date).
      publishedAt: row.visible_at,
    }));
    effects.push("publication");
  }
  await once("doorbell", () => deps.emitVerseChatChanged({ verseId, roomId: row.room_id ?? null, channelId: row.channel_id ?? null }));
  effects.push("doorbell");
  return { effects };
}

/**
 * The release set the Resource `clean`. Its pending marker becomes `released`;
 * if a Verse moderator removed it while it was still being checked
 * (`withdrawn_by_verse`), the removal is honoured and it goes back to
 * `removed`. Returns what it did, or null.
 */
async function settleResourceMarker(resourceId, deps) {
  const { data: row, error } = await deps.db.from("verse_resources")
    .select("id, moderation_status, metadata").eq("id", String(resourceId)).maybeSingle();
  if (error) throw error;
  const metadata = row?.metadata && typeof row.metadata === "object" ? row.metadata : null;
  const marker = metadata?.mediaAdmission;
  if (!row || !marker || typeof marker !== "object") return null;
  const now = new Date().toISOString();
  if (marker.state === "withdrawn_by_verse" && row.moderation_status === "clean") {
    const { error: writeError } = await deps.db.from("verse_resources").update({
      moderation_status: "removed",
      metadata: { ...metadata, mediaAdmission: { ...marker, state: "released_then_withdrawn", releasedAt: now } },
    }).eq("id", String(resourceId)).eq("moderation_status", "clean");
    if (writeError) throw writeError;
    return "withdrawal_honoured";
  }
  if (marker.state === "pending") {
    const { error: writeError } = await deps.db.from("verse_resources").update({
      metadata: { ...metadata, mediaAdmission: { ...marker, state: "released", releasedAt: now } },
    }).eq("id", String(resourceId));
    if (writeError) throw writeError;
    return "marker_released";
  }
  return null;
}

async function releaseSlot(subjectType, subjectId, deps, { admissionId, once }) {
  const effects = [];
  if (subjectType === "verse_profile") {
    let mirrored = false;
    await once("profile_settings_mirror", async () => { mirrored = await mirrorVerseProfileSetting(subjectId, deps); });
    if (mirrored) effects.push("profile_settings_mirrored");
  }
  if (subjectType === "verse_resource") {
    let outcome = null;
    await once("resource_marker", async () => { outcome = await settleResourceMarker(subjectId, deps); });
    if (outcome) effects.push(`resource_${outcome}`);
  }
  if (subjectType === "verse_visual") {
    // The database installed builder_config.showcase.<field>; the canonical
    // configuration writer recompiles the payload (and applies the position).
    const target = await readPendingTarget(deps.db, admissionId);
    if (target?.table === "verses" && Array.isArray(target.path) && target.path[0] === "showcase") {
      let applied = null;
      await once("verse_visual_apply", async () => {
        applied = await deps.applyReleasedVerseDesignVisual({
          verseId: target.key?.verse_id, field: target.path[1], value: target.value,
          positionField: target.positionField || null, position: target.position || null,
          previousValue: target.previousValue || null,
        });
        // A maintenance window, an unavailable writer, or (release 2.2.19g) a write conflict with a concurrent
        // config change: retry on a later lease.
        if (!applied?.applied && (Number(applied?.status) >= 500 || Number(applied?.status) === 409)) {
          throw Object.assign(new Error("verse_visual_apply_deferred"), { code: "verse_visual_apply_deferred" });
        }
      });
      // Release 2.2.19g (brief B7): an image that passed its check but that the config writer refused used to be
      // recorded as "applied" with nothing to show for it, so the owner saw the old image and no reason. Now the
      // refusal is its own recorded effect (the Command Panel reads it as "Not applied") and an error-level log.
      // An owner who changed the slot meanwhile, or a Verse that is gone, is not a failure.
      if (applied && !applied.applied && !["slot_changed", "verse_missing"].includes(applied.reason)) {
        await once(VERSE_VISUAL_NOT_APPLIED_EFFECT, async () => {
          deps.logger.error({
            admissionId, verseId: target.key?.verse_id ?? null, field: target.path[1],
            status: applied.status ?? null, reason: applied.reason ?? null, context: "mediaReleaseEffects.verseVisual",
          }, "A released Verse image could not be applied");
        });
        effects.push(VERSE_VISUAL_NOT_APPLIED_EFFECT);
      }
      effects.push(applied?.applied ? "verse_visual_applied" : `verse_visual_${applied?.reason || "recorded"}`);
      const verseId = Number(target.key?.verse_id);
      if (Number.isSafeInteger(verseId) && verseId > 0) {
        await once("verse_config_invalidated", () => deps.emitVerseConfigInvalidated({ verseId }));
        effects.push("verse_config_invalidated");
      }
    }
  }
  try {
    await once("media_invalidation", () => deps.dispatchMediaInvalidation());
    effects.push("media_invalidation");
  } catch (err) {
    // The DB trigger already queued the invalidation; the scheduler retries.
    deps.logger.warn({ err, context: "mediaReleaseEffects.invalidate" }, "Media invalidation dispatch deferred");
  }
  return { effects };
}

const runOnce = async (_name, effect) => effect();

export function createVerseReleaseEffects(overrides = {}) {
  const deps = { ...defaultDeps, ...overrides };

  return async function applyVerseReleaseEffects({ admissionId = null, subjectType, subjectId, delivery = null, once = runOnce } = {}) {
    if (!VERSE_RELEASE_SUBJECT_TYPES.includes(subjectType)) {
      return { handled: false, subjectType, effects: [] };
    }
    if (subjectType === "verse_chat_message" && !(await subjectIsVisible(deps.db, subjectType, subjectId))) {
      // Re-held or removed between release and drain: no recipient effect.
      return { handled: true, subjectType, effects: [], skipped: "subject_not_visible" };
    }
    const out = subjectType === "verse_chat_message"
      ? await releaseVerseChatMessage(subjectId, deps, { delivery, once })
      : await releaseSlot(subjectType, subjectId, deps, { admissionId, once });
    deps.logger.info({ admissionId, subjectType, delivery, effects: out.effects, skipped: out.skipped || null },
      "Verse media release effects applied");
    return { handled: true, subjectType, ...out };
  };
}

/** Direct entry point (tests, operator tooling). */
export const applyVerseReleaseEffects = createVerseReleaseEffects();

/**
 * The drainer's handler shape: `handler(row, { db, deps, once })`. `once(name,
 * fn)` (media_safety_record_release_effect_v1) makes each effect idempotent per
 * outbox row. A thrown error leaves the row for the next lease; a skip is a
 * completed row.
 */
export function drainerHandlerFor(apply = applyVerseReleaseEffects) {
  return async function verseReleaseHandler(row, { db, once } = {}) {
    const run = db && db !== supabase ? createVerseReleaseEffects({ db }) : apply;
    const result = await run({
      admissionId: row?.admission_id ?? null,
      subjectType: row?.subject_type,
      subjectId: row?.subject_id,
      delivery: row?.delivery || null,
      once: typeof once === "function" ? once : runOnce,
    });
    return result.skipped ? { skipped: result.skipped } : { delivered: true, effects: result.effects };
  };
}

/** Register every Verse subject type with the drainer. Idempotent. */
export function registerVerseReleaseEffects(register = registerReleaseEffect) {
  const handler = drainerHandlerFor();
  for (const subjectType of VERSE_RELEASE_SUBJECT_TYPES) register(subjectType, handler);
  return VERSE_RELEASE_SUBJECT_TYPES;
}

registerVerseReleaseEffects();
