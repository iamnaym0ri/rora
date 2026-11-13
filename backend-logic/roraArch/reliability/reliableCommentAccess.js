import { supabase } from '../../shared/db.js';
import { checked, accountEligible, subjectVisible, relationAllows } from '../../pushArch/pushEligibility.js';
import { assertRecipeCompatibility } from '../../verseArch/shared/recipeCompatibilityGate.js';
import { viewerSeatPersona } from '../contracts/versePostReadRule.js';
// Opt-in reliable feed comments re-resolve their persisted Verse. A cached
// feed card or a subaccount in another Verse is not authority to retry a write.
export async function reliableCommentAccess(req, post, userId, { db = supabase, compatibility = true } = {}) {
  if (post.verse_type == null) return null;
  const deny = () => { throw Object.assign(new Error('This comment destination is no longer available.'), { status: 403, code: 'operation_target_unavailable' }); };
  if (!post.verse_id) return deny();
  // A name-keyed predefined post (`aesthetics`, `grunge`) has no numeric Verse
  // id to re-resolve here, and asking the int `verses.verse_id` for one failed
  // the whole write with a 500. Both callers have already applied Main's Verse
  // read rule (mainPostAccess.js resolves the label as media_resolve_verse_v1
  // does), the write path then requires a seat in that Verse, and predefined
  // Verses carry no recipe to check, so there is nothing further to decide.
  if (!/^[0-9]+$/.test(String(post.verse_id))) return null;
  const verse = await checked(db.from('verses').select('verse_id,owner_user_id,status,is_predefined,template_key,compiled_payload').eq('verse_id',post.verse_id).maybeSingle());
  if (!verse || verse.status !== 'active' || !await subjectVisible('post',post.id,db)
    || !await subjectVisible('verse_profile',verse.verse_id,db) || !await accountEligible(post.user_id,db)
    || !await relationAllows(userId,Number(post.user_id),db) || !await relationAllows(userId,Number(verse.owner_user_id),db)) return deny();
  let viewer;
  if (verse.is_predefined === true) {
    // Release 2.2.17 (owner item 20): a predefined Verse seats an active persona of its template that is unscoped or
    // scoped to it, with no membership needed (versePostReadRule.viewerSeatPersona, the rule the sheet's canComment
    // and this write's own seat check use). Asking for a persona with `verse_id = R` refused every persona created
    // since 26 May (their verse_id stays NULL), so a new account could not comment on an Aesthetic post keyed "1".
    const personas = await checked(db.from('verse_sub_accounts').select('id,user_id,verse_id,versetype,deactivated_at,purged_at,acc_settings')
      .eq('user_id',userId).is('deactivated_at',null).is('purged_at',null));
    viewer = viewerSeatPersona(verse, userId, null, personas || []);
  } else {
    const member = await checked(db.from('verse_memberships').select('id').eq('verse_id',verse.verse_id).eq('user_id',userId).eq('status','active').maybeSingle());
    if (!member && Number(verse.owner_user_id) !== Number(userId)) return deny();
    viewer = await checked(db.from('verse_sub_accounts').select('id,acc_settings').eq('verse_id',verse.verse_id).eq('user_id',userId).is('deactivated_at',null).maybeSingle());
  }
  if (!viewer) return deny();
  if (Number(post.user_id) !== Number(userId)) {
    if (['private','owner_only'].includes(post.visibility)) return deny();
    const privacy = await checked(db.from('verse_user_settings').select('settings').eq('user_id',post.user_id).eq('verse_type',post.verse_type).maybeSingle());
    if (privacy?.settings?.privacy?.accountPrivate === true) {
      const author = await checked(db.from('verse_sub_accounts').select('id,acc_settings').eq('id',post.verse_subaccount_id).maybeSingle());
      if (!author || !(viewer.acc_settings?.following || []).map(String).includes(String(author.id))
        || !(author.acc_settings?.following || []).map(String).includes(String(viewer.id))) return deny();
    }
  }
  // Preserve Phase 4 ordering: only an authorized caller gets a recipe verdict.
  if (compatibility && !verse.is_predefined) assertRecipeCompatibility(verse.compiled_payload, req.installedClient);
  return { subaccountId: viewer.id };
}
