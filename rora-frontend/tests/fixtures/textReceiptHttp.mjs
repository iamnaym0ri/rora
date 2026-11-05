import samples from '../../../backend-logic/tests/fixtures/textPostReceipt225.json';
export const fixture = { calls: [], status: 'unknown', hold: false, finish: null };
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
    throw Error('Fixture lost response');
  },
  async get(url, config) {
    if (!url.startsWith('/verses/aesthetic/posts/operations/')) throw Error('Unexpected GET');
    fixture.calls.push({ method: 'GET', url, params: config.params });
    const name = fixture.status, id = url.split('/').pop();
    if (fixture.hold) await new Promise(resolve => { fixture.finish = resolve; });
    return reply(name, id);
  },
};
