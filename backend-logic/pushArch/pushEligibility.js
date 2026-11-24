// Current authority for the external push channel. Lookup errors propagate to
// the bounded retry policy. The existing inbox/email gate is unchanged.
import { supabase } from '../shared/db.js';
import { logger } from '../shared/logger.js';
import { AGE_STATUS_COLUMNS, readAgeStatus } from '../roraArch/contracts/ageRepresentation.js';
import { settingForEvent } from '../roraArch/contracts/inboxEventVocabulary.js';
import { resolveVerseNotificationPreference } from '../roraArch/contracts/verseNotificationPreference.js';
import { canReadMainPost, mainPostAudience } from '../roraArch/contracts/mainPostAudience.js';
import { loadPublishedProfileVerse } from '../roraArch/services/profileVerseLibraryService.js';
import { revealInviteTokenForRecipient, inviteTokenHash } from '../roraArch/contracts/inviteToken.js';
import { ttlSecondsFor, isPushableEvent } from './pushContract.js';
import { columnAvailableOr } from '../shared/schemaCapabilities.js';
import { deliveredAtOf, isHeldRow } from '../roraArch/contracts/deliveryOrder.js';

export async function checked(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
const deny = reason => ({ suppress: true, reason });
const id = value => Number.isSafeInteger(Number(value)) && Number(value)>0 ? Number(value) : null;

export async function subjectVisible(type, subjectId, db = supabase, now = Date.now()) {
  const rows = await checked(db.from('moderation_subject_state').select('visibility_state,metadata')
    .eq('subject_type', type).eq('subject_id', String(subjectId)).order('updated_at', { ascending: false }).limit(1));
  const row = rows?.[0];
  if (!row || row.visibility_state === 'visible') return true;
  return type === 'user_profile' && row.metadata?.ban_type === 'suspension'
    && Date.parse(row.metadata.suspended_until) <= now;
}

export async function accountEligible(userId, db = supabase, now = Date.now()) {
  const row = await checked(db.from('rora').select(`id,${AGE_STATUS_COLUMNS}`).eq('id', userId).maybeSingle());
  if (!row || row.eligibility_review_required || !readAgeStatus(row, new Date(now)).valid) return false;
  const pending = await checked(db.from('account_deletion_requests').select('id').eq('cleanup_user_id', userId)
    .in('status', ['pending','purging']).limit(1));
  return !pending?.length && await subjectVisible('user_profile', userId, db, now);
}

export async function relationAllows(recipient, actor, db, { restricted = false } = {}) {
  if (!actor || actor === recipient) return true;
  const rows = await checked(db.from('user_blocks').select('user_id,kind')
    .or(`and(user_id.eq.${recipient},blocked_user_id.eq.${actor}),and(user_id.eq.${actor},blocked_user_id.eq.${recipient})`));
  return !(rows || []).some(row => row.kind === 'block'
    || (restricted && row.kind === 'restrict' && Number(row.user_id) === recipient));
}

export async function strictVersePreference({ userId, verseId, category }, db = supabase) {
  const membership = await checked(db.from('verse_memberships')
    .select('subaccount:verse_sub_accounts(acc_settings)').eq('verse_id', verseId).eq('user_id', userId).maybeSingle());
  const subaccount = Array.isArray(membership?.subaccount) ? membership.subaccount[0] : membership?.subaccount;
  return resolveVerseNotificationPreference({ notifications: subaccount?.acc_settings?.verse_settings?.notifications, category });
}

// Uses exactly the persisted message and seat read marks used by unread-summary.
// An old closed seat may be reopened by a NEW message; a closure at/after this
// message silences it. 2.2.19n S4: a seat muted now (main_message_participants
// .muted_until, migration 65) gets no push. That is decided when the push is
// SENT ('dispatch'), never at emission (the inbox carrier still lists the
// thread) or at a tap (a notification that arrived before the mute still opens).

/** True while `value` (a seat's muted_until: an ISO time, 'infinity' or null) is in the future. */
export function seatMutedNow(value, now = Date.now()) {
  if (value == null || value === '') return false;
  if (String(value).trim().toLowerCase() === 'infinity') return true;
  const at = Date.parse(String(value).trim().replace(/([+-]\d{2})$/, '$1:00').replace(' ', 'T'));
  return Number.isFinite(at) && at > now;
}
export async function dmEligibility(event, { db = supabase, now = Date.now(), mode = 'dispatch' } = {}) {
  const delivery = await columnAvailableOr('main_messages', 'visible_at', false, { db });
  const message = await checked(db.from('main_messages').select(delivery ? 'id,thread_id,sender_id,created_at,visible_at,meta' : 'id,thread_id,sender_id,created_at')
    .eq('id', event.target_id).maybeSingle());
  if (!message || String(message.thread_id) !== String(event.nav_target?.threadId)
    || Number(message.sender_id) !== Number(event.actor_id)) return deny('message_unavailable');
  // Held for media screening: not deliverable to anyone yet (contract §3.3).
  if (delivery && isHeldRow(message, 'main_messages')) return deny('message_unavailable');
  // Read and expiry are measured from DELIVERY (visible_at), so a message
  // released after a hold is neither "already read" nor expired because of
  // the time it spent being checked. Closure and membership keep created_at:
  // a close made after the send is not undone by the release.
  const deliveredAt = Date.parse(deliveredAtOf(message, 'main_messages') || message.created_at);
  const recipient = Number(event.user_id), sender = Number(message.sender_id);
  if (recipient === sender || deliveredAt+4*3600_000<=now) return deny('message_expired');
  const muteColumn = await columnAvailableOr('main_message_participants', 'muted_until', false, { db });
  const seats = await checked(db.from('main_message_participants').select(muteColumn ? 'user_id,joined_at,last_read_at,closed_at,muted_until' : 'user_id,joined_at,last_read_at,closed_at')
    .eq('thread_id', message.thread_id).in('user_id', [recipient,sender]));
  const seat = seats?.find(row => Number(row.user_id) === recipient);
  if (!seat || !seats.some(row => Number(row.user_id) === sender)
    || Date.parse(seat.joined_at)>Date.parse(message.created_at)) return deny('membership_ended');
  if (seat.closed_at && Date.parse(seat.closed_at)>=Date.parse(message.created_at)) return deny('thread_closed');
  if (mode === 'dispatch' && seatMutedNow(seat.muted_until, now)) return deny('thread_muted');
  if (mode !== 'tap' && Date.parse(seat.last_read_at)>=deliveredAt) return deny('message_read');
  if (!await relationAllows(recipient, sender, db, { restricted: true })) return deny('relationship_denied');
  if (!await accountEligible(sender, db, now) || !await subjectVisible('main_dm_message', message.id, db, now)) return deny('message_unavailable');
  return { ok: true };
}

/**
 * 2.2.19z (#2693): every denial is logged, one line: the rule, the event kind
 * and the mode; no ids, no content. A silent denial cost the #2684
 * investigation (28's DMs were denied at emission and nothing said so).
 */
export function logDenial(rule, eventKind, mode, log = logger) {
  log.info({ context: 'push.eligibility', rule: String(rule || 'unknown'), eventKind: String(eventKind || 'unknown'), mode },
    'Notification denied by rule');
}

export async function checkCurrentEvent(event, options = {}) {
  const verdict = await evaluateCurrentEvent(event, options);
  if (verdict?.suppress) logDenial(verdict.reason, event?.event_type, options.mode || 'dispatch');
  return verdict;
}

async function evaluateCurrentEvent(event, { db = supabase, now = Date.now(), mode = 'dispatch', publishedVerse = loadPublishedProfileVerse } = {}) {
  const recipient = id(event?.user_id), actor = id(event?.actor_id);
  if (!recipient || !isPushableEvent(event.event_type)) return deny('event_unavailable');
  const category = settingForEvent(event.event_type);
  if (!Number.isFinite(Date.parse(event.created_at)) || Date.parse(event.created_at)+ttlSecondsFor(category)*1000<=now) return deny('event_expired');
  if (['resolved','dismissed','archived'].includes(event.status)) return deny('event_resolved');
  if (!await accountEligible(recipient, db, now)) return deny('account_restricted');
  if (!await relationAllows(recipient, actor, db)) return deny('blocked');
  if (actor && !await accountEligible(actor, db, now)) return deny('actor_unavailable');
  const settings = await checked(db.from('rora_main_settings').select('settings').eq('user_id', recipient).maybeSingle());
  if (category && settings?.settings?.notifications?.[category] === false) return deny('category_off');
  if (event.event_type === 'direct_message_received') return dmEligibility(event, { db, now, mode });
  if (event.event_type === 'friend_request_received') {
    if (!actor) return deny('request_unavailable');
    const requests = await checked(db.from('notifications').select('friend_status').eq('user_id',recipient).eq('sender_id',actor).eq('type','friend_request').limit(50));
    if (!requests.some(row => !['accepted','rejected','removed'].includes(String(row.friend_status || '').toLowerCase()))) return deny('request_unavailable');
  }
  if (event.event_type === 'friend_request_accepted') {
    if (!actor) return deny('friendship_ended');
    const friend = await checked(db.from('friends').select('id').eq('user_id',recipient).eq('friend_id',actor).maybeSingle());
    if (!friend) return deny('friendship_ended');
  }
  const nav = event.nav_target || {}, payload = event.action_payload || {};
  const verseId = id(nav.verseId || payload.verseId || (event.target_type === 'verse' ? event.target_id : null));
  if (verseId && event.event_type !== 'verse_removed') {
    const verse = await checked(db.from('verses').select('verse_id,owner_user_id,status,visibility,slug').eq('verse_id', verseId).maybeSingle());
    if (!verse || verse.status !== 'active' || !await subjectVisible('verse_profile', verseId, db, now)) return deny('verse_unavailable');
    if (!await relationAllows(recipient, Number(verse.owner_user_id), db)) return deny('blocked');
    const preference = await strictVersePreference({ userId: recipient, verseId, category }, db);
    if (!preference.allowed) return deny(preference.reason);
    if (event.event_type === 'verse_invite_received') {
      const token = payload.token || (payload.tokenEnc && revealInviteTokenForRecipient({ sealed: payload.tokenEnc, verseId, recipientId: recipient }));
      if (!token) return deny('invite_unavailable');
      let invite = await checked(db.from('verse_invites').select('*').eq('token_hash', inviteTokenHash(token)).maybeSingle());
      if (!invite && process.env.RORA_INVITE_LEGACY_LOOKUP !== 'false') invite = await checked(db.from('verse_invites').select('*').eq('token', token).maybeSingle());
      if (!invite || Number(invite.verse_id)!==verseId || invite.revoked_at
        || (invite.expires_at && Date.parse(invite.expires_at)<=now)
        || (invite.max_uses != null && invite.use_count>=invite.max_uses)) return deny('invite_unavailable');
    } else if (event.event_type === 'verse_join_requested') {
      const request = await checked(db.from('verse_join_requests').select('status,verse_id,requester_user_id').eq('id', payload.requestId).maybeSingle());
      if (Number(verse.owner_user_id)!==recipient || !request || request.status!=='pending'
        || Number(request.verse_id)!==verseId || Number(request.requester_user_id)!==actor) return deny('request_unavailable');
    } else if (nav.route === 'profile_verse') {
      if (!await publishedVerse(verseId, recipient, { strict: true })) return deny('publication_unavailable');
      if (nav.commentId) {
        const comment = await checked(db.from('profile_verse_comments').select('id').eq('id',nav.commentId).eq('verse_id',verseId).maybeSingle());
        if (!comment || !await subjectVisible('comment',nav.commentId,db,now)) return deny('comment_unavailable');
      }
      if (event.event_type === 'verse_post_liked') {
        const like = await checked(db.from('profile_verse_likes').select('user_id').eq('verse_id',verseId).eq('user_id',actor).maybeSingle());
        if (!like) return deny('reaction_removed');
      }
    } else {
      const member = await checked(db.from('verse_memberships').select('id').eq('verse_id',verseId).eq('user_id',recipient).eq('status','active').maybeSingle());
      if (!member && Number(verse.owner_user_id)!==recipient) return deny('membership_ended');
    }
  }
  if (event.event_type === 'verse_ownership_transfer_requested') {
    const transfer = await checked(db.from('verse_ownership_transfer_requests').select('recipient_user_id,from_owner_user_id,verse_ids,status')
      .eq('id', payload.transferRequestId || event.target_id).maybeSingle());
    if (!transfer || transfer.status!=='pending' || Number(transfer.recipient_user_id)!==recipient) return deny('transfer_unavailable');
    const verses = await checked(db.from('verses').select('verse_id,owner_user_id,status').in('verse_id', transfer.verse_ids));
    if (verses.length!==transfer.verse_ids.length || verses.some(row => row.status!=='active' || Number(row.owner_user_id)!==Number(transfer.from_owner_user_id))) return deny('transfer_unavailable');
  }
  if (event.event_type === 'group_ownership_transferred') {
    const seat = await checked(db.from('main_message_participants').select('role,closed_at').eq('thread_id',nav.threadId).eq('user_id',recipient).maybeSingle());
    if (!seat || seat.role!=='owner' || seat.closed_at) return deny('ownership_ended');
  }
  const postId = event.event_type === 'moderation_notice' ? null : id(nav.postId || (['post','tweet','main_post'].includes(event.target_type) ? event.target_id : null));
  if (postId && nav.commentId) {
    const comment = await checked(db.from('rora_comments').select('id').eq('id',nav.commentId).eq('post_id',postId).maybeSingle());
    if (!comment || !await subjectVisible('comment',nav.commentId,db,now)) return deny('comment_unavailable');
  }
  if (postId) {
    const post = await checked(db.from('rora_posts').select('*').eq('id',postId).maybeSingle());
    if (!post || !await subjectVisible('post',postId,db,now) || !await accountEligible(post.user_id,db,now)
      || !await relationAllows(recipient,Number(post.user_id),db)) return deny('post_unavailable');
    if (post.verse_type == null) {
      if (!canReadMainPost(post, await mainPostAudience(recipient,db))) return deny('post_unavailable');
    } else {
      const member = post.verse_id && await checked(db.from('verse_memberships').select('id').eq('verse_id',post.verse_id).eq('user_id',recipient).eq('status','active').maybeSingle());
      if (!member) return deny('membership_ended');
    }
  }
  return { ok: true };
}
