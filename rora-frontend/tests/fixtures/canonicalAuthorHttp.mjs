export const fixture = { calls: [], finish: null, rows: [], account: 7, verseId: 138, persona: 71, verseType: 'self_verse' };
const reply = data => ({ status: 200, data });
const stages = new Map();
export default {
  async get(url, config = {}) {
    fixture.calls.push({ method: 'GET', url, params: config.params });
    if (url.includes('/operations/')) throw Object.assign(Error('Unsupported status'), { response: { status: 404, data: {} } });
    if (url.endsWith('/posts')) return reply({ posts: fixture.rows, total: fixture.rows.length, hasMore: false });
    if (url.includes('/subacc/')) return reply({ user: { id: fixture.persona, user_id: 7, profiledata: { displayName: 'Fixture', username: 'fixture' } }, me: { id: fixture.persona }, privacy: { canViewPrivateContent: true } });
    if (url.includes('/boards')) return reply({ boards: [] });
    return reply({});
  },
  async post(url, form, config = {}) {
    fixture.calls.push({ method: 'POST', url, fields: form instanceof FormData ? [...form.entries()] : form, params: config.params, id: config.headers?.['Idempotency-Key'] });
    if (url.includes('/uploads/')) {
      if (url.endsWith('/status')) return reply(stages.get(url.slice(0, -7)) || {contract:'composer-stage-2026-11-01.2',state:'absent'});
      const result = { contract: 'composer-stage-2026-11-01.2', state: 'stored',
        media: { slot: Number(url.split('/').at(-1)), source: JSON.parse(form.get('source')) },
        expiresAt: new Date(Date.now() + 3600000).toISOString() };
      stages.set(url, result); return reply(result);
    }
    if (url !== '/verses/aesthetic/posts/create') throw Error('Unexpected fixture POST');
    return new Promise((resolve, reject) => { fixture.finish = shape => {
      if (shape === 'unknown') { reject(Error('Lost response')); return; }
      if (shape === 'refused') { reject(Object.assign(Error('Definite refusal'), { response: { status: 422, data: { ok: false, code: 'content_refused' } } })); return; }
      const post = { id: 901, user_id: 7, verse_id: fixture.verseId, verse_type: fixture.verseType,
        verse_subaccount_id: fixture.persona, caption: JSON.parse(form.get('meta')).caption, media: [] };
      const body = { ok: true, postId: post.id, post };
      if (shape === 'typed') { body.committed = true; body.operation = { version: 'verse-text-post-2026-11-05.1', id: config.headers['Idempotency-Key'],
        state: 'committed', accountId: 7, personaId: fixture.persona, target: { kind: 'verse_post', verseType: fixture.verseType, verseId: fixture.verseId }, postId: 901, post, committed: true, canReplay: false }; }
      resolve(reply(body));
    }; });
  },
};
