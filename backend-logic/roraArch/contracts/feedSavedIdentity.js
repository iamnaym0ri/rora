// Preserve packet content identity; only the bookmark lookup uses the native
// Reader key shared with setReaderWorkSaved/listReaderSavedWorks.
export function feedSavedIdentity(post, verse) {
  const reader = verse?.is_predefined !== true
    && verse?.compiled_payload?.manifest?.recipe?.key === "reader"
    && post.metadata?.reader?.kind === "work";
  return { contentId: String(post.id),
    contentType: reader ? "reader_work" : post.post_type === "verse_post" ? `${post.verse_type}_post` : post.post_type,
    ...(reader ? { sourceVerseKey: `verse:${Number(post.verse_id)}` } : {}),
  };
}
