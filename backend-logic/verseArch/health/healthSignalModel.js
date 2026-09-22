/**
 * The two health signals, stored (Track A / A2c, R4).
 *
 * Both tables are WRITE-ONCE per key. A rejoin, a republish, an edit or a
 * second observation conflicts and changes nothing, so "first" means first.
 *
 * Every write here is best-effort from the caller's point of view: recording a
 * signal must never fail the join or the publication it observes. Failures are
 * logged and swallowed by the service above, and the metrics disclose thin
 * coverage rather than pretending the number is complete.
 */
import { supabase } from "../../shared/db.js";

export const FIRST_JOIN_TABLE = "verse_member_first_join";
export const PUBLICATIONS_TABLE = "verse_content_publications";

const FIRST_JOIN_COLUMNS = "verse_id, user_id, first_joined_at, source";
const PUBLICATION_COLUMNS = "id, verse_id, recipe_key, recipe_instance_id, content_kind, content_id, user_id, published_at";

/** True when the signal tables are not deployed yet. */
export function isSignalStoreMissing(error) {
  const code = String(error?.code || "");
  const message = String(error?.message || "").toLowerCase();
  return code === "42P01" || code === "PGRST205" || message.includes("does not exist");
}

/** Write-once. A member who leaves and rejoins keeps their first date. */
export async function recordFirstJoin({ verseId, userId, firstJoinedAt }) {
  const { error } = await supabase
    .from(FIRST_JOIN_TABLE)
    .upsert(
      {
        verse_id: Number(verseId),
        user_id: Number(userId),
        first_joined_at: firstJoinedAt,
        source: "observed",
      },
      { onConflict: "verse_id,user_id", ignoreDuplicates: true },
    );
  if (error) throw error;
  return true;
}

/** The cohort: who joined this Verse, and when, within a window. */
export async function listFirstJoins({ verseId, from = null, to = null, limit = 5000 }) {
  let query = supabase
    .from(FIRST_JOIN_TABLE)
    .select(FIRST_JOIN_COLUMNS)
    .eq("verse_id", Number(verseId))
    .order("first_joined_at", { ascending: true })
    .limit(limit);
  if (from) query = query.gte("first_joined_at", from);
  if (to) query = query.lt("first_joined_at", to);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

/** Write-once per content item. The FIRST time it became visible. */
export async function recordPublication({
  verseId, recipeKey, recipeInstanceId, contentKind, contentId, userId, publishedAt,
}) {
  const { error } = await supabase
    .from(PUBLICATIONS_TABLE)
    .upsert(
      {
        verse_id: Number(verseId),
        recipe_key: recipeKey,
        recipe_instance_id: recipeInstanceId || null,
        content_kind: contentKind,
        content_id: String(contentId),
        user_id: Number(userId),
        published_at: publishedAt,
      },
      { onConflict: "verse_id,content_kind,content_id", ignoreDuplicates: true },
    );
  if (error) throw error;
  return true;
}

/** Publications in a window, newest first. Bounded; the caller surfaces truncation. */
export async function listPublications({ verseId, from, to, limit = 2000 }) {
  const { data, error } = await supabase
    .from(PUBLICATIONS_TABLE)
    .select(PUBLICATION_COLUMNS)
    .eq("verse_id", Number(verseId))
    .gte("published_at", from)
    .lt("published_at", to)
    .order("published_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data || [];
}

/**
 * When this Verse's publication signal starts. Anything before it is not
 * absence of publishing, it is absence of observation — which is why coverage
 * carries this date rather than the metric quietly reporting a low number.
 */
export async function firstPublicationRecordedAt({ verseId }) {
  const { data, error } = await supabase
    .from(PUBLICATIONS_TABLE)
    .select("created_at")
    .eq("verse_id", Number(verseId))
    .order("created_at", { ascending: true })
    .limit(1);
  if (error) throw error;
  return data?.[0]?.created_at || null;
}

export const healthSignalModel = Object.freeze({
  isSignalStoreMissing,
  recordFirstJoin,
  listFirstJoins,
  recordPublication,
  listPublications,
  firstPublicationRecordedAt,
});
