// Canonical Channel Hub presence/message lane keys.
//
// Presence storage predates relational room/channel columns, so every writer
// and reader must share this exact collision-resistant key builder. Keep this
// module pure: it is also used by aggregate read-model parity tests.

export function scopeChatChannelKey({ verseId, channelKey, isPredefined }) {
  const raw = String(channelKey || "").trim();
  const isUserCreatedVerse = isPredefined === false;
  if (isUserCreatedVerse && verseId != null) {
    const unscoped = /^\d+:/.test(raw) ? raw.slice(raw.indexOf(":") + 1) : raw;
    return `${verseId}:${unscoped}`;
  }
  // Canonical self-Verse keys begin with their numeric Verse id. A legacy or
  // predefined caller cannot forge that shape and collide with canonical rows.
  return /^\d+:/.test(raw) ? `legacy:${raw}` : raw;
}

export function canonicalChatChannelKey({ verseId, room, channel }) {
  const roomKey = String(room?.name || room?.id || "room").trim().toLowerCase();
  if (!channel) {
    return scopeChatChannelKey({ verseId, channelKey: roomKey, isPredefined: false });
  }
  const channelKey = `${roomKey}:${String(channel.slug || channel.id).trim().toLowerCase()}`;
  return scopeChatChannelKey({ verseId, channelKey, isPredefined: false });
}
