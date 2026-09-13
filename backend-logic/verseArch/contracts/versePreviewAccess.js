// Creation promises: public = listed; unlisted = link-readable;
// invite_only/private = current members/owner or a valid, Verse-scoped invite.
// Bearer invites created by the existing share-link feature authorize only the
// admission card, never member counts, author profiles or recipe internals.
export function inviteAllowsPreview(invite, verse, userId, now = Date.now()) {
  return Boolean(invite && verse && Number(invite.verse_id) === Number(verse.verse_id)
    && !invite.revoked_at && Number.isFinite(Date.parse(invite.expires_at))
    && Date.parse(invite.expires_at) > now
    && (invite.max_uses == null || Number(invite.use_count) < Number(invite.max_uses))
    && (invite.recipient_user_id == null || Number(invite.recipient_user_id) === Number(userId)));
}
export async function versePreviewAccess({ verse, userId, invite, membership, now }) {
  if (!verse || !['active', 'dormant'].includes(verse.status)) return 'denied';
  if (Number(userId) > 0 && (Number(verse.owner_user_id) === Number(userId)
    || await membership(verse.verse_id, userId))) return 'full';
  if (verse.status === 'dormant') return 'denied';
  if (['public', 'unlisted'].includes(verse.visibility)) return 'full';
  return inviteAllowsPreview(invite, verse, userId, now) ? 'invitation' : 'denied';
}
export function invitationPreview(verse, userId = null) {
  return {
    verse: { verse_id: verse.verse_id, slug: verse.slug,
      name: verse.compiled_payload?.name || verse.slug, template_key: verse.template_key,
      visibility: verse.visibility, status: verse.status, is_predefined: verse.is_predefined === true },
    showcase: { title: verse.compiled_payload?.name || verse.slug },
    viewer: { authenticated: Number(userId) > 0, isMember: false, isOwner: false, cta: 'invite_required' },
  };
}
export function privatePreviewCache(res) {
  res.set('Cache-Control', 'private, no-store');
  res.set('CDN-Cache-Control', 'no-store');
  res.set('Surrogate-Control', 'no-store');
  res.vary('Cookie');
  res.vary('X-Verse-Invite');
}
