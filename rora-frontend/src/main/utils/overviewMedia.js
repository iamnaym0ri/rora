const clean = value => typeof value === 'string' ? value.trim() : '';
const has = (object, key) => object && Object.hasOwn(object, key);

// Presence matters: a current explicit null must clear older row configuration.
// Membership payloads are keyed by Verse ID, never by display name or recipe.
export function overviewMediaSources(row, payload) {
  const verseId = row?.verseId ?? row?.verse_id;
  const matches = verseId != null && String(payload?.verseId) === String(verseId);
  const identity = matches ? payload?.identity : null;
  const showcase = matches ? payload?.showcase : null;
  const read = key => {
    for (const source of [identity, showcase, row, row?.showcase]) {
      if (has(source, key)) return clean(source[key]);
    }
    return '';
  };
  if (has(identity, 'carouselBackground')) {
    const descriptor = identity.carouselBackground;
    // The canonical descriptor supersedes stale legacy banner/hero fields.
    // Legacy heroImageUrl can contain template art. With a canonical banner,
    // use black on failure unless the server selects an own hero. Reduced motion
    // freezes the selected source in the renderer without changing this choice.
    if (descriptor?.kind === 'banner') return { banner: clean(descriptor.src), hero: '' };
    if (descriptor?.kind === 'hero') return { banner: '', hero: clean(descriptor.src) };
    return { banner: '', hero: '' };
  }
  const banner = read('browseAnimationUrl');
  const hero = read('heroImageUrl');
  return { banner, hero };
}

// Release 2.2.19g (owner, 16 Nov: "the panel should display the hero image while
// the banner displays that verses banner image"). The selected Verse's panel
// paints the Verse's own hero; its card in the Subaccounts row above keeps the
// banner (overviewMediaSources, the server's banner-first descriptor). With no
// own hero the panel keeps today's visual rather than going black.
export function overviewPanelSources(row, payload) {
  const verseId = row?.verseId ?? row?.verse_id;
  const matches = verseId != null && String(payload?.verseId) === String(verseId);
  const identity = matches ? payload?.identity : null;
  const base = overviewMediaSources(row, payload);
  const fallback = base.banner || base.hero;
  if (!has(identity, 'panelHeroUrl')) return { background: fallback };
  return { background: clean(identity.panelHeroUrl) || fallback };
}
