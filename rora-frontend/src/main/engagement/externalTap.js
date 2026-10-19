const channels = { copy: 'copy_link', share: 'share_to', instagram: 'instagram', tiktok: 'tiktok', x: 'x', discord: 'discord' };
// Count the user's tap once. A native fallback/completion is not a second tap.
export async function recordExternalVerseTap(client, verseId, action) {
  if (!/^[1-9]\d*$/.test(String(verseId)) || !channels[action]) return;
  return client.post('/rora/main/feed/share/external', { contentId: String(verseId), contentType: 'verse', channel: channels[action] });
}
