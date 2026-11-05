import samples from '../../../backend-logic/tests/fixtures/textPostReceipt225.json';
export const fixture = { calls: [], status: 'unknown', hold: false, finish: null, create: 'lost', finishCreate: null };
function reply(name, id) {
  const result = structuredClone(samples[name]);
  if (result.body.operation) result.body.operation.id = id;
  const response = { status: result.status, data: result.body };
  if (result.status >= 400) throw Object.assign(Error('Fixture response'), { response });
  return response;
}
export default {
  async post(url, form, config) {
    if (url !== '/verses/aesthetic/posts/create') throw Error('Unexpected POST');
    fixture.calls.push({ method: 'POST', url, id: config.headers['Idempotency-Key'], fields: [...form.entries()] });
    if (fixture.create === 'hold') return new Promise((resolve, reject) => { fixture.finishCreate = outcome => {
      if (outcome === 'lost') { reject(Error('Fixture lost response')); return; }
      if (outcome === 'legacy') { resolve({ status: 200, data: { ok: true, postId: 901, post: { id: 901,
        user_id: 7, verse_id: 1, verse_subaccount_id: 10, verse_type: 'aesthetics', caption: 'original', media: [] } } }); return; }
      try { resolve(reply(outcome, config.headers['Idempotency-Key'])); } catch (e) { reject(e); }
    }; });
    throw Error('Fixture lost response');
  },
  async get(url, config) {
    if (!url.startsWith('/verses/aesthetic/posts/operations/')) throw Error('Unexpected GET');
    fixture.calls.push({ method: 'GET', url, params: config.params });
    const name = fixture.status, id = url.split('/').pop();
    if (fixture.hold) await new Promise(resolve => { fixture.finish = resolve; });
    if (name === 'unsupported') throw Object.assign(Error('Missing old route'), { response: { status: 404, data: {} } });
    return reply(name, id);
  },
};
