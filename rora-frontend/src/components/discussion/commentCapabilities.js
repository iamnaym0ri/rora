export function commentCapabilities(resource, response) {
  if (resource.recipeKey === 'profile_verse') {
    const access = response?.commentAccess;
    return { canComment: access === 'read_write', canReply: access === 'read_write', commentAccess: access || 'counts_only' };
  }
  return resource.native ? { canComment: response?.capabilities?.canComment === true, canReply: response?.capabilities?.canReply === true }
    : { canComment: true, canReply: true };
}
