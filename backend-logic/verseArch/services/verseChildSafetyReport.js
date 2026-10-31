// CS-3 follow-up (android #1502 CS-GROOMING-VERSE-LOCAL, PS-SAFE-API-908; contract report-reasons-2026-10-31.2):
// a child-safety reason (csam, child_grooming) chosen on the Verse-local report sheet (POST /verses/:id/moderation/reports)
// NEVER becomes a Verse moderation report: no verse_moderation_reports row, so no Verse moderator or ordinary queue
// ever sees it. The server resolves the target to its canonical GLOBAL subject and files it through the restricted
// global flow (moderationArch reportingService.submitReport -> content_reports): the portal's pinned child-safety
// section, the restricted code set (the reported member is never told the reason), and, for a persona, the
// conversation preservation of migration 18.
//
//   message -> verse_chat_message (the chat message id; it must belong to this Verse)
//   post    -> post (the post id; it must belong to this Verse)
//   user    -> verse_profile (the reported member's persona in this Verse)
//   any other target (channel, verse, resource, prompt, ...) -> refused (422 child_safety_target_unsupported):
//     those objects have no global child-safety subject; the sheet offers the reasons only on the three above.
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { ensureTargetBelongsToVerse } from "./verseModerationService.js";

export const CHILD_SAFETY_VERSE_REASONS = Object.freeze(["csam", "child_grooming"]);
export const CHILD_SAFETY_VERSE_TARGETS = Object.freeze(["message", "post", "user"]);

export const isChildSafetyVerseReason = (reason) => CHILD_SAFETY_VERSE_REASONS.includes(String(reason || ""));

const fail = (code, error, status) => ({ ok: false, code, error, status });

async function personaInVerse(db, verseId, userId) {
  const { data, error } = await db.from("verse_memberships").select("subaccount_id")
    .eq("verse_id", Number(verseId)).eq("user_id", Number(userId)).eq("status", "active").maybeSingle();
  if (error) throw Object.assign(new Error("persona lookup failed"), { status: 503 });
  return data?.subaccount_id != null ? Number(data.subaccount_id) : null;
}

async function verseTypeOf(db, verseId) {
  const { data, error } = await db.from("verses").select("template_key").eq("verse_id", Number(verseId)).maybeSingle();
  if (error) throw Object.assign(new Error("verse lookup failed"), { status: 503 });
  return data?.template_key ? String(data.template_key) : null;
}

/**
 * File a Verse-local child-safety report through the global restricted flow. Returns
 * { ok: true, reportId, status } or { ok: false, code (http), error, status: 'child_safety_*' }.
 */
export async function fileVerseChildSafetyReport({ verseId, reporterUserId, body, db = supabase, submitReport = null, resolveTarget = ensureTargetBelongsToVerse }) {
  const targetType = String(body?.target_type || "");
  if (!CHILD_SAFETY_VERSE_TARGETS.includes(targetType)) {
    return fail(422, "Report the message, post or person for a child-safety concern", "child_safety_target_unsupported");
  }
  if (targetType === "user" && Number(body.reported_user_id) === Number(reporterUserId)) {
    return fail(400, "You cannot report yourself", "report_own_content");
  }
  const target = await resolveTarget({
    verseId, targetType, channelId: body.channel_id ?? null, roomId: body.room_id ?? null, messageId: body.message_id ?? null,
    reportedUserId: body.reported_user_id ?? null, postId: body.post_id ?? null, reporterUserId, db,
  });
  if (!target?.ok) return fail(target?.code || 404, target?.error || "target not found", "child_safety_target_not_found");

  let subjectType, subjectId;
  try {
    if (targetType === "message") { subjectType = "verse_chat_message"; subjectId = String(body.message_id); }
    else if (targetType === "post") { subjectType = "post"; subjectId = String(body.post_id); }
    else {
      const persona = await personaInVerse(db, verseId, body.reported_user_id);
      if (persona == null) return fail(404, "That member has no profile in this Verse", "child_safety_target_not_found");
      subjectType = "verse_profile"; subjectId = String(persona);
    }
    const [verseType, reporterPersona] = await Promise.all([verseTypeOf(db, verseId), personaInVerse(db, verseId, reporterUserId)]);
    const submit = submitReport || (await import("../../moderationArch/moderation/reportingService.js")).submitReport;
    const { report } = await submit({
      reporterUserId, reporterSubaccountId: reporterPersona, subjectType, subjectId,
      originArchitecture: "verse", verseType, reasonCode: String(body.reason), details: body.details ?? null,
    });
    return { ok: true, reportId: report?.id ?? null, reportStatus: report?.status ?? "open" };
  } catch (error) {
    if ([400, 404, 409, 503].includes(Number(error?.status))) {
      return fail(Number(error.status), error.message, error.code || "child_safety_report_refused");
    }
    logger.error({ err: error, context: "verseChildSafetyReport" }, "Verse child-safety report could not be filed");
    return fail(500, "Failed to submit report", "child_safety_report_failed");
  }
}
