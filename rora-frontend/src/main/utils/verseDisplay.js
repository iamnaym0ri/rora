// One display projection for hub cards, comments and other Main entry points.
// IDs and route slugs remain untouched; only the visible label is normalized.
export const AESTHETIC_VERSE_TITLE = 'Aesthetic Verse';
const AESTHETIC_KEYS = new Set(['aesthetic', 'aesthetics', 'aesthetic_club']);
const AESTHETIC_NAME = /^aesthetics?(?: (?:verse|club))?$/i;

function ownVerseName(row) {
  return String(row.identity?.name || row.displayName || row.name || row.verseName
    || row.title || row.compiled_payload?.name || row.showcaseTitle || '').replace(/✨/gu, '').trim();
}

// Rora's own Aesthetic verse. Created verses share its `aesthetic_club`
// template key, so a key alone never names a created verse "Aesthetic".
export function isRoraAestheticVerse(row = {}) {
  row ||= {};
  if (row.isSelfVerse === true || row.isPredefined === false) return false;
  const key = String(row.slug || row.verseKey || row.verseType || row.template_key || row.templateKey || '').toLowerCase();
  if (!AESTHETIC_KEYS.has(key)) return false;
  const own = ownVerseName(row);
  return !own || AESTHETIC_NAME.test(own.replace(/[-_\s]+/g, ' '));
}

export function verseDisplayName(row = {}, fallback = 'Verse') {
  row ||= {};
  if (isRoraAestheticVerse(row)) return AESTHETIC_VERSE_TITLE;
  const name = ownVerseName(row) || row.slug || fallback;
  return String(name).replace(/✨/gu, '').replace(/[-_]+/g, ' ').trim() || fallback;
}

export const NO_VERSE_DESCRIPTION = 'No description yet';

export function verseDescription(row = {}, builtIns = {}) {
  row ||= {};
  const key = String(row.slug || row.verseKey || row.verseType || row.template_key || '').toLowerCase();
  if (row.identity?.descriptionState === 'withheld') return 'Description available to members';
  if (row.identity && Object.hasOwn(row.identity, 'description')) {
    return String(row.identity.description || '').trim() || NO_VERSE_DESCRIPTION;
  }
  return String(row.description || row.showcaseDescription || '').trim()
    || builtIns[key === 'aesthetic' ? 'aesthetics' : key]
    || NO_VERSE_DESCRIPTION;
}

export function verseDisplayPacket(row = {}) {
  row ||= {};
  return { verse: {
    verseId: row.verseId || row.verse_id,
    verseKey: row.slug || row.verseKey || row.verseType || row.template_key,
    verseName: verseDisplayName(row),
    recipeKey: row.recipeKey || row.recipe_key || row.compiled_payload?.manifest?.recipe?.key,
    identity: row.identity,
    fontClass: row.fontClass,
  } };
}
