/**
 * MAIN-B5 §6 (C5-6.3): what a moderator needs beside a report row.
 *
 * Reason counts for grouping, and for each report the coordinates it is about:
 * the post (or the comment and its post), the Verse that post belongs to, the
 * post's author and the reporter. Identifiers and names only — never post text,
 * captions or media. The queue item screen shows content behind its own
 * child-safety and media guards; this list must not become a second way round
 * them.
 */

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { ALL_REASON_CODES, CHILD_SAFETY_RESTRICTED_CODES, SUBJECT_TYPES } from "../shared/contracts.js";
import { readReportCallContexts } from "./reportCallContext.js";

/** MAIN-B5 C5-6.7: the role that may reveal CSAM media (the portal's highest). */
export const CHILD_SAFETY_REVEAL_TIER = "root";
const OPEN_CASE_EXCLUDED_STATES = new Set(["resolved", "closed_no_escalation"]);

/**
 * MAIN-B5 C5-6.7 (owner option A): what a CSAM report row carries beside its
 * context. It is pinned and flagged, its media is blurred by default and only
 * `CHILD_SAFETY_REVEAL_TIER` may reveal it, and it shows its child-safety case
 * (state, NCMEC reference and date) and preservation (until when, how many
 * objects). Never content. A failed lookup leaves `case`/`preservation` null.
 */
export async function describeChildSafetyReports(reports, { db = supabase } = {}) {
  const list = Array.isArray(reports) ? reports : [];
  if (!list.length) return list;
  const base = { pinned: true, mediaBlurred: true, revealTier: CHILD_SAFETY_REVEAL_TIER, case: null, preservation: null };
  let cases = [];
  let preservation = [];
  try {
    const subjectIds = [...new Set(list.map((report) => String(report.subject_id)))];
    cases = await rows(db.from("child_safety_cases")
      .select("case_reference, subject_type, subject_id, state, external_report_status, external_report_reference, external_reported_at, opened_at")
      .in("subject_id", subjectIds));
    const references = cases.map((row) => row.case_reference);
    if (references.length) {
      const { data, error } = await db.rpc("child_safety_preservation_status_v1", { p_cases: references });
      if (error) logger.warn({ err: error, context: "reportContext.childSafety" }, "Child-safety preservation status unavailable");
      else preservation = data || [];
    }
  } catch (error) {
    logger.warn({ err: error, context: "reportContext.childSafety" }, "Child-safety case lookup unavailable");
  }
  return list.map((report) => {
    const matching = cases.filter((row) => row.subject_type === report.subject_type && String(row.subject_id) === String(report.subject_id));
    const current = matching.find((row) => !OPEN_CASE_EXCLUDED_STATES.has(String(row.state))) || matching[0] || null;
    const preserved = current ? preservation.find((row) => row.case_reference === current.case_reference) || null : null;
    return {
      ...report,
      childSafety: {
        ...base,
        case: current ? {
          caseReference: current.case_reference, state: current.state, openedAt: current.opened_at || null,
          externalReportStatus: current.external_report_status,
          externalReportReference: current.external_report_reference || null,
          externalReportedAt: current.external_reported_at || null,
        } : null,
        preservation: preserved ? { preserveUntil: preserved.preserve_until, mediaCount: preserved.media_count } : null,
      },
    };
  });
}

export const childSafetyReasonCodes = () => [...CHILD_SAFETY_RESTRICTED_CODES];

const positiveId = (value) => (/^[1-9]\d{0,18}$/.test(String(value ?? "")) ? String(value) : null);
const numericVerseId = (value) => {
  const id = Number(value);
  return /^\d+$/.test(String(value ?? "")) && Number.isSafeInteger(id) && id > 0 && id <= 2147483647 ? id : null;
};

async function rows(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

/**
 * Open-set report counts per reason, under the same status/subject filters the
 * list applies. One head count per reportable code; the set is small and fixed.
 * A count that could not be read is `null`, never 0.
 */
export async function countReportsByReason({ status = null, subjectType = null } = {}, { db = supabase } = {}) {
  const counts = await Promise.all(ALL_REASON_CODES.map(async (reasonCode) => {
    let query = db.from("content_reports").select("*", { count: "exact", head: true }).eq("reason_code", reasonCode);
    if (status) query = query.eq("status", status);
    if (subjectType) query = query.eq("subject_type", subjectType);
    const { count, error } = await query;
    if (error) {
      logger.warn({ err: error, reasonCode, context: "reportContext.countReportsByReason" }, "Report reason count unavailable");
      return { reasonCode, count: null };
    }
    return { reasonCode, count: typeof count === "number" ? count : null };
  }));
  return counts;
}

function verseName(row) {
  const compiled = row?.compiled_payload && typeof row.compiled_payload === "object" ? row.compiled_payload : {};
  const builder = row?.builder_config && typeof row.builder_config === "object" ? row.builder_config : {};
  return String(compiled.name || builder.name || row?.slug || row?.template_key || "").trim() || null;
}

/**
 * Attach `context` to each report: { post, comment, verse, author, reporter }.
 * Any part that cannot be resolved is null. A failed lookup degrades the
 * context, never the list: the reports themselves are the durable truth.
 */
export async function describeReportContexts(reports, { db = supabase } = {}) {
  const list = Array.isArray(reports) ? reports : [];
  if (!list.length) return list;
  try {
    const postIds = new Set();
    const commentIds = new Set();
    for (const report of list) {
      const id = positiveId(report.subject_id);
      if (!id) continue;
      if (report.subject_type === SUBJECT_TYPES.POST) postIds.add(id);
      if (report.subject_type === SUBJECT_TYPES.COMMENT) commentIds.add(id);
    }
    const comments = commentIds.size
      ? await rows(db.from("rora_comments").select("id, post_id, user_id").in("id", [...commentIds]))
      : [];
    for (const comment of comments) if (positiveId(comment.post_id)) postIds.add(String(comment.post_id));
    const posts = postIds.size
      ? await rows(db.from("rora_posts").select("id, user_id, verse_id, verse_type, post_type, created_at").in("id", [...postIds]))
      : [];

    const numericIds = [...new Set(posts.map((post) => numericVerseId(post.verse_id)).filter(Boolean))];
    const needsPredefined = posts.some((post) => post.verse_type && !numericVerseId(post.verse_id));
    const verseColumns = "verse_id, slug, template_key, is_predefined, compiled_payload, builder_config";
    const [numericVerses, predefinedVerses] = await Promise.all([
      numericIds.length ? rows(db.from("verses").select(verseColumns).in("verse_id", numericIds)) : [],
      needsPredefined ? rows(db.from("verses").select(verseColumns).eq("is_predefined", true)) : [],
    ]);
    const verseById = new Map(numericVerses.map((verse) => [Number(verse.verse_id), verse]));
    const predefinedByKey = new Map();
    for (const verse of predefinedVerses) {
      for (const key of [verse.template_key, verse.slug]) if (key) predefinedByKey.set(String(key).toLowerCase(), verse);
    }

    const userIds = new Set();
    for (const report of list) if (positiveId(report.reporter_user_id)) userIds.add(String(report.reporter_user_id));
    for (const post of posts) if (positiveId(post.user_id)) userIds.add(String(post.user_id));
    for (const comment of comments) if (positiveId(comment.user_id)) userIds.add(String(comment.user_id));
    const users = userIds.size ? await rows(db.from("rora").select("id, username").in("id", [...userIds])) : [];
    const usernameById = new Map(users.map((user) => [String(user.id), user.username || null]));
    const person = (userId) => (positiveId(userId) ? { userId: Number(userId), username: usernameById.get(String(userId)) || null } : null);

    const postById = new Map(posts.map((post) => [String(post.id), post]));
    const commentById = new Map(comments.map((comment) => [String(comment.id), comment]));
    const verseFor = (post) => {
      if (!post?.verse_type && post?.verse_id == null) return null;
      const verse = verseById.get(numericVerseId(post.verse_id))
        || predefinedByKey.get(String(post.verse_id || post.verse_type || "").toLowerCase())
        || null;
      return verse ? { verseId: Number(verse.verse_id), name: verseName(verse), slug: verse.slug || null, isPredefined: verse.is_predefined === true } : null;
    };

    // CS-2 / 16-6b: the call a profile report was filed from (migration PLATFORM_SWEEP 17). Its own failure only
    // leaves `call` null; the rest of the context stands.
    let callByReport = new Map();
    const callReports = list.filter((report) => ["user_profile", "verse_profile"].includes(report.subject_type)).map((report) => report.id);
    if (callReports.length) {
      try { callByReport = await readReportCallContexts(callReports, { db }); } catch (err) {
        logger.warn({ code: err?.code, context: "reportContext.call" }, "Report call details unavailable");
      }
    }

    return list.map((report) => {
      const comment = report.subject_type === SUBJECT_TYPES.COMMENT ? commentById.get(String(report.subject_id)) || null : null;
      const post = report.subject_type === SUBJECT_TYPES.POST
        ? postById.get(String(report.subject_id)) || null
        : comment ? postById.get(String(comment.post_id)) || null : null;
      return {
        ...report,
        context: {
          post: post ? { id: String(post.id), postType: post.post_type || null, createdAt: post.created_at || null } : null,
          comment: comment ? { id: String(comment.id), postId: String(comment.post_id) } : null,
          verse: verseFor(post),
          author: person(comment ? comment.user_id : post?.user_id),
          reporter: person(report.reporter_user_id),
          // Profile reports only (the subjects a call report can name); every other shape is unchanged.
          ...(["user_profile", "verse_profile"].includes(report.subject_type) ? { call: callByReport.get(String(report.id)) || null } : {}),
        },
      };
    });
  } catch (err) {
    logger.warn({ err, context: "reportContext.describeReportContexts" }, "Report context unavailable; listing reports without it");
    return list.map((report) => ({ ...report, context: null }));
  }
}

/**
 * The owner of a post or comment, for creating the moderation state a removal
 * acts on when none exists yet. Null when the subject is gone.
 */
export async function resolveReportSubjectOwner(subjectType, subjectId, { db = supabase } = {}) {
  const id = positiveId(subjectId);
  if (!id) return null;
  if (subjectType === SUBJECT_TYPES.POST) {
    const { data, error } = await db.from("rora_posts").select("id, user_id, verse_type, verse_subaccount_id").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? { ownerUserId: data.user_id ?? null, ownerSubaccountId: data.verse_subaccount_id ?? null,
      originArchitecture: data.verse_type || data.verse_subaccount_id ? "verse" : "main", verseType: data.verse_type || null } : null;
  }
  if (subjectType === SUBJECT_TYPES.COMMENT) {
    const { data, error } = await db.from("rora_comments").select("id, user_id, post_id, verse_subaccount_id").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? { ownerUserId: data.user_id ?? null, ownerSubaccountId: data.verse_subaccount_id ?? null,
      originArchitecture: data.verse_subaccount_id ? "verse" : null, verseType: null } : null;
  }
  return null;
}
