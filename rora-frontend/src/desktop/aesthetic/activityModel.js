const record = value => {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value === 'string') { try { return record(JSON.parse(value)); } catch { /* old JSON column */ } }
  return {};
};

export function activityId(...values) {
  for (const value of values) {
    if (typeof value !== 'string' && typeof value !== 'number') continue;
    const id = String(value).trim();
    if (id && !['null', 'undefined', 'NaN', '0'].includes(id)) return id;
  }
  return null;
}

export function actorId(actor = {}) {
  return activityId(actor.subAccId, actor.sub_acc_id, actor.subaccountId, actor.sub_account_id, actor.subaccount_id, actor.id);
}

export function activityActors(item) {
  const p = record(item?.payload);
  const actors = Array.isArray(p.actors) ? p.actors.filter(a => a && typeof a === 'object') : [];
  if (actors.length) return actors;
  const actor = p.actor || p.user || item?.actor;
  if (actor && typeof actor === 'object') return [actor];
  const id = activityId(item?.actor_sub_acc_id, p.actorSubAccId);
  return id ? [{ subAccId: id }] : [];
}

export function actorName(actor = {}) {
  const profile = record(actor.profiledata || actor.profileData || actor.profile);
  return actor.displayName || actor.name || profile.displayName || profile.name || actor.username || profile.username || 'Someone';
}

export function actorAvatar(actor = {}) {
  for (const source of [actor, record(actor.profiledata || actor.profileData || actor.profile)]) {
    for (const key of ['pfp', 'avatar', 'avatarUrl', 'avatar_url', 'profile_picture', 'profilePicture', 'profilePic', 'pfp_url', 'photo']) {
      const value = source[key];
      const url = typeof value === 'string' ? value : value?.url || value?.src || value?.publicUrl;
      if (typeof url === 'string' && url.trim() && !['null', 'undefined'].includes(url.trim())) return url.trim();
    }
  }
  return '';
}

export function avatarUrl(source, base) {
  if (!source) return '';
  if (/^(https?:\/\/|blob:|data:image\/)/i.test(source)) return source;
  if (/^[a-z][\w+.-]*:/i.test(source)) return '';
  if (source.startsWith('/brand/')) return source;
  try { return new URL(source.startsWith('//') ? source : `/${source.replace(/^\/+/, '')}`, base).href; }
  catch { return ''; }
}

const aliases = { like: 'like_post', comment: 'comment_post', follow_user: 'follow', save: 'board_save', save_post: 'board_save', reply: 'comment_reply' };
export function activityType(item) {
  const type = String(item?.activity_type || item?.type || '').toLowerCase();
  return aliases[type] || type;
}

export function normalizeActivity(item) {
  return { ...item, payload: record(item?.payload), activity_type: activityType(item) };
}

// Navigation only: preserve opaque IDs, and never interpret a board/thread ID
// as a post or a notification's own ID as its destination.
export function activityDestination(item, scope) {
  const p = record(item?.payload), embedded = record(p.intent), target = record(embedded.payload);
  const type = activityType(item), objectType = String(item?.object_type || '').toLowerCase();
  const intent = (name, payload) => ({ type: name, from: 'DesktopActivity', payload: { ...payload, ...scope } });
  const postId = activityId(target.postId, target.itemId, p.postId, p.post_id, p.targetPostId, p.target_post_id, p.objectPostId, p.post?.id, objectType === 'post' && item.object_id);
  const subAccId = activityId(target.subAccId, target.sub_acc_id, p.subAccId, p.sub_acc_id, p.subaccountId, p.requesterSubAccId, actorId(activityActors(item)[0]), item?.actor_sub_acc_id, objectType === 'sub_account' && item.object_id);
  const threadId = activityId(target.threadId, target.thread_id, p.threadId, p.thread_id, p.thread?.id, objectType === 'dm_thread' && item.object_id);
  const boardId = activityId(target.boardId, p.boardId, p.board_id, p.board?.id, objectType === 'board' && item.object_id);
  const comments = ['comment_post', 'comment_reply', 'reply_comment', 'mention', 'mention_post'].includes(type) || embedded.type === 'OPEN_COMMENTS';

  if (['follow', 'follow_request', 'follow_request_result'].includes(type)) {
    return subAccId ? intent('OPEN_USER_OVERLAY', { subAccId }) : null;
  }
  if (type === 'dm_message' || ['OPEN_DM_THREAD', 'OPEN_THREAD'].includes(embedded.type)) {
    return threadId ? intent('OPEN_DM_THREAD', { threadId, label: target.label || p.thread?.name || actorName(activityActors(item)[0]) }) : null;
  }
  if (postId && (['like_post', 'board_save'].includes(type) || comments || ['OPEN_POST_FOCUS', 'OPEN_POST', 'OPEN_COMMENTS'].includes(embedded.type))) {
    return intent('OPEN_POST_FOCUS', { postId, initialLeftView: comments ? 'comments' : type === 'board_save' ? 'saves' : 'stats' });
  }
  if (boardId && (objectType === 'board' || type === 'board_save' || ['OPEN_BOARD', 'OPEN_AESTHETIC_TABLET_VIEW_BOARD'].includes(embedded.type))) {
    return intent('DESKTOP_ACTIVITY_BOARD', { boardId });
  }
  if (subAccId && ['OPEN_USER_OVERLAY', 'OPEN_PROFILE', 'OPEN_PROFILE_EXPANDED'].includes(embedded.type)) {
    return intent('OPEN_USER_OVERLAY', { subAccId });
  }
  if (['OPEN_CHAT_ROOM', 'ENTER_CHAT_ROOM'].includes(embedded.type)) {
    const roomId = activityId(target.roomId, p.roomId, objectType === 'room' && item.object_id);
    const roomKey = activityId(target.roomKey, p.roomKey);
    return roomId || roomKey ? intent('ENTER_CHAT_ROOM', { roomId, roomKey, roomLabel: target.roomLabel }) : null;
  }
  if (embedded.type === 'OPEN_AESTHETIC_TRACKER') return intent(embedded.type, { subAccId });
  return null;
}
