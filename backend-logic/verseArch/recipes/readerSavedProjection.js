import { resolveReaderRuntimeAuthority, ReaderRuntimeError } from "./readerRuntimeService.js";
import { filterSelfVersePostsByVisibility } from "../shared/verseContentSubstrate.js";
import { filterRecipePublicationRows } from "./recipePublicationRead.js";
import { projectReaderMetadata } from "./readerMetadata.js";
import { buildVerseInstanceRefFromVerseRow, buildVerseRouteTarget } from "../shared/verseInstanceRef.js";

// A read-only adapter over canonical posts and native Reader authority. Batch
// by actual instance; never trust a bookmark's old title, route or Verse label.
export async function readerSavedReferences(posts, userId) {
  const groups = new Map(), result = new Map();
  if (!Number.isSafeInteger(Number(userId)) || Number(userId) <= 0) return result;
  for (const post of posts) {
    const verseId = Number(post.verse_id);
    if (!Number.isSafeInteger(verseId) || verseId <= 0 || post.metadata?.reader?.kind !== "work") continue;
    if (!groups.has(verseId)) groups.set(verseId, []);
    groups.get(verseId).push(post);
  }
  for (const [verseId, rows] of groups) {
    let context;
    try { context = await resolveReaderRuntimeAuthority({ verseId, userId }); }
    catch (error) {
      if (error instanceof ReaderRuntimeError && [400, 403, 404].includes(error.httpStatus)) continue;
      throw error; // Unavailable authority is an error, never permission.
    }
    const ref = buildVerseInstanceRefFromVerseRow(context.verse, { source: "verse_row" });
    const route = buildVerseRouteTarget(ref);
    if (!route.safe || !route.pathname || ref.recipeKey !== "reader") continue;
    const visible = await filterRecipePublicationRows(await filterSelfVersePostsByVisibility({
      posts: rows, userId, verseId, viewerSubaccountId: context.membership.subaccount_id,
    }), userId);
    for (const post of visible) {
      const reader = projectReaderMetadata(post.metadata);
      if (reader?.kind !== "work") continue;
      result.set(String(post.id), { title_snapshot: reader.title || "Reader work", media_snapshot: null,
        author_username: null, author_pfp: null, source_verse_key: `verse:${verseId}`,
        source_subaccount_id: post.verse_subaccount_id || null,
        nav_target: { kind: "reader_work", verseId, workId: String(post.id), verseKey: ref.slug,
          surface: route.surface || "post_detail", enterVerseUrl: `${route.pathname}?work=${encodeURIComponent(String(post.id))}`,
          params: { postId: post.id, verseId, slug: ref.slug, templateKey: ref.templateKey,
            recipeKey: "reader", defaultSurface: ref.defaultSurface } },
      });
    }
  }
  return result;
}
