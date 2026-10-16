// Bounded reply reads shared by Reader and Showcase. Callers must first resolve
// their native authority and authorized Work; a cursor is never an access grant.
import { supabase } from "../../shared/db.js";

const COMMENT_COLUMNS = "id, post_id, parent_comment_id, user_id, text, created_at, edited_at, verse_subaccount_id";
const CURSOR_KIND = "native_discussion_replies";
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;

function bindingFor({ recipe, verseId, workId }, parentId) {
  return { version: 1, kind: CURSOR_KIND, recipe, verseId: String(verseId), workId: String(workId), parentId: String(parentId) };
}

function continuation(binding, last, complete) {
  return {
    repliesComplete: complete,
    repliesNextCursor: complete ? null : Buffer.from(JSON.stringify({ ...binding,
      after: last ? { createdAt: last.created_at, id: Number(last.id) } : null,
    }), "utf8").toString("base64url"),
  };
}

function decodeCursor(raw, binding, fail) {
  if (raw == null || raw === "") return null;
  try {
    if (typeof raw !== "string" || raw.length > 1024 || !/^[A-Za-z0-9_-]+$/.test(raw)) throw new Error("encoding");
    const bytes = Buffer.from(raw, "base64url");
    if (bytes.toString("base64url") !== raw) throw new Error("encoding");
    const parsed = JSON.parse(bytes.toString("utf8"));
    if (!parsed || Object.entries(binding).some(([key, value]) => parsed[key] !== value)) throw new Error("binding");
    if (parsed.after === null) return null;
    const after = parsed.after;
    if (!after || !Number.isSafeInteger(after.id) || after.id <= 0
        || typeof after.createdAt !== "string" || !TIMESTAMP.test(after.createdAt)
        || !Number.isFinite(Date.parse(after.createdAt))) throw new Error("coordinate");
    // Keep PostgreSQL microseconds; Date#toISOString would truncate the tie key.
    return { id: after.id, createdAt: after.createdAt };
  } catch {
    throw fail("DISCUSSION_CURSOR_INVALID", "Invalid discussion cursor.", 400);
  }
}

/**
 * The old combined preview stays capped. Its extra sentinel proves completeness
 * only for the whole root set. If clipped, every root gets its own continuation,
 * even one with no preview rows. Such a cursor may legitimately finish empty.
 * No stored or filtered row count is presented as an authoritative visible total.
 */
export function discussionReplyPreview({ roots, rows, limit, ...binding }) {
  const replies = (rows || []).slice(0, limit);
  const complete = (rows || []).length <= limit;
  const lastByParent = new Map(replies.map(row => [String(row.parent_comment_id), row]));
  return { replies, pages: new Map(roots.map(root => [String(root.id),
    continuation(bindingFor(binding, root.id), lastByParent.get(String(root.id)), complete),
  ])) };
}

export async function readDiscussionReplies({ context, work, parentId, recipe, limit = 20, cursor, visibleComments, fail }) {
  const binding = bindingFor({ recipe, verseId: context.verseId, workId: work.id }, parentId);
  const after = decodeCursor(cursor, binding, fail);
  // A readable Work does not make an arbitrary, nested, blocked or omitted
  // parent addressable. Match the exact Work/root and reapply its read filter.
  const { data: parent, error: parentError } = await supabase.from("rora_comments")
    .select(COMMENT_COLUMNS).eq("post_id", work.id).eq("id", parentId)
    .is("parent_comment_id", null).maybeSingle();
  if (parentError) throw parentError;
  if (!parent || !(await visibleComments([parent], context.userId)).length) {
    throw fail("COMMENT_NOT_FOUND", "Comment not found.", 404);
  }
  const pageSize = Math.max(1, Math.min(100, Math.trunc(Number(limit) || 20)));
  let query = supabase.from("rora_comments").select(COMMENT_COLUMNS)
    .eq("post_id", work.id).eq("parent_comment_id", parentId)
    .order("created_at", { ascending: true }).order("id", { ascending: true }).limit(pageSize + 1);
  if (after) query = query.or(`created_at.gt.${after.createdAt},and(created_at.eq.${after.createdAt},id.gt.${after.id})`);
  const { data, error } = await query;
  if (error) throw error;
  const rows = (data || []).slice(0, pageSize);
  // Progress follows scanned rows, even when the viewer's filter omits all of
  // them. No unbounded backfill, private count or mutation is needed.
  return { rows: await visibleComments(rows, context.userId),
    ...continuation(binding, rows.at(-1), (data || []).length <= pageSize) };
}
