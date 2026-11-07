import { nativeSessionBoundary } from '../platform/sessionBoundary.js';

const RECIPES = new Set(['reader', 'channel_hub', 'showcase_wall']);
const PREDEFINED = { aesthetics: 'Aesthetic Verse', tech: 'Tech Verse', anime: 'Anime Verse', car: 'Car Verse' };
const keyOf = value => String(value || '').trim().toLowerCase();

// Presentation hints only: never membership, runtime content or an entry decision.
// Bind history hints to their destination and account; do not invent identity
// from a shared template key, route slug, author or persona.
export function verseEntryIdentity(row, accountId = nativeSessionBoundary.account()) {
  if (!row || typeof row !== 'object') return null;
  const slug = keyOf(row.slug);
  const name = String(row.identity?.name || row.name || row.displayName || row.verseName || '').trim();
  if (!slug || !name) return null;
  const recipeKey = keyOf(row.recipeKey || row.recipe_key || row.product?.recipeKey
    || row.manifest?.recipe?.key || row.compiled_payload?.manifest?.recipe?.key);
  return {
    slug, accountId: accountId == null ? null : String(accountId), name,
    recipeKey: RECIPES.has(recipeKey) ? recipeKey : null,
    nativeFontFamily: String(row.identity?.nativeFontFamily || '').trim() || null,
  };
}

export function verseEntryPresentation({ slug, hint, resolved, accountId = nativeSessionBoundary.account() }) {
  const key = keyOf(slug);
  const account = accountId == null ? null : String(accountId);
  const warm = keyOf(hint?.slug) === key && account !== null && hint?.accountId === account ? hint : null;
  // The resolver is scoped by its request owner. Its canonical recipe replaces
  // any warm hint; absent/null/unknown metadata stays neutral (cold-entry .1).
  const identity = resolved?.slug === slug
    ? resolved.identity : warm;
  const recipe = RECIPES.has(identity?.recipeKey) ? identity.recipeKey : 'neutral';
  return {
    kind: key === 'aesthetics' ? 'aesthetic' : recipe,
    // No name yet: the screen leaves the line empty and fades the name in
    // when the identity arrives, never a generic "Verse" (owner, 7 Nov).
    name: PREDEFINED[key] || String(identity?.name || '').trim() || '',
    nativeFontFamily: PREDEFINED[key] ? null : identity?.nativeFontFamily || null,
  };
}
