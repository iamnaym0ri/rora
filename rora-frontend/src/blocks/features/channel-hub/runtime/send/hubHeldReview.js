import { heldTextReceipt, heldTextItems } from '../../../../../platform/heldText.js';

// held-text-2026-10-30.6. Channel numbers alone are not global identities.
export function hubReviewScope(target) {
  return {
    surface: 'verse_chat', target: { type: 'verse_channel', id: String(target.channelId) },
    context: Object.fromEntries(['verseId', 'roomId', 'channelId'].map(key => [key, String(target[key])])),
  };
}
export const hubReviewOperation = action => ({ scope: `channel_hub:${action.target.verseId}`, id: action.actionKey });
export function hubReviewReceipt(response, action) {
  const scope = hubReviewScope(action.target);
  if (action.replyToMessageId) scope.context.replyToMessageId = action.replyToMessageId;
  const item = heldTextReceipt(response, scope, { text: action.body });
  const operation = hubReviewOperation(action);
  if (!item || item.operation?.scope !== operation.scope || item.operation?.id !== operation.id || item.kind !== 'create') {
    throw Error('The review receipt could not be matched.');
  }
  return item;
}
export function hubReviewItems(data, target) {
  const items = heldTextItems(data, hubReviewScope(target));
  if (items.some(item => item.kind !== 'create' || (item.operation && item.operation.scope !== `channel_hub:${target.verseId}`))) {
    throw Error('The channel review could not be matched.');
  }
  return items;
}
