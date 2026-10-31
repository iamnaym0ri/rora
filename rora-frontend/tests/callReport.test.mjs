import test from 'node:test';
import assert from 'node:assert/strict';
import { callReportSubject } from '../src/main/messages/vc/lib/callReportSubject.js';
import { submitContentReport } from '../src/main/moderation/reportSubmission.js';

const main = { scope: 'main', sessionId: 901, viewerId: 999 };
const verse = { scope: 'verse', sessionId: '902', viewerId: 999, selfSubaccountId: 9001, verseKey: 'aesthetic_club' };
const peer = { identity: 'user:998', name: 'Fixture peer', sid: 'not-an-account' };
test('call reports use typed participant identities, not labels or profile IDs', () => {
  const subject = callReportSubject(peer, main, { 'user:998': { id: 777, displayName: 'Peer' } });
  assert.equal(subject.subjectType, 'user_profile'); assert.equal(subject.subjectId, '998');
  assert.equal(subject.callSessionId, '901'); assert.equal(subject.subaccountId, null);
  assert.equal(subject.displayName, 'Peer');
  const persona = callReportSubject({ ...peer, identity: 'sub:9002' }, verse);
  assert.equal(persona.subjectType, 'verse_profile'); assert.equal(persona.subjectId, '9002');
  assert.equal(persona.subaccountId, 9001); assert.equal(persona.verseType, 'aesthetic_club');
  assert.equal(persona.originArchitecture, 'verse'); assert.equal(persona.callSessionId, '902');
});
test('local, self, untyped, malformed and wrong-scope identities cannot become report subjects', () => {
  for (const identity of ['user:999', 'sub:998', '998', 'user:0', 'user:-1', 'user:1.5', 'user:0998', 'user:998:999', 'user:9007199254740992']) {
    assert.equal(callReportSubject({ ...peer, identity }, main), null, identity);
  }
  assert.equal(callReportSubject({ ...peer, isLocal: true }, main), null);
  assert.equal(callReportSubject({ identity: 'sub:9001' }, verse), null);
  for (const sessionId of [null, '', 'uuid', 0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(callReportSubject(peer, { ...main, sessionId }), null);
  }
  assert.equal(callReportSubject(peer, { ...main, viewerId: null }), null);
  assert.equal(callReportSubject(peer, { ...main, scope: 'unknown' }), null);
  assert.equal(callReportSubject({ identity: 'sub:9002' }, { ...verse, verseKey: null }), null);
  assert.equal(callReportSubject({ identity: 'sub:9002' }, { ...verse, selfSubaccountId: null }), null);
});
test('every confirmed receipt is final regardless of optional call-context enrichment', async () => {
  for (const callContext of ['attached', 'not_attached', 'unavailable', undefined, 'future']) {
    const calls = [];
    const client = { post: async (...args) => { calls.push(args); return { status: 201, data: { reportId: 301, status: 'open', callContext } }; } };
    assert.deepEqual(await submitContentReport(client, callReportSubject(peer, main), 'spam', ''), { action: 'reported', reportId: 301 });
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], ['/rora/main/moderation/report', { subject_type: 'user_profile', subject_id: '998', origin_architecture: 'main',
      verse_type: null, subaccount_id: null, call_session_id: '901', reason_code: 'spam', details: null }]);
  }
});
test('malformed optional call reference refuses before POST; ordinary report body is unchanged', async () => {
  const sent = []; const client = { post: async (_url, body) => { sent.push(body); return { status: 201, data: { reportId: 1, status: 'open' } }; } };
  for (const callSessionId of ['', 'uuid', '1.5', -1, 0, {}, true]) {
    await assert.rejects(submitContentReport(client, { subjectType: 'user_profile', subjectId: '998', callSessionId }, 'spam', ''));
  }
  assert.equal(sent.length, 0);
  await submitContentReport(client, { subjectType: 'user_profile', subjectId: '998' }, 'spam', '');
  assert.equal(Object.hasOwn(sent[0], 'call_session_id'), false);
});
