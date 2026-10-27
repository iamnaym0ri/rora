// parking2 §6 / §7 — verse-scoped moderation service.
//
// Owns reads/writes to `verse_moderation_reports` and
// `verse_moderation_actions` (migration 062). Resilient to missing
// tables: when the migration has not been applied, list/create return
// `{ available: false, ... }` so the API can stay honest instead of
// erroring 500. Every state-changing path also emits a
// `verse_audit_events` row through auditService.

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { recordVerseAuditEvent } from "./auditService.js";
import { openMessageRow } from "../../roraArch/contracts/protectedConversations.js";
// Hybrid Club Phase 2 — Prompt Engine moderation targets (instance-native;
// resolve a prompt / prompt_response to THIS verse, never via templateKey).
import { getPromptById, getResponseById } from "../promptEngine/promptEngineModel.js";
// Hybrid Club Phase 3 — Presence Trace moderation target (member-authored note
// text; resolve a trace to THIS verse, never via templateKey).
import { getTraceById } from "../presenceTrace/presenceTraceModel.js";
// Hybrid Club Phase 4 — Hearth soft-drop moderation target. Resolve by
// verse_id only; hidden/deleted drops still belong to the verse for review.
import { getDropById } from "../hearthGA/hearthGAModel.js";
// HYBRID CLUB Phase 5 — Open Hours Cadence: resolve a cadence (ritual template
// text) to THIS verse for host-text moderation. Ritual RESPONSES are already
// covered by the `prompt_response` branch (ritual prompts are verse_prompts).
import { getCadenceById } from "../openHoursCadence/cadenceModel.js";
// HYBRID CLUB Phase 6 — Open Hours featured response wrapper. The underlying
// user text is still a prompt_response; this branch verifies the spotlight row
// itself belongs to the same verse and exposes the wrapped response id.
import { getFeaturedResponseById } from "../openHoursGA/openHoursGAModel.js";
// VERSE RESOURCES R4 — resource moderation target. Resolve a resource to THIS
// verse (cross-verse fence in the model), gate by reporter viewability (pure
// evaluator), and snapshot public-safe metadata only. The remove/restore state
// change goes through the resource service (reached from the report PATCH).
import { getResourceById } from "../resources/verseResourceModel.js";
// PHASE 5b.1 — one list of "which target types carry an object id", shared with
// the request schema and mirrored by the database's `target_present` CHECK.
import { VERSE_MODERATION_OBJECT_ID_TARGETS } from "../schemas/verseModerationReportCreateSchema.js";
import { canViewResource, normalizeContext as normalizeResourceContext } from "../resources/verseResourcePermissions.js";
import { moderateResource as moderateResourceTargetDefault } from "../resources/verseResourceService.js";

const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205"]);

function isMissingTable(error) {
  if (!error) return false;
  const code = String(error.code || "").trim();
  if (MISSING_TABLE_CODES.has(code)) return true;
  const msg = String(error.message || "").toLowerCase();
  return msg.includes("verse_moderation_") && msg.includes("does not exist");
}

function clampNumber(value, max) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(n, max);
}

function clean(value, max = 2000) {
  if (value == null) return null;
  const s = String(value).trim();
  if (!s) return null;
  return s.slice(0, max);
}

function urlDomain(url) {
  if (!url) return null;
  try { return new URL(String(url)).host || null; } catch { return null; }
}

// VERSE RESOURCES R4 — public-safe report snapshot for a resource target.
// Captures the metadata a moderator needs to review what was reported and where
// it appeared. PRIVACY: file-backed resources expose only mime/size/filename +
// `storage_public_safe: true` — never a raw/signed/private URL, and never any
// claim of byte privacy. Link resources expose only the URL domain. The
// `reported_from` block carries the channel placement context (the report
// ORIGIN), never the moderation target — the target stays resource/resource_id.
export function buildResourceReportSnapshot({ resource, verseId, context = null }) {
  const fileBacked = ["file", "image", "pdf"].includes(String(resource.resource_type));
  const snapshot = {
    kind: "resource",
    resource_id: String(resource.id),
    verse_id: Number(resource.verse_id ?? verseId),
    title: resource.title || null,
    description: resource.description || null,
    resource_type: resource.resource_type || null,
    visibility: resource.visibility || "members",
    status: resource.status || "active",
    moderation_status: resource.moderation_status || "clean",
    created_by_user_id: resource.created_by_user_id != null ? Number(resource.created_by_user_id) : null,
    created_by_subaccount_id: resource.created_by_subaccount_id != null ? Number(resource.created_by_subaccount_id) : null,
    created_at: resource.created_at || null,
  };
  if (String(resource.resource_type) === "link") {
    snapshot.url_domain = urlDomain(resource.url);
  }
  if (fileBacked) {
    // R6: report the ACTUAL storage posture. NEVER a public_url, signed_url, or
    // raw private URL — only bounded metadata + the access mode. A private file
    // is storage_public_safe:false (the bytes are not world-readable); a
    // public/legacy file remains storage_public_safe:true. No object key or
    // bucket is included either.
    const accessMode = String(resource.storage_access_mode || "public").toLowerCase() === "private"
      ? "private"
      : "public";
    snapshot.storage = {
      mime_type: resource.mime_type || null,
      size_bytes: Number.isFinite(Number(resource.size_bytes)) ? Number(resource.size_bytes) : null,
      original_filename: resource.original_filename || null,
      // accessMode is "public" for legacy/public files and "private" for
      // signed-access files. No boolean field is named with the words
      // "private"/"signed"/"secure" so a public snapshot stays free of any
      // privacy substring (the moderation contract asserts that). Private-ness
      // is read from the accessMode value.
      storage_access_mode: accessMode,
      storage_public_safe: accessMode !== "private",
    };
  }
  const ctx = context && typeof context === "object" ? context : null;
  if (ctx) {
    const reportedFrom = {
      link_id: ctx.link_id != null ? String(ctx.link_id) : null,
      scope_type: ctx.scope_type || null,
      scope_id: ctx.scope_id != null ? String(ctx.scope_id) : null,
      // Open Hours cadence placements carry the cadence id so a moderator can
      // see which ritual the material hung off (null for verse/channel/main).
      cadence_id: ctx.cadence_id != null ? String(ctx.cadence_id) : null,
      channel_id: ctx.channel_id != null ? Number(ctx.channel_id) : null,
      channel_slug: ctx.channel_slug || ctx.channel_name || null,
      surface: ctx.surface || null,
    };
    // Only attach when at least one field is meaningful.
    if (Object.values(reportedFrom).some((v) => v != null)) {
      snapshot.reported_from = reportedFrom;
    }
  }
  return snapshot;
}

// ─── Validation helpers ─────────────────────────────────────────────

async function ensureChannelBelongsToVerse({ db, verseId, channelId, roomId = null }) {
  const { data, error } = await db
    .from("verse_chat_channels")
    .select("id, verse_id, room_id")
    .eq("id", Number(channelId))
    .maybeSingle();
  if (error) {
    logger.warn({ err: error, channelId }, "channel lookup failed for report");
    return { ok: false, code: 500, error: "channel lookup failed" };
  }
  if (!data) return { ok: false, code: 404, error: "channel not found" };
  if (Number(data.verse_id) !== Number(verseId)) {
    return { ok: false, code: 403, error: "channel not in this verse" };
  }
  if (roomId && data.room_id != null && Number(data.room_id) !== Number(roomId)) {
    return { ok: false, code: 400, error: "channel not in supplied room" };
  }
  return { ok: true, channel: data };
}

async function ensureRoomBelongsToVerse({ db, verseId, roomId }) {
  const { data, error } = await db
    .from("verse_chat_rooms")
    .select("id, verse_id")
    .eq("id", Number(roomId))
    .maybeSingle();
  if (error) {
    logger.warn({ err: error, roomId }, "room lookup failed for report");
    return { ok: false, code: 500, error: "room lookup failed" };
  }
  if (!data) return { ok: false, code: 404, error: "room not found" };
  if (Number(data.verse_id) !== Number(verseId)) {
    return { ok: false, code: 403, error: "room not in this verse" };
  }
  return { ok: true, room: data };
}

export async function ensureTargetBelongsToVerse({
  verseId,
  targetType,
  channelId,
  roomId,
  messageId,
  reportedUserId,
  postId,
  // R4 — reporter identity/role + placement context, used only by the resource
  // branch to gate viewability and snapshot the report origin.
  reporterUserId = null,
  reporterRole = null,
  reportContext = null,
  db = supabase,
}) {
  if (targetType === "verse") return { ok: true };
  if (targetType === "channel") {
    if (!channelId) return { ok: false, code: 400, error: "channel_id required" };
    return ensureChannelBelongsToVerse({ db, verseId, channelId, roomId });
  }
  if (targetType === "post") {
    if (!postId) return { ok: false, code: 400, error: "post_id required" };
    const { data: postRow, error: postErr } = await db
      .from("rora_posts")
      .select("id, verse_id, verse_type")
      .eq("id", String(postId))
      .maybeSingle();
    if (postErr) {
      logger.warn({ err: postErr, postId }, "post lookup failed for report");
      return { ok: false, code: 500, error: "post lookup failed" };
    }
    if (!postRow) return { ok: false, code: 404, error: "post not found" };
    // Self-verse posts are instance-keyed: rora_posts.verse_id === String(verseId).
    if (String(postRow.verse_id) === String(verseId)) return { ok: true };
    // Predefined verses key posts by verse_type; accept when this verse's type
    // matches the post's stored verse_id.
    const { data: verseRow, error: verseErr } = await db
      .from("verses")
      .select("verse_id, verse_type")
      .eq("verse_id", Number(verseId))
      .maybeSingle();
    if (verseErr) {
      logger.warn({ err: verseErr, verseId }, "verse lookup failed for post report");
      return { ok: false, code: 500, error: "post lookup failed" };
    }
    if (verseRow && String(postRow.verse_id) === String(verseRow.verse_type)) {
      return { ok: true };
    }
    return { ok: false, code: 403, error: "post not in this verse" };
  }
  if (targetType === "message") {
    if (!messageId) return { ok: false, code: 400, error: "message_id required" };
    // SELF-VERSE MVP REPAIR — Phase 6. `verse_chat_messages` has NO `verse_id`
    // column; selecting it errored (42703) and turned every message-target
    // check into a 500. A chat message is bound to a verse THROUGH its
    // room/channel: message.channel_id → verse_chat_channels.verse_id, or
    // message.room_id → verse_chat_rooms.verse_id. Resolve via that shape only.
    const { data, error } = await db
      .from("verse_chat_messages")
      .select("id, channel_id, room_id, recipe_instance_id")
      .eq("id", String(messageId))
      .maybeSingle();
    if (error) {
      logger.warn({ err: error, messageId }, "message lookup failed for report");
      return { ok: false, code: 500, error: "message lookup failed" };
    }
    if (!data) return { ok: false, code: 404, error: "message not found" };
    if (channelId && data.channel_id != null && Number(data.channel_id) !== Number(channelId)) {
      return { ok: false, code: 400, error: "message not in supplied channel" };
    }
    if (roomId && data.room_id != null && Number(data.room_id) !== Number(roomId)) {
      return { ok: false, code: 400, error: "message not in supplied room" };
    }

    let resolvedVerseRoomId = data.room_id != null ? Number(data.room_id) : null;
    if (data.channel_id != null) {
      const channelCheck = await ensureChannelBelongsToVerse({
        db,
        verseId,
        channelId: Number(data.channel_id),
        roomId: data.room_id != null ? Number(data.room_id) : roomId,
      });
      if (!channelCheck.ok) return { ...channelCheck, error: "message not in this verse" };
      if (channelCheck.channel?.room_id != null) resolvedVerseRoomId = Number(channelCheck.channel.room_id);
    } else if (data.room_id != null) {
      const roomCheck = await ensureRoomBelongsToVerse({
        db,
        verseId,
        roomId: Number(data.room_id),
      });
      if (!roomCheck.ok) return { ...roomCheck, error: "message not in this verse" };
    } else {
      // No room/channel binding — resolve through neither column means we cannot
      // attribute the message to a verse. Fail closed (never via verse_id).
      return { ok: false, code: 403, error: "message verse binding unavailable" };
    }

    return {
      ok: true,
      target: {
        kind: "message",
        messageId: String(data.id),
        verseId: Number(verseId),
        roomId: resolvedVerseRoomId,
        channelId: data.channel_id != null ? Number(data.channel_id) : null,
        recipeInstanceId: data.recipe_instance_id != null ? String(data.recipe_instance_id) : null,
      },
    };
  }
  if (targetType === "user") {
    if (!reportedUserId) return { ok: false, code: 400, error: "reported_user_id required" };
    const uid = Number(reportedUserId);
    if (!Number.isFinite(uid) || uid <= 0) {
      return { ok: false, code: 400, error: "invalid reported_user_id" };
    }
    const { data: membership, error: memErr } = await db
      .from("verse_memberships")
      .select("id")
      .eq("verse_id", Number(verseId))
      .eq("user_id", uid)
      .eq("status", "active")
      .maybeSingle();
    if (memErr) {
      logger.warn({ err: memErr, reportedUserId: uid, verseId }, "reported user membership lookup failed");
      return { ok: false, code: 500, error: "reported user lookup failed" };
    }
    if (membership) return { ok: true };
    const { data: verse, error: verseErr } = await db
      .from("verses")
      .select("verse_id, owner_user_id")
      .eq("verse_id", Number(verseId))
      .maybeSingle();
    if (verseErr) {
      logger.warn({ err: verseErr, verseId }, "verse owner lookup failed for report");
      return { ok: false, code: 500, error: "reported user lookup failed" };
    }
    if (verse && Number(verse.owner_user_id) === uid) return { ok: true };
    return { ok: false, code: 403, error: "reported user not in this verse" };
  }
  // HYBRID CLUB Phase 2 — Prompt-Engine targets. The prompt / response id rides
  // in `message_id` (the overloaded id column, exactly like `post`). The model
  // reads scope by verse_id, so a row from another verse fails closed (404), and
  // a not-yet-applied Prompt-Engine table degrades to 404 (never a 500).
  if (targetType === "prompt" || targetType === "prompt_response") {
    const id = messageId || postId;
    if (!id) return { ok: false, code: 400, error: `${targetType} id required` };
    try {
      if (targetType === "prompt") {
        const prompt = await getPromptById({ promptId: String(id), verseId: Number(verseId) });
        if (!prompt) return { ok: false, code: 404, error: "prompt not in this verse" };
        return {
          ok: true,
          target: {
            kind: "prompt",
            promptId: String(prompt.id),
            verseId: Number(verseId),
            recipeInstanceId: prompt.recipe_instance_id != null ? String(prompt.recipe_instance_id) : null,
          },
        };
      }
      const response = await getResponseById({ responseId: String(id), verseId: Number(verseId) });
      if (!response) return { ok: false, code: 404, error: "prompt response not in this verse" };
      return {
        ok: true,
        target: {
          kind: "prompt_response",
          responseId: String(response.id),
          promptId: String(response.prompt_id),
          verseId: Number(verseId),
          subaccountId: response.subaccount_id != null ? Number(response.subaccount_id) : null,
        },
      };
    } catch (err) {
      logger.warn({ err, id, verseId }, "prompt target lookup failed for report");
      return { ok: false, code: 500, error: `${targetType} lookup failed` };
    }
  }
  // HYBRID CLUB Phase 3 — Presence Trace target. The trace id rides in
  // `message_id` (the overloaded id column, exactly like `prompt`/`post`). The
  // model read scopes by verse_id, so a trace from another verse fails closed
  // (404), and a not-yet-applied table degrades to 404 (never a 500).
  if (targetType === "presence_trace") {
    const id = messageId || postId;
    if (!id) return { ok: false, code: 400, error: "presence_trace id required" };
    try {
      const trace = await getTraceById({ traceId: String(id), verseId: Number(verseId) });
      if (!trace) return { ok: false, code: 404, error: "presence trace not in this verse" };
      return {
        ok: true,
        target: {
          kind: "presence_trace",
          traceId: String(trace.id),
          verseId: Number(verseId),
          subaccountId: trace.subaccount_id != null ? Number(trace.subaccount_id) : null,
          traceKind: trace.kind || null,
        },
      };
    } catch (err) {
      logger.warn({ err, id, verseId }, "presence_trace target lookup failed for report");
      return { ok: false, code: 500, error: "presence_trace lookup failed" };
    }
  }
  // HYBRID CLUB Phase 4 — Hearth soft-drop target. The drop id rides in
  // `message_id` (the overloaded object id column). The model read scopes by
  // verse_id, so a drop from another verse fails closed.
  if (targetType === "hearth_drop") {
    const id = messageId || postId;
    if (!id) return { ok: false, code: 400, error: "hearth_drop id required" };
    try {
      const drop = await getDropById({ dropId: String(id), verseId: Number(verseId) });
      if (!drop) return { ok: false, code: 404, error: "hearth drop not in this verse" };
      return {
        ok: true,
        target: {
          kind: "hearth_drop",
          dropId: String(drop.id),
          verseId: Number(verseId),
          subaccountId: drop.subaccount_id != null ? Number(drop.subaccount_id) : null,
          dropKind: drop.kind || null,
          status: drop.status || null,
        },
      };
    } catch (err) {
      logger.warn({ err, id, verseId }, "hearth_drop target lookup failed for report");
      return { ok: false, code: 500, error: "hearth_drop lookup failed" };
    }
  }
  // HYBRID CLUB Phase 5 — Open Hours Cadence target (host-authored ritual
  // template text). The cadence id rides in `message_id` (the overloaded object
  // id column). The model read scopes by verse_id, so a cadence from another
  // verse fails closed (404), and a not-yet-applied table degrades to 404.
  if (targetType === "cadence") {
    const id = messageId || postId;
    if (!id) return { ok: false, code: 400, error: "cadence id required" };
    try {
      const cadence = await getCadenceById({ cadenceId: String(id), verseId: Number(verseId) });
      if (!cadence) return { ok: false, code: 404, error: "cadence not in this verse" };
      return {
        ok: true,
        target: {
          kind: "cadence",
          cadenceId: String(cadence.id),
          verseId: Number(verseId),
          recipeInstanceId: cadence.recipe_instance_id != null ? String(cadence.recipe_instance_id) : null,
          createdBy: cadence.created_by != null ? Number(cadence.created_by) : null,
        },
      };
    } catch (err) {
      logger.warn({ err, id, verseId }, "cadence target lookup failed for report");
      return { ok: false, code: 500, error: "cadence lookup failed" };
    }
  }
  if (targetType === "open_hours_featured_response") {
    const id = messageId || postId;
    if (!id) return { ok: false, code: 400, error: "featured response id required" };
    try {
      const feature = await getFeaturedResponseById({ featureId: String(id), verseId: Number(verseId) });
      if (!feature) return { ok: false, code: 404, error: "featured response not in this verse" };
      return {
        ok: true,
        target: {
          kind: "open_hours_featured_response",
          featureId: String(feature.id),
          responseId: String(feature.response_id),
          promptId: String(feature.prompt_id),
          cadenceId: String(feature.cadence_id),
          verseId: Number(verseId),
          recipeInstanceId: feature.recipe_instance_id != null ? String(feature.recipe_instance_id) : null,
        },
      };
    } catch (err) {
      logger.warn({ err, id, verseId }, "open_hours_featured_response target lookup failed for report");
      return { ok: false, code: 500, error: "open_hours_featured_response lookup failed" };
    }
  }
  // VERSE RESOURCES R4 — resource target. The resource id rides in `message_id`
  // (the overloaded object-id column, like post/prompt/hearth_drop). The model
  // read is verse-scoped, so a resource from another verse fails closed (404),
  // and a not-yet-applied resources table degrades to 404 (never a 500). The
  // reporter must be able to SEE the resource (members never report owner_only/
  // removed/deleted rows); managers may still resolve an already-removed one.
  if (targetType === "resource") {
    const id = messageId || postId;
    if (!id) return { ok: false, code: 400, error: "resource id required" };
    try {
      const resource = await getResourceById({ resourceId: String(id), verseId: Number(verseId) }, db);
      if (!resource) return { ok: false, code: 404, error: "resource not in this verse" };
      // Build a viewer context from the reporter's resolved role. The report
      // route only admits active members / the owner, so we synthesize an ACTIVE
      // membership (the evaluator gates manager status on active membership);
      // canViewResource then enforces visibility + lifecycle (owner_only/removed/
      // deleted hidden from non-managers, visible to owner/mod managers).
      const viewer = normalizeResourceContext({
        userId: reporterUserId != null ? Number(reporterUserId) : null,
        membership: { status: "active", role: reporterRole || "member" },
        verseAccessAllows: true,
      });
      if (!canViewResource(viewer, resource)) {
        // Fail closed without leaking existence to a reporter who can't see it.
        return { ok: false, code: 404, error: "resource not in this verse" };
      }
      return {
        ok: true,
        target: {
          kind: "resource",
          resourceId: String(resource.id),
          verseId: Number(verseId),
          snapshot: buildResourceReportSnapshot({ resource, verseId, context: reportContext }),
        },
      };
    } catch (err) {
      logger.warn({ err, id, verseId }, "resource target lookup failed for report");
      return { ok: false, code: 500, error: "resource lookup failed" };
    }
  }
  return { ok: false, code: 400, error: "unknown target_type" };
}

// PHASE 5b.1 — `actor_type` / `actor_ref` default to a user, so every existing
// caller keeps working unchanged; a machine passes them explicitly.
function withActorIdentity(row) {
  const actorType = row.actor_type || "user";
  if (actorType === "user") {
    return { ...row, actor_type: "user", actor_ref: null };
  }
  // The database's shape CHECK refuses a non-user action that still names a
  // person, so the user id is cleared here rather than relied upon to be absent.
  return { ...row, actor_type: actorType, actor_user_id: null, actor_ref: row.actor_ref || null };
}

async function insertModerationAction({ db, row }) {
  row = withActorIdentity(row);
  const { data, error } = await db
    .from("verse_moderation_actions")
    .insert(row)
    .select("id")
    .maybeSingle();
  if (error) {
    if (isMissingTable(error)) {
      return { ok: false, code: 503, error: "moderation action backend not available", available: false };
    }
    logger.error({ err: error, verseId: row.verse_id, reportId: row.report_id }, "insertModerationAction failed");
    return { ok: false, code: 500, error: "failed to record moderation action" };
  }
  return { ok: true, action: { id: data?.id || null, ...row } };
}

async function deleteReportAfterActionFailure({ db, reportId, verseId }) {
  try {
    const { error } = await db
      .from("verse_moderation_reports")
      .delete()
      .eq("id", Number(reportId));
    if (error) {
      logger.error({ err: error, reportId, verseId }, "failed to clean report after action insert failure");
    }
  } catch (err) {
    logger.error({ err, reportId, verseId }, "deleteReportAfterActionFailure threw");
  }
}

// VERSE-B6S2 migration #4 (iMac SR-EE2-02, #851): a report decision and its
// history row commit in ONE transaction, so nothing is ever compensated: a
// failure writes neither, and a report row that shows a decision is final.
export const REPORT_DECISION_RPC = "decide_verse_moderation_report_v1";

function isMissingDecisionFunction(error) {
  const code = String(error?.code || "").trim();
  if (code === "PGRST202" || code === "42883") return true;
  const msg = String(error?.message || "").toLowerCase();
  return msg.includes(REPORT_DECISION_RPC) && (msg.includes("does not exist") || msg.includes("could not find"));
}

function auditEventTypeForAction(actionType) {
  if (actionType === "created") return "moderation.report.created";
  if (actionType === "resolved") return "moderation.report.resolved";
  if (actionType === "dismissed") return "moderation.report.dismissed";
  if (actionType === "escalated") return "moderation.report.escalated";
  if (actionType === "note_added") return "moderation.report.note_added";
  if (actionType === "assigned") return "moderation.report.assigned";
  return "moderation.report.status_changed";
}

async function recordModerationAudit({
  auditRecorder,
  verseId,
  actorUserId,
  // PHASE 5b.1 — who acted, when it is not a person. Nullable actor ids are
  // already legal on `verse_audit_events`; these two make the row say WHO
  // instead of leaving a hole where a person would be.
  actorType = "user",
  actorRef = null,
  reportId,
  action,
  fromStatus = null,
  toStatus = null,
  targetType = null,
  reason = null,
  severity = null,
  actionId = null,
}) {
  const eventType = auditEventTypeForAction(action);
  const actorLabel = actorType === "user"
    ? `user ${actorUserId}`
    : `${actorType} ${actorRef || "unknown"}`;
  const summary = action === "created"
    ? `Report opened: ${targetType || "target"} / ${reason || "unknown"}`
    : `Report ${action.replace(/_/g, " ")} by ${actorLabel}`;
  try {
    return await auditRecorder({
      verseId,
      actorUserId,
      eventType,
      entityType: "verse_moderation_report",
      entityId: String(reportId),
      summary,
      metadata: {
        action,
        action_id: actionId,
        from: fromStatus,
        to: toStatus,
        target_type: targetType,
        reason,
        severity,
        actor_type: actorType,
        actor_ref: actorRef,
      },
    });
  } catch (err) {
    logger.error({ err, verseId, reportId, action }, "recordModerationAudit threw");
    return { recorded: false, available: true };
  }
}

// ─── Mutations ──────────────────────────────────────────────────────

export async function createReport({
  verseId,
  reporterUserId,
  // R4 — reporter's resolved role ("owner"/"mod"/membership role). Used by the
  // resource branch to gate viewability; non-resource targets ignore it.
  reporterRole = null,
  // PHASE 5b.1 — WHO RAISED THIS, when it is not a person.
  //
  // `reporterType` defaults to `user`, so every existing caller — the HTTP
  // route, the E2E scripts, the contract tests — is unchanged. A bound service
  // passes `service` plus a `reporterRef` naming itself, and NO user id: the
  // Verse plane can now say "a machine filed this" instead of borrowing an
  // account, which is what 5b's env-var workaround existed to paper over.
  reporterType = "user",
  reporterRef = null,
  body,
  db = supabase,
  auditRecorder = recordVerseAuditEvent,
}) {
  if (!verseId) return { ok: false, code: 400, error: "missing verseId" };

  const normalizedReporterType = String(reporterType || "user").toLowerCase();
  if (!["user", "service", "operator"].includes(normalizedReporterType)) {
    return { ok: false, code: 400, error: "invalid reporter_type" };
  }
  // The database enforces this shape too. Refusing here means a bad caller gets
  // a 400 that names the problem rather than a 23514 the route turns into a 500.
  const isUserReport = normalizedReporterType === "user";
  if (isUserReport && !reporterUserId) {
    return { ok: false, code: 400, error: "missing reporterUserId" };
  }
  if (!isUserReport && !clean(reporterRef, 160)) {
    return { ok: false, code: 400, error: `${normalizedReporterType} report requires a reporter reference` };
  }
  const targetType = String(body?.target_type || "").trim().toLowerCase();
  const reason = String(body?.reason || "").trim();
  if (!targetType || !reason) {
    return { ok: false, code: 400, error: "target_type and reason required" };
  }
  const channelId       = body?.channel_id ? Number(body.channel_id) : null;
  const roomId          = body?.room_id ? Number(body.room_id) : null;
  const messageId       = body?.message_id != null ? String(body.message_id) : null;
  const postId          = body?.post_id != null ? String(body.post_id) : null;
  const reportedUserId  = body?.reported_user_id ? Number(body.reported_user_id) : null;
  const severity        = body?.severity ? String(body.severity).toLowerCase() : "normal";
  // R4 — resource placement context (link/scope/channel + surface).
  const reportContext   = body?.context && typeof body.context === "object" ? body.context : null;

  const targetCheck = await ensureTargetBelongsToVerse({
    verseId,
    targetType,
    channelId,
    roomId,
    messageId,
    reportedUserId,
    postId,
    reporterUserId,
    reporterRole,
    reportContext,
    db,
  });
  if (!targetCheck.ok) return targetCheck;

  // R4 — resource report snapshot (public-safe metadata + placement context).
  // Persisted into the "created" moderation-action metadata (the existing
  // structure that carries per-report context) and echoed back to the caller.
  const resourceSnapshot = targetCheck.target?.kind === "resource"
    ? targetCheck.target.snapshot
    : null;

  const row = {
    verse_id: Number(verseId),
    channel_id: channelId,
    room_id: roomId,
    // The reports table has no dedicated per-kind id column, so EVERY
    // object-carrying target rides in `message_id` and `target_type`
    // disambiguates. patchReport only ever touches status/notes — it never acts
    // on message_id — so this is safe.
    //
    // PHASE 5b.1 — this used to special-case `post` alone, which meant a caller
    // supplying `post_id` for one of the Hybrid Club targets left `message_id`
    // null and hit the `target_present` CHECK. `ensureTargetBelongsToVerse` has
    // always accepted either field for those kinds; now the writer does too.
    message_id: VERSE_MODERATION_OBJECT_ID_TARGETS.includes(targetType)
      ? (messageId ?? postId)
      : messageId,
    reported_user_id: reportedUserId,
    reporter_user_id: isUserReport ? Number(reporterUserId) : null,
    reporter_type: normalizedReporterType,
    reporter_ref: isUserReport ? null : clean(reporterRef, 160),
    target_type: targetType,
    reason: clean(reason, 80),
    details: clean(body?.details, 2000),
    status: "open",
    severity,
  };

  // VERSE-B6 1.23 / SR6-04 — a member's report is filed once.
  //
  // The durable boundary is the partial unique index
  // `verse_moderation_reports_open_member_target_uniq` (migration
  // VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql): one OPEN report per
  // member and target. This read answers the ordinary repeat; the index answers
  // two overlapping requests (the second insert fails with 23505 and is
  // answered with the first report below). Scoped to the reporter: two members
  // reporting one message are two reports. A resolved or dismissed report does
  // not block a new one. If the prior-report check cannot be read, nothing is
  // filed: an unknown answer is never turned into a second filing.
  const findOpenPrior = async () => {
    let prior = db
      .from("verse_moderation_reports")
      .select("*")
      .eq("verse_id", Number(verseId))
      .eq("reporter_user_id", Number(reporterUserId))
      .eq("target_type", targetType)
      .in("status", ["open", "reviewing", "escalated"]);
    for (const column of ["channel_id", "room_id", "message_id", "reported_user_id"]) {
      // Exactly the index's equality (NULLS NOT DISTINCT): null matches null.
      prior = row[column] == null ? prior.is(column, null) : prior.eq(column, row[column]);
    }
    return prior.order("id", { ascending: false }).limit(1);
  };
  if (isUserReport) {
    const { data: priorRows, error: priorError } = await findOpenPrior();
    if (priorError) {
      if (isMissingTable(priorError)) {
        return { ok: false, code: 503, error: "moderation backend not available", available: false };
      }
      logger.warn({ err: priorError, verseId }, "report duplicate check failed; nothing filed");
      return { ok: false, code: 503, error: "report_check_unavailable" };
    }
    if (Array.isArray(priorRows) && priorRows[0]) {
      return { ok: true, report: priorRows[0], duplicate: true };
    }
  }

  const { data, error } = await db
    .from("verse_moderation_reports")
    .insert(row)
    .select("*")
    .maybeSingle();

  if (error) {
    if (isMissingTable(error)) {
      return { ok: false, code: 503, error: "moderation backend not available", available: false };
    }
    // An overlapping filing of the same open report committed first (SR6-04).
    if (isUserReport && String(error.code) === "23505") {
      const { data: winnerRows, error: winnerError } = await findOpenPrior();
      if (!winnerError && Array.isArray(winnerRows) && winnerRows[0]) {
        return { ok: true, report: winnerRows[0], duplicate: true };
      }
      logger.warn({ err: winnerError || error, verseId }, "report conflict could not be resolved; nothing filed");
      return { ok: false, code: 503, error: "report_state_unknown" };
    }
    logger.error({ err: error, verseId }, "createReport failed");
    return { ok: false, code: 500, error: "failed to create report" };
  }

  const actionResult = await insertModerationAction({
    db,
    row: {
      report_id: data.id,
      verse_id: Number(verseId),
      actor_user_id: isUserReport ? Number(reporterUserId) : null,
      actor_type: normalizedReporterType,
      actor_ref: isUserReport ? null : clean(reporterRef, 160),
      action: "created",
      from_status: null,
      to_status: "open",
      note: null,
      metadata: {
        target_type: targetType,
        reason: row.reason,
        // R4 — resource snapshot rides in the created-action metadata so the
        // report carries what was reported + where it appeared, without a new
        // reports column. Null for every non-resource target.
        ...(resourceSnapshot ? { resource_snapshot: resourceSnapshot } : {}),
      },
    },
  });
  if (!actionResult.ok) {
    await deleteReportAfterActionFailure({ db, reportId: data.id, verseId });
    return actionResult;
  }

  await recordModerationAudit({
    auditRecorder,
    verseId,
    // `verse_audit_events.actor_user_id` is already nullable, so a machine's
    // audit row records the act without naming a person. The actor's identity
    // travels in metadata, the same way the Design Studio binding audit carries
    // an operator id beside a NULL actor.
    actorUserId: isUserReport ? reporterUserId : null,
    actorType: normalizedReporterType,
    actorRef: isUserReport ? null : clean(reporterRef, 160),
    reportId: data.id,
    action: "created",
    fromStatus: null,
    toStatus: "open",
    targetType,
    reason: row.reason,
    severity,
    actionId: actionResult.action?.id || null,
  });

  // Surface this report in the PLATFORM moderation queue.
  //
  // Two report systems existed and did not talk to each other: a Verse report
  // landed in `verse_moderation_reports`, while the admin panel's queue lists
  // `moderation_subject_state` rows whose decision_state is pending_review. So a
  // member reporting an explicit image in the global room filed a report the
  // Verse owner could see and a platform moderator could not.
  //
  // Escalating here means the reported content itself enters the queue, carrying
  // the reason and a pointer back to the report — "what brought them here" is
  // the subject, not a bare user id.
  //
  // Fire-and-forget: a queue write must not fail a report that is already
  // safely stored. The Verse-side record is the durable one.
  escalateReportToPlatformQueue({ report: data, targetType, severity })
    .catch((err) => logger?.error?.(
      { err, reportId: data?.id, context: "createReport.escalate" },
      "Report stored but not escalated to the platform queue",
    ));

  return { ok: true, report: data, snapshot: resourceSnapshot, available: true };
}

/**
 * Mirror a Verse report into `moderation_subject_state` so it appears in the
 * platform review queue.
 *
 * Maps the Verse target vocabulary onto the platform subject vocabulary. A
 * target with no platform equivalent is skipped rather than guessed at — an
 * unmapped type in the queue is worse than an absent one, because a moderator
 * would act on a subject the system cannot then resolve.
 */
const REPORT_TARGET_TO_SUBJECT = Object.freeze({
  message: "verse_chat_message",
  post: "verse_post",
  user: "verse_subaccount_profile",
});

async function escalateReportToPlatformQueue({ report, targetType, severity }) {
  const subjectType = REPORT_TARGET_TO_SUBJECT[String(targetType || "")];
  if (!subjectType) return;

  const subjectId =
    targetType === "message" ? report?.message_id :
    targetType === "post" ? report?.message_id :
    targetType === "user" ? report?.reported_user_id : null;
  if (subjectId == null) return;

  // Never downgrade. If the scanner already removed this, a later user report
  // must not walk it back to "someone should look at this".
  const { data: existing } = await supabase
    .from("moderation_subject_state")
    .select("visibility_state, decision_state")
    .eq("subject_type", subjectType)
    .eq("subject_id", String(subjectId))
    .maybeSingle();
  if (existing?.decision_state === "actioned" || existing?.visibility_state === "removed") return;

  await supabase.from("moderation_subject_state").upsert({
    subject_type: subjectType,
    subject_id: String(subjectId),
    origin_architecture: "verse",
    verse_type: null,
    owner_user_id: report?.reported_user_id ?? null,
    visibility_state: existing?.visibility_state || "visible",
    decision_state: "pending_review",
    reason_codes: [`user_report:${report?.reason || "unspecified"}`],
    confidence_scores: { user_report: 1, severity: String(severity || "normal") },
    updated_at: new Date().toISOString(),
  }, { onConflict: "subject_type,subject_id" });
}

/**
 * What a Verse owner or moderator may see of a report in their queue
 * (VERSE-B6 1.17/1.23, U10). An allowlist, not a redaction: the reporter's Main
 * user id, the service reference's internal routing and the raw `metadata`
 * structurally cannot travel through it. The queue needs to know WHAT was
 * reported, WHY, its state and whether the viewer filed it; it never needs WHO
 * filed it, and sending that to the reported community's owner would invite
 * retaliation. The reported member's id stays: moderators act on members, and
 * the members directory already shows them the same ids.
 */
export function projectVerseReportForQueue(row, viewerUserId = null) {
  if (!row || typeof row !== "object") return null;
  const reporterType = String(row.reporter_type || "user").toLowerCase();
  const reporterId = row.reporter_user_id == null ? null : Number(row.reporter_user_id);
  const viewer = viewerUserId == null ? null : Number(viewerUserId);
  return {
    id: row.id,
    verse_id: row.verse_id,
    target_type: row.target_type,
    channel_id: row.channel_id ?? null,
    room_id: row.room_id ?? null,
    message_id: row.message_id ?? null,
    reported_user_id: row.reported_user_id ?? null,
    reason: row.reason ?? null,
    details: row.details ?? null,
    status: row.status,
    severity: row.severity ?? null,
    created_at: row.created_at ?? null,
    updated_at: row.updated_at ?? null,
    resolved_at: row.resolved_at ?? null,
    resolved_by: row.resolved_by ?? null,
    resolution_note: row.resolution_note ?? null,
    // Always an attribution, never a blank: a member (identity withheld, except
    // to the member who filed it) or the attached service that filed it.
    reporter: reporterType === "user"
      ? { kind: "member", isYou: viewer != null && reporterId === viewer }
      : { kind: "service", service: row.reporter_ref ? String(row.reporter_ref).slice(0, 160) : null, isYou: false },
    ...(row.resource_snapshot ? { resource_snapshot: row.resource_snapshot } : {}),
    // VERSE-B6S2 (S20, LG-C-mod-02, CP-04): what the report is about, in words
    // an operator can act on. Null when it couldn't be read; never the
    // reporter.
    target_summary: row.target_summary ?? null,
  };
}

const EXCERPT_LIMIT = 140;
const excerptOf = (text) => {
  const value = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!value) return null;
  return value.length > EXCERPT_LIMIT ? `${value.slice(0, EXCERPT_LIMIT - 1)}…` : value;
};
const personaName = (row) => {
  const pd = row?.profiledata && typeof row.profiledata === "object" ? row.profiledata : {};
  const name = pd.displayName || pd.display_name || pd.username || null;
  return name ? String(name).slice(0, 80) : null;
};

/**
 * VERSE-B6S2: a safe summary of each report's target, for the owner's and the
 * moderators' queue (the only readers of this projection).
 *   member  → the person's persona IN THIS VERSE (never their Main identity)
 *   message → an excerpt (≤ 140 characters), its author's persona and channel;
 *             a message still held for media review, or gone, has no excerpt
 *   post    → the work's title (Reader or Showcase), else an excerpt
 *   resource→ the title recorded when it was reported
 *   channel → its name; verse → the Verse's name
 * Every read is batched per type and best-effort: a failed read leaves that
 * summary null, never the queue unreadable.
 */
async function hydrateReportTargets(rows, { db, verseId }) {
  const list = Array.isArray(rows) ? rows : [];
  if (list.length === 0) return list;
  const vid = Number(verseId);
  const byType = (type) => list.filter((row) => String(row?.target_type || "").toLowerCase() === type);
  const ids = (values) => [...new Set(values.filter((v) => v != null && String(v).trim() !== "").map(String))];
  const safeRead = async (label, run) => {
    try { return await run(); } catch (err) { logger.warn({ err, verseId: vid, label }, "report target summary read failed"); return null; }
  };

  const messageIds = ids(byType("message").map((row) => row.message_id));
  const postIds = ids(byType("post").map((row) => row.message_id)).filter((id) => /^\d+$/.test(id));
  const messages = messageIds.length ? await safeRead("messages", async () => {
    const { data, error } = await db.from("verse_chat_messages")
      .select("id, channel_id, sender_subaccount_id, content, content_enc, visible_at")
      .in("id", messageIds);
    if (error) throw error;
    return new Map((data || []).map((m) => {
      const opened = openMessageRow({ table: "verse_chat_messages", row: m });
      return [String(m.id), opened];
    }));
  }) : new Map();

  const channelIds = ids([
    ...list.map((row) => row.channel_id),
    ...[...(messages?.values() || [])].map((m) => m.channel_id),
  ]);
  const channels = channelIds.length ? await safeRead("channels", async () => {
    const { data, error } = await db.from("verse_chat_channels").select("id, verse_id, name, slug").in("id", channelIds);
    if (error) throw error;
    return new Map((data || []).filter((c) => Number(c.verse_id) === vid).map((c) => [String(c.id), c.name || c.slug || null]));
  }) : new Map();

  const memberUserIds = ids(byType("user").map((row) => row.reported_user_id));
  const senderSubIds = ids([...(messages?.values() || [])].map((m) => m.sender_subaccount_id));
  const personas = (memberUserIds.length || senderSubIds.length) ? await safeRead("personas", async () => {
    const out = { byUser: new Map(), bySub: new Map() };
    if (memberUserIds.length) {
      const { data, error } = await db.from("verse_sub_accounts").select("id, user_id, verse_id, profiledata").eq("verse_id", vid).in("user_id", memberUserIds);
      if (error) throw error;
      for (const row of data || []) out.byUser.set(String(row.user_id), { subaccountId: Number(row.id), displayName: personaName(row) });
    }
    if (senderSubIds.length) {
      const { data, error } = await db.from("verse_sub_accounts").select("id, user_id, verse_id, profiledata").in("id", senderSubIds);
      if (error) throw error;
      for (const row of data || []) if (Number(row.verse_id) === vid) out.bySub.set(String(row.id), personaName(row));
    }
    return out;
  }) : { byUser: new Map(), bySub: new Map() };

  const posts = postIds.length ? await safeRead("posts", async () => {
    const { data, error } = await db.from("rora_posts").select("id, verse_id, text_content, metadata").in("id", postIds);
    if (error) throw error;
    return new Map((data || []).filter((p) => Number(p.verse_id) === vid).map((p) => {
      const meta = p.metadata && typeof p.metadata === "object" ? p.metadata : {};
      const title = meta.reader?.title || meta.showcase?.title || null;
      return [String(p.id), { title: title ? String(title).slice(0, 120) : null, excerpt: title ? null : excerptOf(p.text_content) }];
    }));
  }) : new Map();

  const verseName = byType("verse").length ? await safeRead("verse", async () => {
    const { data, error } = await db.from("verses").select("verse_id, name").eq("verse_id", vid).maybeSingle();
    if (error) throw error;
    return data?.name || null;
  }) : null;

  const channelName = (id) => (id != null && channels ? channels.get(String(id)) ?? null : null);
  return list.map((row) => {
    const type = String(row?.target_type || "").toLowerCase();
    let summary = null;
    if (type === "user") {
      if (personas) {
        const persona = personas.byUser.get(String(row.reported_user_id)) || null;
        summary = { kind: "member", displayName: persona?.displayName ?? null, subaccountId: persona?.subaccountId ?? null };
      }
    } else if (type === "message") {
      if (messages) {
        const m = messages.get(String(row.message_id)) || null;
        const visible = m && ("visible_at" in m ? m.visible_at != null : true);
        summary = m
          ? { kind: "message", excerpt: visible ? excerptOf(m.content) : null, held: !visible,
            author: personas?.bySub.get(String(m.sender_subaccount_id)) ?? null, channel: channelName(m.channel_id ?? row.channel_id) }
          : { kind: "message", excerpt: null, held: false, gone: true, author: null, channel: channelName(row.channel_id) };
      }
    } else if (type === "post") {
      if (posts) {
        const p = posts.get(String(row.message_id)) || null;
        summary = p ? { kind: "post", title: p.title, excerpt: p.excerpt } : { kind: "post", title: null, excerpt: null, gone: true };
      }
    } else if (type === "resource") {
      const snap = row.resource_snapshot && typeof row.resource_snapshot === "object" ? row.resource_snapshot : null;
      summary = { kind: "resource", title: snap?.title ? String(snap.title).slice(0, 200) : null };
    } else if (type === "channel") {
      summary = { kind: "channel", name: channelName(row.channel_id) };
    } else if (type === "verse") {
      summary = { kind: "verse", name: verseName };
    } else if (type) {
      summary = { kind: type };
    }
    return summary ? { ...row, target_summary: summary } : row;
  });
}

// Resource reports carry the snapshot recorded when they were filed.
async function hydrateResourceSnapshots(rows, { db, verseId }) {
  const resourceReportIds = (Array.isArray(rows) ? rows : [])
    .filter((row) => String(row?.target_type || "").toLowerCase() === "resource")
    .map((row) => Number(row.id))
    .filter((id) => Number.isFinite(id));
  if (resourceReportIds.length === 0) return rows;
  try {
    const { data, error } = await db
      .from("verse_moderation_actions")
      .select("id, report_id, metadata")
      .in("report_id", resourceReportIds)
      .eq("action", "created")
      .order("id", { ascending: true });
    if (error) {
      if (isMissingTable(error)) return rows;
      logger.warn({ err: error, verseId }, "resource report snapshot hydration failed");
      return rows;
    }
    const byReport = new Map();
    for (const action of Array.isArray(data) ? data : []) {
      const reportId = Number(action?.report_id);
      const snapshot = action?.metadata?.resource_snapshot;
      if (!Number.isFinite(reportId) || !snapshot || typeof snapshot !== "object") continue;
      if (!byReport.has(reportId)) byReport.set(reportId, snapshot);
    }
    if (byReport.size === 0) return rows;
    return rows.map((row) => {
      const snapshot = byReport.get(Number(row.id));
      return snapshot ? { ...row, resource_snapshot: snapshot } : row;
    });
  } catch (err) {
    logger.warn({ err, verseId }, "resource report snapshot hydration threw");
    return rows;
  }
}

export async function listReports({
  verseId,
  status = null,
  targetType = null,
  channelId = null,
  limit = 50,
  beforeId = null,
  db = supabase,
}) {
  if (!verseId) return { available: true, reports: [], nextCursor: null };
  const cap = clampNumber(limit, 100) || 50;
  try {
    let q = db
      .from("verse_moderation_reports")
      .select("*")
      .eq("verse_id", Number(verseId))
      .order("id", { ascending: false })
      .limit(cap);
    if (status) q = q.eq("status", String(status));
    if (targetType) q = q.eq("target_type", String(targetType));
    if (channelId) q = q.eq("channel_id", Number(channelId));
    if (beforeId) q = q.lt("id", Number(beforeId));
    const { data, error } = await q;
    if (error) {
      if (isMissingTable(error)) return { available: false, reports: [], nextCursor: null };
      logger.error({ err: error, verseId }, "listReports failed");
      return { available: true, reports: [], nextCursor: null, error: "read_failed" };
    }
    const rows = Array.isArray(data) ? data : [];
    const nextCursor = rows.length === cap ? rows[rows.length - 1]?.id || null : null;
    return {
      available: true,
      reports: await hydrateReportTargets(await hydrateResourceSnapshots(rows, { db, verseId }), { db, verseId }),
      nextCursor,
    };
  } catch (err) {
    logger.error({ err, verseId }, "listReports threw");
    return { available: true, reports: [], nextCursor: null, error: "read_failed" };
  }
}

/**
 * One report of this Verse, by id (VERSE-B6 D-RECOVERY-01). A client that sent
 * a decision and lost the answer reads the report's CURRENT state here instead
 * of searching pages of the queue. Answers `{ available, report }`: `report` is
 * null when no report with that id belongs to this Verse; a failed read is
 * `{ error: "read_failed" }`, never an absent report.
 */
export async function getReport({ verseId, reportId, db = supabase }) {
  try {
    const { data, error } = await db
      .from("verse_moderation_reports")
      .select("*")
      .eq("verse_id", Number(verseId))
      .eq("id", Number(reportId))
      .maybeSingle();
    if (error) {
      if (isMissingTable(error)) return { available: false, report: null };
      logger.error({ err: error, verseId, reportId }, "getReport failed");
      return { available: true, report: null, error: "read_failed" };
    }
    if (!data) return { available: true, report: null };
    const [hydrated] = await hydrateReportTargets(await hydrateResourceSnapshots([data], { db, verseId }), { db, verseId });
    return { available: true, report: hydrated };
  } catch (err) {
    logger.error({ err, verseId, reportId }, "getReport threw");
    return { available: true, report: null, error: "read_failed" };
  }
}

const FINAL_REPORT_STATUSES = new Set(["resolved", "dismissed"]);
const ALLOWED_TRANSITIONS = {
  open:       new Set(["reviewing", "resolved", "dismissed", "escalated"]),
  reviewing:  new Set(["resolved", "dismissed", "escalated"]),
  escalated:  new Set(["resolved", "dismissed"]), // owner-only enforced at route
  resolved:   new Set([]),
  dismissed:  new Set([]),
};

export async function patchReport({
  verseId,
  reportId,
  actorUserId,
  isOwner,
  body,
  db = supabase,
  auditRecorder = recordVerseAuditEvent,
  // R4 — injectable so the contract test can stub the resource state change.
  moderateResourceTarget = moderateResourceTargetDefault,
}) {
  if (!verseId || !reportId || !actorUserId) {
    return { ok: false, code: 400, error: "missing verseId/reportId/actorUserId" };
  }
  const { data: existing, error: fetchErr } = await db
    .from("verse_moderation_reports")
    .select("*")
    .eq("id", Number(reportId))
    .maybeSingle();
  if (fetchErr) {
    if (isMissingTable(fetchErr)) {
      return { ok: false, code: 503, error: "moderation backend not available", available: false };
    }
    logger.error({ err: fetchErr, verseId, reportId }, "patchReport fetch failed");
    return { ok: false, code: 500, error: "lookup failed" };
  }
  if (!existing) return { ok: false, code: 404, error: "report not found" };
  if (Number(existing.verse_id) !== Number(verseId)) {
    return { ok: false, code: 403, error: "report not in this verse" };
  }

  const nextStatus = body?.status ? String(body.status).toLowerCase() : null;
  const note = clean(body?.resolution_note, 2000);
  // R4 — optional target state change applied alongside the report transition.
  // Honored only for resource targets; ignored (and reported) for others.
  const rawResolutionAction = body?.resolution_action ? String(body.resolution_action).toLowerCase() : null;
  const isResourceTarget = String(existing.target_type || "").toLowerCase() === "resource";
  const resolutionAction = rawResolutionAction && isResourceTarget ? rawResolutionAction : null;

  // R4 — apply remove/restore to the reported resource. Fail-soft: the report
  // transition is the primary action, so a resource state-change failure is
  // logged and surfaced in the result but never fails the patch. The resource
  // id rides in `existing.message_id` (the object-id carrier used at create).
  async function applyResourceResolution() {
    if (!resolutionAction) return null;
    const moderationStatus = resolutionAction === "remove_target" ? "removed" : "clean";
    const resourceId = existing.message_id != null ? String(existing.message_id) : null;
    if (!resourceId) {
      logger.warn({ verseId, reportId }, "resource resolution requested but report has no resource id");
      return { ok: false, requested: resolutionAction, error: "missing_resource_id" };
    }
    try {
      const result = await moderateResourceTarget(
        { verseId: Number(verseId), resourceId, moderationStatus, actor: { userId: Number(actorUserId) }, reason: existing.reason || null, reportId: Number(reportId) },
        db,
      );
      if (!result?.ok) {
        logger.warn({ verseId, reportId, resourceId, result }, "resource resolution state change failed (non-fatal)");
      }
      // H13 — the caller has to be able to tell WHICH half failed, so the
      // requested action and the target ride along with the outcome. Fail-soft
      // is still the right transaction policy here (the report transition is
      // primary and durable), but fail-soft has to mean "reported", not "lost".
      return { ok: result?.ok === true, requested: resolutionAction, resourceId, ...(result || {}) };
    } catch (err) {
      logger.error({ err, verseId, reportId, resourceId }, "resource resolution threw (non-fatal)");
      return { ok: false, requested: resolutionAction, resourceId, error: "resource_moderation_threw" };
    }
  }

  if (nextStatus && nextStatus !== existing.status) {
    const allowed = ALLOWED_TRANSITIONS[existing.status] || new Set();
    if (!allowed.has(nextStatus)) {
      return { ok: false, code: 409, error: `Cannot transition ${existing.status} → ${nextStatus}` };
    }
    if (existing.status === "escalated" && !isOwner) {
      return { ok: false, code: 403, error: "Only owner can resolve an escalated report" };
    }
  }

  // VERSE-B6S2 (R1; iMac SR-EE2-02): a decision the report already holds is a
  // replay only when it IS this decision: the same status, the same note when
  // one is sent, and the same person who committed it. Another person's
  // committed decision is a conflict (REVISION_CONFLICT, nothing written),
  // never a silent success. A target action on a decided report is sent on its
  // own ({resolution_action}, no status).
  const committedDecider = async (report) => {
    if (FINAL_REPORT_STATUSES.has(report.status)) return report.resolved_by == null ? null : Number(report.resolved_by);
    const { data: last } = await db
      .from("verse_moderation_actions")
      .select("actor_user_id, to_status")
      .eq("report_id", Number(reportId))
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle();
    return last && last.to_status === report.status && last.actor_user_id != null ? Number(last.actor_user_id) : null;
  };
  const isThisDecision = async (report) => {
    if (!nextStatus || report.status !== nextStatus) return false;
    if (note != null && note !== report.resolution_note) return false;
    return (await committedDecider(report)) === Number(actorUserId);
  };
  const decidedElsewhere = (report) => ({
    ok: false, code: 409, conflictCode: "REVISION_CONFLICT", reason: "decided_elsewhere",
    error: "This report was decided by someone else. Reload it to see the decision.",
    report, available: true,
  });
  // The target half of a replay is its own outcome: `resourceModeration`
  // says whether it changed, was already so, or failed (iMac SR-EE2-04).
  const replay = async (report) => {
    const resourceModeration = resolutionAction ? await applyResourceResolution() : null;
    return { ok: true, report, resourceModeration, available: true, replayed: true };
  };

  const transition = Boolean(nextStatus && nextStatus !== existing.status);
  const updates = {};
  if (transition) {
    updates.status = nextStatus;
    if (FINAL_REPORT_STATUSES.has(nextStatus)) {
      updates.resolved_at = new Date().toISOString();
      updates.resolved_by = Number(actorUserId);
    }
  }
  if (note != null && note !== existing.resolution_note) updates.resolution_note = note;

  if (Object.keys(updates).length === 0) {
    if (nextStatus) {
      if (await isThisDecision(existing)) return replay(existing);
      return decidedElsewhere(existing);
    }
    // No status: a target action on its own (e.g. restore the resource of a
    // decided report). The report is untouched.
    if (resolutionAction) {
      const resourceModeration = await applyResourceResolution();
      return { ok: true, report: existing, resourceModeration, available: true };
    }
    return { ok: true, report: existing, available: true, replayed: note != null };
  }

  // Record action + audit. Action type mirrors the requested transition.
  let actionType = "note_added";
  if (transition) {
    if (nextStatus === "resolved") actionType = "resolved";
    else if (nextStatus === "dismissed") actionType = "dismissed";
    else if (nextStatus === "escalated") actionType = "escalated";
    else actionType = "status_changed";
  }

  // Compare-and-set on the status this decision was made against, and the
  // history row, in one transaction (migration #4): a decision committed
  // meanwhile makes it match no row, so it can't overwrite the winner's fields
  // or history; a failed history write leaves the report untouched.
  const { data: decided, error: decideErr } = await db.rpc(REPORT_DECISION_RPC, {
    p_report_id: Number(reportId),
    p_verse_id: Number(verseId),
    p_expected_status: existing.status,
    p_updates: updates,
    p_action: withActorIdentity({
      actor_user_id: Number(actorUserId),
      action: actionType,
      from_status: existing.status,
      to_status: nextStatus || existing.status,
      note,
      metadata: resolutionAction ? { resolution_action: resolutionAction } : {},
    }),
  });
  if (decideErr) {
    if (isMissingDecisionFunction(decideErr) || isMissingTable(decideErr)) {
      // Until migration #4 is applied, decisions are refused (nothing written).
      // The typed code (SR-S214-01) makes it `unavailable` ("Not saved") under
      // C6-S2-RS; a 503 without one would read as `uncertain`.
      logger.error({ err: decideErr, verseId, reportId }, "patchReport decision function unavailable");
      return { ok: false, code: 503, error: "moderation backend not available", available: false, errorCode: "MODERATION_DECISION_UNAVAILABLE" };
    }
    logger.error({ err: decideErr, reportId }, "patchReport decision failed");
    return { ok: false, code: 500, error: "failed to update report" };
  }
  const updated = decided?.outcome === "committed" ? decided.report || null : null;
  if (!updated) {
    const { data: current, error: rereadErr } = await db
      .from("verse_moderation_reports")
      .select("*")
      .eq("id", Number(reportId))
      .maybeSingle();
    if (rereadErr || !current) {
      logger.error({ err: rereadErr, reportId }, "patchReport conflict re-read failed");
      return { ok: false, code: 500, error: "lookup failed" };
    }
    if (await isThisDecision(current)) return replay(current);
    return decidedElsewhere(current);
  }

  // R4 — apply the resource state change after the report transition is durable.
  const resourceModeration = await applyResourceResolution();

  await recordModerationAudit({
    auditRecorder,
    verseId,
    actorUserId,
    reportId,
    action: actionType,
    fromStatus: existing.status,
    toStatus: nextStatus || existing.status,
    targetType: existing.target_type || null,
    reason: existing.reason || null,
    severity: existing.severity || null,
    actionId: decided.actionId || null,
  });

  return { ok: true, report: updated, resourceModeration, available: true };
}

// ─── Moderation summary (used by recipeState badge) ─────────────────

export async function getModerationSummary({ verseId, db = supabase }) {
  if (!verseId) return { available: true, open_reports: 0, reviewing_reports: 0, escalated_reports: 0 };
  try {
    const { data, error } = await db
      .from("verse_moderation_reports")
      .select("status")
      .eq("verse_id", Number(verseId))
      .in("status", ["open", "reviewing", "escalated"]);
    if (error) {
      if (isMissingTable(error)) {
        return { available: false, open_reports: 0, reviewing_reports: 0, escalated_reports: 0 };
      }
      logger.warn({ err: error, verseId }, "getModerationSummary failed");
      return { available: true, open_reports: 0, reviewing_reports: 0, escalated_reports: 0 };
    }
    const counts = { open_reports: 0, reviewing_reports: 0, escalated_reports: 0 };
    for (const row of data || []) {
      if (row.status === "open") counts.open_reports += 1;
      if (row.status === "reviewing") counts.reviewing_reports += 1;
      if (row.status === "escalated") counts.escalated_reports += 1;
    }
    return { available: true, ...counts };
  } catch (err) {
    logger.warn({ err, verseId }, "getModerationSummary threw");
    return { available: true, open_reports: 0, reviewing_reports: 0, escalated_reports: 0 };
  }
}
