// Release 2.2.19k (owner, 19 Nov: "Now as for the links, they need to change drastically because they are too long and
// ugly. I want to use a subdomain if possible and remove parts of the link to make it lean."):
//   post:    https://post.rorasocial.com/<post id>
//   Verse:   https://invite.rorasocial.com/<verse address>            (a public Verse)
//            https://invite.rorasocial.com/<10-char token>/<address>  (an invite-only Verse: the server's invite_url)
//   profile: https://profile.rorasocial.com/<username>
// The server serves these hosts (with link previews and app links); a bare host redirects to rorasocial.com, and the
// old long links (/s/verse-post/<id>, /s/verse/<id>, /s/profile/<username>, /join/<token>) keep working. When an
// identifier is missing, the old canonical form is returned so a share never breaks.
export const SHARE_HOSTS = Object.freeze({
  post: 'https://post.rorasocial.com',
  invite: 'https://invite.rorasocial.com',
  profile: 'https://profile.rorasocial.com',
});
const LEGACY_ORIGIN = 'https://rorasocial.com';

const clean = (value) => String(value ?? '').trim();

/** The short link for a post (a Verse post or work), by its content id. */
export function postShareUrl(id) {
  const value = clean(id);
  return value ? `${SHARE_HOSTS.post}/${encodeURIComponent(value)}` : null;
}

/** The short link for a public Verse, by its address (slug). Invite-only Verses use the server's token invite_url. */
export function verseShareUrl({ slug, verseId } = {}) {
  const address = clean(slug).replace(/^\/+/, '').replace(/^verse\//, '').toLowerCase();
  if (address) return `${SHARE_HOSTS.invite}/${encodeURIComponent(address)}`;
  const id = clean(verseId);
  return id ? `${LEGACY_ORIGIN}/s/verse/${encodeURIComponent(id)}` : null;
}

/** The short link for a profile, by username (without the @). */
export function profileShareUrl(username) {
  const name = clean(username).replace(/^@+/, '');
  return name ? `${SHARE_HOSTS.profile}/${encodeURIComponent(name)}` : null;
}
