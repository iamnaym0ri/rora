// Owner's MAIN-B4 policy: audited pre-recipe Verses require an invitation.
// These guards cover self-join/rejoin surfaces, never validated invite acceptance.
import { supabase } from '../../shared/db.js';
import { catalogGeneration, FIRST_GENERATION_VERSES } from './legacyVerseCatalog.js';

export async function isFirstGenerationVerse(verse, { db = supabase } = {}) {
  if (!verse || catalogGeneration(verse, verse.compiled_payload?.manifest?.recipe?.key) !== 'first_generation') return false;
  const { data, error } = await db.from('verse_recipe_instances').select('verse_id')
    .eq('verse_id', verse.verse_id).eq('status', 'active').limit(1);
  if (error) throw error;
  return !(data || []).length;
}

export async function hasExistingFirstGenerationAccess(verse, userId, { db = supabase } = {}) {
  if (!(Number(userId) > 0)) return false;
  if (Number(verse.owner_user_id) === Number(userId)) return true;
  const { data, error } = await db.from('verse_memberships').select('id')
    .eq('verse_id', verse.verse_id).eq('user_id', userId).eq('status', 'active').maybeSingle();
  if (error) throw error;
  if (data) return true;
  // Predefined membership predates verse_memberships. Preserve its active,
  // uniquely type-scoped persona without manufacturing a membership row.
  if (verse.is_predefined !== true) return false;
  const type = String(verse.template_key || '').trim().toLowerCase();
  const types = ['aesthetic', 'aesthetics'].includes(type) ? ['aesthetic', 'aesthetics'] : [type];
  const result = await db.from('verse_sub_accounts').select('id,verse_id')
    .eq('user_id', userId).in('versetype', types)
    .is('deactivated_at', null).is('purged_at', null);
  if (result.error) throw result.error;
  return (result.data || []).some(persona => persona.verse_id == null
    || Number(persona.verse_id) === Number(verse.verse_id));
}

export async function assertFirstGenerationSelfJoin({ verse = null, verseId, verseType, userId }, { db = supabase } = {}) {
  if (!verse) {
    const type = verseType === 'aesthetic' ? 'aesthetics' : verseType;
    const known = verseId != null
      ? FIRST_GENERATION_VERSES.find(row => row.verseId === Number(verseId))
      : FIRST_GENERATION_VERSES.find(row => row.verseId <= 4 && row.slug === type);
    if (!known) return;
    const result = await db.from('verses')
      .select('verse_id,slug,template_key,is_predefined,owner_user_id,compiled_payload,visibility')
      .eq('verse_id', known.verseId).maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) throw new Error('First-generation Verse identity unavailable');
    verse = result.data;
  }
  if (await isFirstGenerationVerse(verse, { db })
    && !await hasExistingFirstGenerationAccess(verse, userId, { db })) {
    throw Object.assign(new Error('This Verse requires an invite'), { code: 'VERSE_INVITE_ONLY', status: 403 });
  }
}
