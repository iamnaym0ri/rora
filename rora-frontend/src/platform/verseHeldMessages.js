import { heldTextItems, heldTextReceipt } from './heldText.js';

// held-text-2026-10-30.3: conversation identity and edited-message identity
// are distinct. Never locate a held submission by its text or a persona ID.
const id = value => value == null || value === '' ? null : String(value);
export function verseHeldScope({ kind, verseId, verseType, threadId, channelKey, roomId, channelId }) {
  const context = Object.fromEntries(Object.entries({
    verseId: id(verseId), verseType: id(verseType)?.trim().toLowerCase(),
    ...(kind === 'dm' ? { threadId: id(threadId) } : {
      channelKey: id(channelKey), roomId: Number.isFinite(roomId) ? id(roomId) : null, channelId: id(channelId),
    }),
  }).filter(([, value]) => value != null && value !== ''));
  const target = kind === 'dm' ? { type: 'verse_dm_thread', id: id(threadId) }
    : { type: 'verse_channel', id: id(channelId ?? channelKey) };
  if (!['dm', 'room'].includes(kind) || !target.id || (!context.verseId && !context.verseType)) return null;
  return { surface: kind === 'dm' ? 'verse_dm' : 'verse_chat', target, context };
}
const exactContext = (item, scope) => scope && Object.entries(scope.context).every(([key, value]) => item?.context?.[key] === value);
const editType = scope => scope.surface === 'verse_dm' ? 'verse_dm_message' : 'verse_chat_message';
const targetMatches = (item, scope) => item.kind === 'edit'
  ? item.target?.type === editType(scope) && typeof item.target.id === 'string' && item.target.id === item.context?.messageId
  : item.target?.type === scope.target.type && item.target.id === scope.target.id;

export function verseHeldItems(data, scope) {
  if (!scope || data?.ok !== true || !Array.isArray(data.items) || data.items.length > 50) throw Error('Review status is unavailable.');
  // The server currently supports surface/target filters, not a conversation
  // context filter. Read the caller's own surface, then fence every item here.
  const items = data.items.filter(item => item?.surface === scope.surface && exactContext(item, scope) && targetMatches(item, scope));
  if (new Set(items.map(item => item.heldId)).size !== items.length) throw Error('Review status is unavailable.');
  return items.flatMap(item => heldTextItems({ ok: true, items: [item] }, { surface: scope.surface, target: item.target })
    .map(valid => ({ ...valid, context: item.context })));
}

export function verseHeldReceipt(response, scope, { text, messageId = null, hasAttachments = false } = {}) {
  const data = response?.data;
  if (data?.code !== 'content_held') {
    if (response?.status === 202 || data?.held === true || data?.code === 'held_text_released') {
      throw Error('The review receipt could not be matched. Your saved text is kept.');
    }
    return null;
  }
  const kind = messageId == null ? 'create' : 'edit';
  const target = messageId == null ? scope?.target : { type: scope && editType(scope), id: String(messageId) };
  if (hasAttachments || !exactContext(data, scope) || (messageId != null && data.context?.messageId !== String(messageId))) {
    throw Error('The review receipt could not be matched. Your saved text is kept.');
  }
  return { ...heldTextReceipt(response, { surface: scope.surface, target }, { text, kind }), context: data.context };
}
