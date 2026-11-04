// Defaults are established by migration37, never guessed from an unavailable read.
export function contentPolicyCapabilities(verse, userId) {
  const revision = Number(verse?.content_policy_revision);
  const known = typeof verse?.allow_image_save === 'boolean'
    && verse?.content_policy_revision != null && Number.isSafeInteger(revision) && revision >= 0;
  return {
    allowImageSave: known && verse.allow_image_save,
    canManageContentPolicy: known && Number(userId) > 0 && Number(verse.owner_user_id) === Number(userId),
  };
}
