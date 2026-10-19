import { supabase } from '../../shared/db.js';
import { getBidirectionalBlockedIds } from '../models/blockModel.js';
import { resolvePostVerse, NUMERIC_VERSE_LABEL } from '../contracts/versePostReadRule.js';
import { toRosterMediaDescriptor, PROFILE_MEDIA_RENDITIONS } from '../../verseArch/channelHub/profile/profileMedia.js';

function profileObject(value) {
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { return {}; }
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

async function read(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

// Call only after the existing post/comment visibility checks. Resolve the
// persisted post's exact Verse, including predefined aliases, then its authors.
// Missing or departed personas never borrow the underlying Main identity.
export async function projectVerseComments({ post, rows, viewerId }, {
  db = supabase, blockedIds = getBidirectionalBlockedIds,
} = {}) {
  if (post?.verse_type == null) throw new Error('Verse comment projection requires a Verse post');
  if (!rows.length) return [];
  if (rows.some(row => Number(row.post_id) !== Number(post.id))) {
    throw new Error('Comment projection crossed its authorized work');
  }
  const ids = [...new Set([post.verse_subaccount_id, ...rows.map(row => row.verse_subaccount_id)]
    .map(Number).filter(id => Number.isSafeInteger(id) && id > 0))];
  const label = String(post.verse_id ?? '');
  const numeric = NUMERIC_VERSE_LABEL.test(label);
  const [personas, verses, aliases, blocked] = await Promise.all([
    read(db.from('verse_sub_accounts').select('id,user_id,verse_id,versetype,profiledata,deactivated_at,purged_at').in('id', ids)),
    read(numeric
      ? db.from('verses').select('verse_id,is_predefined,template_key').eq('verse_id', Number(label))
      : db.from('verses').select('verse_id,is_predefined,template_key').eq('is_predefined', true)),
    numeric ? [] : read(db.from('media_legacy_context_aliases').select('context_label,verse_type').eq('context_label', label)),
    blockedIds(viewerId),
  ]);
  const facts = {
    personaById: new Map(personas.map(row => [String(row.id), row])),
    verseById: new Map(verses.map(row => [String(row.verse_id), row])),
    predefinedVerses: verses.filter(row => row.is_predefined === true), aliases,
  };
  const verse = resolvePostVerse(post, facts);
  const members = verse && !verse.is_predefined ? await read(db.from('verse_memberships')
    .select('user_id,subaccount_id').eq('verse_id', verse.verse_id).eq('status', 'active').in('subaccount_id', ids)) : [];
  const membership = new Set(members.map(row => `${row.user_id}:${row.subaccount_id}`));
  const blockedSet = new Set(blocked.map(Number));
  return rows.map(row => {
    const persona = facts.personaById.get(String(row.verse_subaccount_id));
    const sameVerse = verse && resolvePostVerse({ ...post, user_id: row.user_id, verse_subaccount_id: row.verse_subaccount_id }, facts)?.verse_id === verse.verse_id;
    const eligible = sameVerse && persona && !persona.purged_at && !blockedSet.has(Number(row.user_id))
      && (verse.is_predefined || membership.has(`${row.user_id}:${row.verse_subaccount_id}`));
    const profile = eligible ? profileObject(persona.profiledata) : {};
    const displayName = eligible ? String(profile.displayName || profile.name || profile.username || 'Member').trim().slice(0, 200) : 'Former member';
    const username = eligible ? String(profile.username || displayName).trim().slice(0, 200) : 'Former member';
    const avatar = eligible ? toRosterMediaDescriptor(profile.pfp ?? profile.profile_picture, {
      verseId: verse.verse_id, rendition: PROFILE_MEDIA_RENDITIONS.AVATAR,
    }) : null;
    return {
      id: row.id, postId: row.post_id, text: row.text || '', createdAt: row.created_at || null,
      editedAt: row.edited_at || null, parentCommentId: row.parent_comment_id ?? null,
      userId: row.user_id, subaccountId: row.verse_subaccount_id ?? null,
      username, pfp: avatar?.src || null,
      author: eligible ? { subaccountId: String(persona.id), displayName, avatar } : null,
      // MAIN-B5 C5-15.8: written by the post's author — the same Main account
      // AND the post's own persona, never a name match.
      isAuthor: Boolean(eligible && Number(row.user_id) === Number(post.user_id)
        && String(row.verse_subaccount_id) === String(post.verse_subaccount_id)),
      canManage: Number(row.user_id) === Number(viewerId),
      ...(row._moderation ? { _moderation: row._moderation } : {}),
    };
  });
}
