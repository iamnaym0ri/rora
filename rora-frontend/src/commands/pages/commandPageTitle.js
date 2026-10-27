// The Verse's own name for a Command Panel page subtitle ("caser Resources").
export function verseTitleOf({ rawPayload, verseName } = {}) {
  const name = [rawPayload?.verse?.name, rawPayload?.name, verseName]
    .find(value => typeof value === 'string' && value.trim());
  return name ? name.trim() : 'This Verse';
}

export function verseSubtitle(context, page) {
  return `${verseTitleOf(context)} ${page}`;
}
