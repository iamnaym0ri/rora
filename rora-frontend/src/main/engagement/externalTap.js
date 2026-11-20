const channels = { copy: 'copy_link', share: 'share_to', instagram: 'instagram', tiktok: 'tiktok', x: 'x', discord: 'discord' };
// Count the user's tap once. A native fallback/completion is not a second tap.
export async function recordExternalVerseTap(client, verseId, action) {
  if (!/^[1-9]\d*$/.test(String(verseId)) || !channels[action]) return;
  return client.post('/rora/main/feed/share/external', { contentId: String(verseId), contentType: 'verse', channel: channels[action] });
}

// Release 2.2.19n (owner, 20 Nov: N3, "i copied link and some didnt increase"): Copy link and every outside share of a
// Verse post count as its share, as a whole-Verse share already did. The server's route takes 'verse-post' (the feed's
// "verse_post" and the in-Verse "post" both name a Verse post), and answers the fresh `shareCount` (2.2.19n S7).
export async function recordExternalPostTap(client, postId, action) {
  if (!/^[1-9]\d*$/.test(String(postId)) || !channels[action]) return null;
  return client.post('/rora/main/feed/share/external', { contentId: String(postId), contentType: 'verse-post', channel: channels[action] });
}
