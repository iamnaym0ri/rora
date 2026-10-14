import test from 'node:test';
import assert from 'node:assert/strict';
import { createServiceNoticeStore } from '../serviceNoticeStore.js';
import { classifyServiceError } from '../serviceError.js';

const response = status => classifyServiceError({ response: { status, data: {} } });
const outage = (s, options) => { const t = s.begin(options); s.fail(t, response(503)); return t; };

test('a terminal response cannot retire a newer outage or an unrelated query', () => {
  const s = createServiceNoticeStore();
  const older = s.begin({ path: '/feed' }); outage(s, { path: '/feed' });
  s.fail(older, response(403)); assert.equal(s.getSnapshot().failures.length, 1);
  s.fail(s.begin({ path: '/feed', query: 'different' }), response(422));
  assert.equal(s.getSnapshot().failures.length, 1);
});
test('cancel/no-response/timeout do not count as a definitive refusal', () => {
  const s = createServiceNoticeStore(); s.registerRead('/feed', () => {});
  outage(s, { path: '/feed' });
  for (const code of ['ERR_CANCELED', 'ERR_NETWORK', 'ECONNABORTED']) {
    s.fail(s.begin({ path: '/feed' }), classifyServiceError({ code }));
    assert.equal(s.getSnapshot().failures.length, 1);
  }
  s.fail(s.begin({ path: '/feed' }), response(408));
  assert.equal(s.getSnapshot().failures[0].details.code, 'request_timeout');
});
test('terminal GET/HEAD/OPTIONS settles only its own notice, never action evidence', () => {
  for (const method of ['get', 'head', 'options']) {
    const s = createServiceNoticeStore(); outage(s, { path: '/same', method: 'post', operationKey: 'pending' });
    outage(s, { path: '/same', method });
    s.fail(s.begin({ path: '/same', method }), response(401));
    assert.equal(s.getSnapshot().failures.length, 1);
    assert.equal(s.getSnapshot().failures[0].ticket.operationKey, 'pending');
    s.fail(s.begin({ path: '/same', method: 'post', operationKey: 'pending' }), response(403));
    assert.equal(s.getSnapshot().failures.length, 1);
  }
});
test('unmounted/replaced owners and prior sessions cannot settle the current outage', () => {
  const s = createServiceNoticeStore(), off = s.registerRead('/feed', () => {});
  const oldOwner = s.begin({ path: '/feed' }); off(); s.registerRead('/feed', () => {});
  outage(s, { path: '/feed' }); s.fail(oldOwner, response(429));
  assert.equal(s.getSnapshot().failures.length, 1);
  const oldSession = s.begin({ path: '/feed' }); s.reset(); outage(s, { path: '/feed' });
  s.fail(oldSession, response(403)); assert.equal(s.getSnapshot().failures.length, 1);
});
