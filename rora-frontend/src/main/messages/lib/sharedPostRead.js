export function sharedPostReadPath(shared) {
  const id = value => /^[1-9][0-9]{0,18}$/.test(String(value || ''));
  if (!id(shared.contentId)) throw Error('Invalid post');
  if (shared.threadId != null || shared.messageId != null) {
    if (!id(shared.threadId) || !id(shared.messageId)) throw Error('Invalid shared message');
    return `/rora/main/messages/threads/${shared.threadId}/messages/${shared.messageId}/shared-post`;
  }
  return `/rora/main/feed/posts/${shared.contentId}/packet`;
}

export function validateSharedPostRead(data, contentId) {
  if (!['member', 'joinable'].includes(data?.access)) throw Error('Invalid post response');
  if (data.packet && String(data.packet.content?.contentId) !== String(contentId)) throw Error('Mismatched post');
  if (data.access === 'member' && !data.packet) throw Error('Missing post');
  return data;
}
