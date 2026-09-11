function firstText(...values) {
  for (const value of values) {
    const text = String(value ?? "").trim();
    if (text) return text;
  }
  return "";
}

export function sharedContentPostId(shared = {}) {
  const nav = shared?.navTarget || {};
  const params = nav?.params || {};
  return firstText(
    nav.postId,
    nav.post_id,
    params.postId,
    params.post_id,
    shared.postId,
    shared.post_id,
    shared.contentId,
    shared.id,
  );
}

export function resolveSharedVerseContentPath(shared = {}) {
  const nav = shared?.navTarget || {};
  const params = nav?.params || {};
  const directCandidates = [
    shared?.enterVerseUrl,
    nav?.enterVerseUrl,
    params?.enterVerseUrl,
    nav?.path,
  ];
  for (const candidate of directCandidates) {
    const value = String(candidate || "").trim();
    if (value.startsWith("/verse/")) return value;
  }

  const slug = firstText(shared?.verseSlug, params?.slug, nav?.verseKey, shared?.verseType);
  const postId = sharedContentPostId(shared);
  if (!slug || !postId) return "";
  const recipeKey = String(shared?.recipeKey || params?.recipeKey || "").trim().toLowerCase();
  const focusKey = recipeKey === "reader" || recipeKey === "showcase_wall" ? "work" : "focusPostId";
  const surface = String(shared?.defaultSurface || params?.defaultSurface || "").trim();
  return `/verse/${encodeURIComponent(slug)}${surface ? `/${encodeURIComponent(surface)}` : ""}?${focusKey}=${encodeURIComponent(postId)}`;
}
