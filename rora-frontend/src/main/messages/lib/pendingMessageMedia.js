import { messageMedia } from './messageNormalize.js';

// Local outgoing previews are not canonical media locators. Only the local
// pending row may use a blob URL; all remote URLs keep the normal URL policy.
export function lookIntoDisplayMedia(message) {
  if (!message?.pending) return messageMedia(message, 'lookInto');
  return (Array.isArray(message.attachments) ? message.attachments : []).map(item => {
    const normal = messageMedia({ attachments: [item] }, 'lookInto')[0];
    const local = typeof item?.url === 'string' && item.url.startsWith('blob:');
    return { ...(normal || {}), name: String(item?.name || 'Attachment'), type: String(item?.type || ''),
      ...(local ? { url: item.url } : {}) };
  });
}
