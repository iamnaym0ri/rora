/** Canonical post/work identity; display labels and client routes are not authority. */
export function buildSharedPostRoute(post, verse) {
  const id = Number(post?.id);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const manifest = verse?.compiled_payload?.manifest || {};
  const recipeKey = String(manifest.recipe?.key || '').trim().toLowerCase();
  const defaultSurface = String(manifest.runtime?.defaultSurface || '').trim().toLowerCase();
  const slug = String(verse?.slug || '').trim();
  if (slug) {
    const focusKey = recipeKey === 'reader' || recipeKey === 'showcase_wall' ? 'work' : 'focusPostId';
    const surface = /^[a-z0-9_-]+$/.test(defaultSurface) ? `/${encodeURIComponent(defaultSurface)}` : '';
    return `/verse/${encodeURIComponent(slug)}${surface}?${focusKey}=${id}`;
  }
  const type = String(post?.verse_type || '').trim().toLowerCase();
  return type && type !== 'self_verse' ? `/verse/${encodeURIComponent(type)}?focusPostId=${id}` : null;
}
