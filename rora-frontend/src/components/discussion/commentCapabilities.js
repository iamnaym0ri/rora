export function commentCapabilities(resource, response) {
  if (resource.recipeKey === 'profile_verse') {
    const access = response?.commentAccess;
    return { canComment: access === 'read_write', canReply: access === 'read_write', commentAccess: access || 'counts_only' };
  }
  const capabilities = resource.native ? { canComment: response?.capabilities?.canComment === true, canReply: response?.capabilities?.canReply === true }
    : { canComment: response?.canComment !== false, canReply: response?.canComment !== false };
  // Missing fields on an older API or a Main-native post retain B5 behaviour.
  // A native capability denial alone is not proof of a mute.
  const mutedUntil = resource.native ? response?.capabilities?.mutedUntil : response?.mutedUntil;
  if (!capabilities.canComment && mutedUntil) return { ...capabilities, muted: true, mutedUntil };
  return capabilities;
}

export function commentMuteFailure(failure) {
  if (failure?.response?.status !== 403 || failure.response.data?.code !== 'comment_muted') return null;
  return { canComment: false, canReply: false, muted: true, mutedUntil: failure.response.data?.details?.mutedUntil || null };
}

export function commentMuteNotice(until) {
  const date = until && new Date(until);
  return date && Number.isFinite(date.getTime())
    ? `Muted in this Verse until ${date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}.`
    : 'Muted in this Verse for now.';
}
