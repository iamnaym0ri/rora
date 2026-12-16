// #3012: a failed CDN purge says why, with a bounded vocabulary only (HTTP status, at most five of Cloudflare's numeric
// codes, one transport word). The log lines go through the REAL logger and its privacy filter, so this proves both that
// the reason survives the filter and that no token, zone id, URL, prefix, provider message or exception text gets out.
import { Writable } from 'node:stream';
import { beforeEach, expect, test, vi } from 'vitest';

const sink = vi.hoisted(() => ({ text: '' }));
vi.mock('../shared/logger.js', async (importOriginal) => {
  const { createLogger } = await importOriginal();
  const destination = new Writable({ write(chunk, _enc, done) { sink.text += chunk; done(); } });
  return { logger: createLogger({ destination, pretty: false, tracker: null }) };
});
const { purgeMediaReferences, PURGE_OUTCOME, resetCdnPurgeWarnings } = await import('../mediaArch/cdnPurge.js');

const TOKEN = 'fake-purge-token-value-123', ZONE = 'd1343ab529fc97ee0f1281eca178a637', MESSAGE = 'fake provider message';
const env = { CLOUDFLARE_PURGE_TOKEN: TOKEN, CLOUDFLARE_ZONE_ID: ZONE };
const answer = (status, body) => async () => new Response(typeof body === 'string' ? body : JSON.stringify(body),
  { status, headers: { 'content-type': 'application/json' } });
const refused = (status, ...codes) => answer(status, { success: false, messages: [{ message: MESSAGE }],
  errors: codes.map((code) => ({ code, message: `${MESSAGE} ${TOKEN} https://api.cloudflare.com/${ZONE}` })) });
const purge = async (fetchImpl) => {
  const result = await purgeMediaReferences([], { entireNamespace: true, context: 'mediaInvalidation', env, fetchImpl });
  const lines = sink.text.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  return { result, line: lines.at(-1), lines: lines.length };
};

beforeEach(() => { sink.text = ''; resetCdnPurgeWarnings(); process.env.RORA_PUBLIC_MEDIA_ORIGIN = 'https://api.rorasocial.com'; });

const withCause = (message, cause) => Object.assign(new TypeError(message), { cause });
const CASES = [
  ['200 with success false', refused(200, 1134), { httpStatus: 200, providerCodes: [1134], transport: null }],
  ['401', refused(401, 10000), { httpStatus: 401, providerCodes: [10000], transport: null }],
  ['403', refused(403, 9109), { httpStatus: 403, providerCodes: [9109], transport: null }],
  ['429', refused(429, 10429), { httpStatus: 429, providerCodes: [10429], transport: null }],
  ['a timeout', async () => { throw new DOMException(`${MESSAGE} ${TOKEN}`, 'TimeoutError'); }, { httpStatus: null, providerCodes: [], transport: 'timeout' }],
  ['a connect timeout', async () => { throw withCause(MESSAGE, { code: 'UND_ERR_CONNECT_TIMEOUT' }); }, { httpStatus: null, providerCodes: [], transport: 'timeout' }],
  ['a timeout while reading the body', async () => ({ ok: true, status: 200, json: async () => { throw new DOMException(MESSAGE, 'TimeoutError'); } }), { httpStatus: 200, providerCodes: [], transport: 'timeout' }],
  ['a DNS failure', async () => { throw withCause(`${MESSAGE} ${TOKEN}`, { code: 'ENOTFOUND' }); }, { httpStatus: null, providerCodes: [], transport: 'dns' }],
  ['a refused connection', async () => { throw withCause(`${MESSAGE} ${TOKEN}`, { code: 'ECONNREFUSED' }); }, { httpStatus: null, providerCodes: [], transport: 'network' }],
  ['non-JSON with a 200', answer(200, `<html>${MESSAGE} ${TOKEN}</html>`), { httpStatus: 200, providerCodes: [], transport: 'bad_json' }],
  ['non-JSON with a 502', answer(502, `<html>${MESSAGE}</html>`), { httpStatus: 502, providerCodes: [], transport: 'bad_json' }],
];
test.each(CASES)('%s: fails with its bounded reason, in the answer and in the log', async (_name, fetchImpl, reason) => {
  const { result, line, lines } = await purge(fetchImpl);
  expect(result).toEqual({ outcome: PURGE_OUTCOME.FAILED, code: 'purge_failed', prefixCount: 1, ...reason });
  expect(lines).toBe(1);
  expect(line).toMatchObject({ level: 'error', msg: 'CDN purge will retry', context: 'mediaInvalidation', prefixCount: 1, code: 'purge_failed', ...reason });
  expect(Object.keys(line).sort()).toEqual(['code', 'context', 'httpStatus', 'level', 'msg', 'prefixCount', 'providerCodes', 'service', 'time', 'transport']);
  for (const text of [sink.text, JSON.stringify(result)]) {
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain(ZONE);
    expect(text).not.toContain(MESSAGE);
    expect(text).not.toMatch(/https?:|cloudflare|rorasocial|\/media\//i);
  }
});

test('only integers count as codes: at most five, no repeats, the error chain included', async () => {
  const { result } = await purge(answer(400, { success: false, errors: [
    { code: 6003, message: MESSAGE, error_chain: [{ code: 6111, message: TOKEN }] }, { code: TOKEN }, { code: '1012' }, { code: 1.5 }, null,
    { code: 1 }] }));
  expect(result.providerCodes).toEqual([6003, 6111]);
  sink.text = '';
  expect((await purge(refused(400, 1, 2, 2, 3, 4, 5, 6, 7))).result.providerCodes).toEqual([1, 2, 3, 4]);
  sink.text = '';
  for (const errors of [undefined, null, TOKEN, { code: 1 }]) expect((await purge(answer(400, { success: false, errors }))).result.providerCodes).toEqual([]);
  expect(sink.text).not.toContain(TOKEN);
});

test('an accepted purge is unchanged: no reason fields in the answer or the log', async () => {
  const { result, line } = await purge(answer(200, { success: true, errors: [] }));
  expect(result).toEqual({ outcome: PURGE_OUTCOME.ACCEPTED, prefixCount: 1 });
  expect(line).toMatchObject({ level: 'info', msg: 'CDN purge request accepted', prefixCount: 1 });
  expect(line).not.toHaveProperty('httpStatus');
});
