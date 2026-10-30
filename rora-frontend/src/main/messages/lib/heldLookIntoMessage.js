import { heldTextItems, heldTextReceipt } from '../../../platform/heldText.js';
import { textScreeningOutcome } from '../../../platform/textScreeningOutcome.js';

const compact = value => Object.fromEntries(Object.entries(value).filter(([, item]) => item != null && item !== '').map(([key, item]) => [key, String(item)]));
const channel = target => target?.surfaceKind === 'channel';
// Look Into creates use verseKey; native edits use verseType. Read the common
// context, then check both wire shapes locally, including the Verse instance.
export function lookIntoHeldScope(target) {
  if (!target?.verseKey || !target.threadId || target.surfaceKind === 'work_discussion') return null;
  const context = compact({ verseId: target.verseId, ...(channel(target)
    ? { roomId: target.roomId, channelId: target.channelId } : { threadId: target.threadId }) });
  if (channel(target) && (!context.verseId || !context.roomId || !context.channelId)) return null;
  return { surface: channel(target) ? 'verse_chat' : 'verse_dm',
    target: { type: channel(target) ? 'verse_channel' : 'verse_dm_thread', id: String(channel(target) ? target.channelId : target.threadId) }, context };
}
function receiptScope(target, messageId) {
  const scope = lookIntoHeldScope(target);
  if (!scope) throw Error('The review target is unavailable. Your text is kept.');
  if (messageId == null) return { ...scope, context: { ...scope.context, ...(!channel(target) ? { verseKey: target.verseKey } : {}) } };
  return { ...scope, target: { type: channel(target) ? 'verse_chat_message' : 'verse_dm_message', id: String(messageId) },
    context: { ...scope.context, verseType: target.verseKey, messageId: String(messageId), ...(channel(target) && target.channelKey ? { channelKey: target.channelKey } : {}) } };
}
export function lookIntoHeldReceipt(response, target, { text, messageId = null, hasAttachments = false, replyToMessageId = null } = {}) {
  if (response?.data?.code !== 'content_held') {
    if (response?.status === 202 || response?.data?.held === true || response?.data?.code === 'held_text_released') throw Error('The review receipt could not be matched. Your text is kept.');
    return null;
  }
  if (hasAttachments) throw Error('The review receipt could not be matched. Your text and attachments are kept.');
  const scope = receiptScope(target, messageId);
  if (replyToMessageId) scope.context.replyToMessageId = String(replyToMessageId);
  return heldTextReceipt(response, scope, { text, kind: messageId == null ? 'create' : 'edit' });
}
export function lookIntoHeldItems(data, target) {
  const scope = lookIntoHeldScope(target);
  if (!scope || data?.ok !== true || !Array.isArray(data.items)) throw Error('Review status is unavailable.');
  const items = data.items.filter(item => {
    if (item?.surface !== scope.surface || !Object.entries(scope.context).every(([key, value]) => item.context?.[key] === value)) return false;
    // A missing instance is not permission to display another instance's text.
    if (!scope.context.verseId && item.context?.verseId != null) return false;
    const keys = [item.context?.verseKey, item.context?.verseType].filter(value => value != null);
    if (keys.some(value => value !== target.verseKey) || (!keys.length && !channel(target))) return false;
    if (item.kind === 'edit') return item.target?.id === item.context?.messageId && item.target?.type === (channel(target) ? 'verse_chat_message' : 'verse_dm_message');
    return item.target?.type === scope.target.type && item.target?.id === scope.target.id;
  });
  if (new Set(items.map(item => item.heldId)).size !== items.length) throw Error('Review status is unavailable.');
  return items.flatMap(item => heldTextItems({ ok: true, items: [item] }, { ...scope, target: item.target, context: item.context }));
}
export function lookIntoScreeningOutcome(error) {
  // Channel Hub's transport has already checked the exact HTTP status/code.
  return textScreeningOutcome(error) || (error?.code === 'reliable_send_transport_error' && !error.ambiguous
    ? textScreeningOutcome({ response: { status: error.status, data: { code: error.category } } }) : null);
}
