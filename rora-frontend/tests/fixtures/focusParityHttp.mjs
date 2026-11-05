export const fixture = { calls: [], denied: false, other: false, deleted: false };
const reply = data => ({ status: 200, data });
export function fixturePost(id = 9001) {
  return { id, caption: '[sweep-test] local focus fixture', createdAt: '2026-11-05T12:00:00Z',
    subAccId: fixture.other ? 72 : 71, author: { id: fixture.other ? 72 : 71, subAccId: fixture.other ? 72 : 71, username: 'fixture', name: 'Fixture' },
    metrics: { likeCount: 1, commentCount: 0 }, media: fixture.media ? [{ type: 'image',
      url: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="300" height="450"%3E%3Crect width="300" height="450" fill="red"/%3E%3C/svg%3E' }] : [], visibility: 'public' };
}
const route = name => ({ id: 'fixture-grunge', layout: { type: window.focusLanding ? 'grid' : 'freeform' }, regions: { center: {}, ...(window.focusLanding ? { topbar: {} } : {}) },
  features: [...(window.focusLanding ? [{ type: 'focusFixtureProbe', region: 'topbar', props: { name: 'leading-panels' } }] : []),
    { type: 'focusFixtureProbe', region: 'center', props: { name } }] });
export default {
  async get(url, config = {}) {
    fixture.calls.push({ method: 'GET', url, params: config.params });
    if (url.startsWith('/verses/resolve/')) return reply({ verseId: 900010 });
    if (url === '/verses/feed/item') {
      if (fixture.denied) throw Object.assign(Error('Fixture forbidden'), { response: { status: 403, data: {} } });
      return reply({ post: fixturePost(config.params.postId), related: [] });
    }
    if (url.endsWith('/comments')) return reply({ comments: [] });
    if (url.endsWith('/posts')) return reply({ posts: [fixturePost()], hasMore: false });
    if (url.includes('/feed')) return reply({ items: [fixturePost()], posts: [fixturePost()] });
    if (url.includes('/subacc/')) return reply({ user: { id: 71, user_id: 900001, profiledata: { username: 'fixture' } }, me: { id: 71 } });
    return reply({});
  },
  async post(url, body, config = {}) {
    fixture.calls.push({ method: 'POST', url, body, params: config.params });
    if (url.startsWith('/verses/enter/')) {
      const predefined = body.verseName === 'aesthetics';
      return reply({ verse: { id: 900010, key: body.verseName, name: 'Fixture Verse', owner_user_id: 900002,
        routes: { feed: route('feed'), profile: route('profile') }, rooms: [] },
      manifest: { kind: predefined ? 'predefined' : 'self-verse', verseType: predefined ? 'aesthetics' : 'self_verse',
        recipe: { key: 'aesthetic_club' }, runtime: { defaultSurface: 'feed' } },
      subAcc: { id: 71, user_id: 900001, versetype: predefined ? 'aesthetics' : 'self_verse',
        membership: { role: 'member', status: 'active' }, profiledata: { username: 'fixture', name: 'Fixture' } } });
    }
    if (url.endsWith('/like')) return reply({ liked: true, likeCount: 2 });
    if (url.includes('/count')) return reply({});
    throw Error('Unexpected fixture POST ' + url);
  },
  async delete(url) {
    fixture.calls.push({ method: 'DELETE', url });
    if (!/\/posts\/9001$/.test(url)) throw Error('Unexpected fixture deletion');
    fixture.deleted = true; return reply({ ok: true });
  },
};
