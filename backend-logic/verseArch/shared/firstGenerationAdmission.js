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

export async function hasExistingFirstGenerationAccess(verse, userId, { db = supabase, dormantSubaccountId = null } = {}) {
  if (await hasActiveFirstGenerationAccess(verse, userId, db)) return true;
  // MAIN-B5 C5-14.2 (P2, owner decision 2026-10-18): restoring the caller's
  // OWN dormant, unpurged persona. Only reactivation passes this; joins don't.
  return dormantSubaccountId != null && isOwnDormantPersona(verse, userId, dormantSubaccountId, db);
}

async function isOwnDormantPersona(verse, userId, subaccountId, db) {
  if (!(Number(userId) > 0)) return false;
  const { data, error } = await db.from('verse_sub_accounts').select('id,verse_id,versetype,acc_settings,deactivated_at')
    .eq('id', subaccountId).eq('user_id', userId).is('purged_at', null).is('purge_after', null).maybeSingle();
  if (error) throw error;
  if (!data?.deactivated_at || data.acc_settings?.deactivation?.mode !== 'dormant') return false;
  if (data.verse_id != null) return Number(data.verse_id) === Number(verse.verse_id);
  if (verse.is_predefined !== true) return false;
  return predefinedTypes(verse).includes(String(data.versetype || '').trim().toLowerCase());
}

function predefinedTypes(verse) {
  const type = String(verse.template_key || '').trim().toLowerCase();
  return ['aesthetic', 'aesthetics'].includes(type) ? ['aesthetic', 'aesthetics'] : [type];
}

async function hasActiveFirstGenerationAccess(verse, userId, db) {
  if (!(Number(userId) > 0)) return false;
  if (Number(verse.owner_user_id) === Number(userId)) return true;
  const { data, error } = await db.from('verse_memberships').select('id')
    .eq('verse_id', verse.verse_id).eq('user_id', userId).eq('status', 'active').maybeSingle();
  if (error) throw error;
  if (data) return true;
  // Predefined membership predates verse_memberships. Preserve its active,
  // uniquely type-scoped persona without manufacturing a membership row.
  if (verse.is_predefined !== true) return false;
  const result = await db.from('verse_sub_accounts').select('id,verse_id')
    .eq('user_id', userId).in('versetype', predefinedTypes(verse))
    .is('deactivated_at', null).is('purged_at', null);
  if (result.error) throw result.error;
  return (result.data || []).some(persona => persona.verse_id == null
    || Number(persona.verse_id) === Number(verse.verse_id));
}

export async function assertFirstGenerationSelfJoin({ verse = null, verseId, verseType, userId, dormantSubaccountId = null }, { db = supabase } = {}) {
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
    && !await hasExistingFirstGenerationAccess(verse, userId, { db, dormantSubaccountId })) {
    throw Object.assign(new Error('This Verse requires an invite'), { code: 'VERSE_INVITE_ONLY', status: 403 });
  }
}
