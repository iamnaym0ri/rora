import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { REPORT_REASONS, REPORT_REASON_CODES, REPORT_SUBJECT_TYPES } from './reportCatalog.js';
import { postReportSubject, commentReportSubject, submitContentReport, reportFailureMessage } from './reportSubmission.js';

const packet = { packetId: 'packet-999', verse: { verseId: 218, verseKey: 'self', recipeKey: 'reader' },
  content: { contentId: 319, subaccountId: 777 }, meta: { authorUserId: 28 } };
test('work report uses canonical post ID and never the author persona as reporter', () => {
  const subject = postReportSubject(packet, 30);
  assert.equal(subject.subjectType, 'post'); assert.equal(subject.subjectId, '319');
  assert.equal(subject.originArchitecture, 'verse'); assert.equal(subject.verseType, 'self');
  assert.equal(subject.subaccountId, undefined);
  assert.equal(postReportSubject(packet, 28), null);
  for (const id of [undefined, 'packet-319', -2, 0, 1.5]) assert.equal(postReportSubject({ ...packet, content: { contentId: id } }, 30), null);
});
test('native discussion rows are comments, never chat messages or works', () => {
  assert.deepEqual(commentReportSubject({ id: 91, author: { subaccountId: 315, displayName: 'Native' } }, { verseOwned: true, verseType: 'self' }),
    { subjectType: 'comment', subjectId: '91', originArchitecture: 'verse', verseType: 'self', userId: null, displayName: 'Native' });
  for (const extra of [{ pending: true }, { canManage: true }, { userId: 30 }]) assert.equal(commentReportSubject({ id: 91, ...extra }, { viewerId: 30 }), null);
});
const subject = postReportSubject(packet, 30);
test('C-15.1 persisted receipt remains received when follow-on automation is pending', async () => {
  const client = { post: async () => ({ status: 201, data: { reportId: 'persisted-report', status: 'open', autoActioned: false, reviewAutomationPending: true } }) };
  assert.deepEqual(await submitContentReport(client, subject, 'spam', ''), { action: 'reported', reportId: 'persisted-report' });
});
test('report validates reason/details before request and retains exact subject in request', async () => {
  const calls = []; const client = { post: async (...args) => { calls.push(args); return { status: 201, data: { reportId: 'receipt', status: 'open' } }; } };
  for (const [reason, text] of [['bad', ''], ['other', 'abc'], ['spam', 'x'.repeat(2001)]]) await assert.rejects(submitContentReport(client, subject, reason, text));
  assert.equal(calls.length, 0);
  assert.equal((await submitContentReport(client, subject, 'other', '  context  ')).action, 'reported');
  assert.deepEqual(calls[0], ['/rora/main/moderation/report', { subject_type: 'post', subject_id: '319', origin_architecture: 'verse', verse_type: 'self', reason_code: 'other', details: 'context', subaccount_id: null }]);
});
test('only a receipt or exact duplicate contract confirms reporting', async () => {
  for (const response of [{ status: 200, data: {} }, { status: 201, data: { status: 'open' } }, { status: 201, data: { reportId: 42, status: 'failed' } }]) {
    await assert.rejects(submitContentReport({ post: async () => response }, subject, 'spam', ''), /could not be confirmed/);
  }
  for (const status of [400, 401, 403, 404, 409, 429, 500, 503]) {
    const error = { response: { status, data: { error: 'refused' } } };
    await assert.rejects(submitContentReport({ post: async () => { throw error; } }, subject, 'spam', ''), value => value === error);
  }
  const duplicate = { response: { status: 409, data: { error: 'You have already reported this content' } } };
  assert.equal((await submitContentReport({ post: async () => { throw duplicate; } }, subject, 'spam', '')).action, 'already_reported');
  await assert.rejects(submitContentReport({ post: async () => { throw new Error('network lost'); } }, subject, 'spam', ''), /network lost/);
});

test('B5 reason adapter preserves categories and hides debug errors', async () => {
  for (const reason of ['spam','targeted_harassment','hate_speech','violent_content','adult_policy_violation','csam','child_grooming','self_harm','copyright','misinformation','other']) {
    let sent;
    const client = { post: async (_url, body) => { sent = body; return { status: 201, data: { reportId: 'fixture', status: 'open' } }; } };
    await submitContentReport(client, subject, reason, reason === 'other' ? 'context' : '');
    assert.equal(sent.reason_code, reason);
  }
  for (const status of [400,401,403,404,409,422,429,500,503,undefined]) {
    const message = reportFailureMessage({ response: { status, data: { error: 'PRIVATE_SERVER_DEBUG' } } });
    assert.ok(message); assert.ok(!message.includes('PRIVATE_SERVER_DEBUG'));
  }
});

test('grooming reason follows the exact published vocabulary and order', () => {
  const bytes = readFileSync(new URL('../../../../docs/reports/platform-sweep-2026-10/server/contracts/report-reasons-contract.json', import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), '804bcfa24f0829cdd7e62797ddad10833b2fe0561e7b2b681ac311ee51c9770a');
  const contract = JSON.parse(bytes);
  assert.equal(contract.version, 'report-reasons-2026-10-31.1');
  assert.deepEqual(REPORT_REASON_CODES, contract.listOrder);
  assert.deepEqual(REPORT_REASONS.find(reason => reason.code === contract.reason.code), {
    code: contract.reason.code, label: contract.reason.label,
  });
  assert.equal(contract.reason.detailsRequired, false);
});

test('grooming reports retain Main/Verse subject identities and optional call metadata', async () => {
  for (const subjectType of Object.values(REPORT_SUBJECT_TYPES)) {
    const verse = subjectType.startsWith('verse_');
    const calls = [];
    const target = { subjectType, subjectId: '901', originArchitecture: verse ? 'verse' : 'main', verseType: verse ? 'aesthetic_club' : null };
    if (subjectType === REPORT_SUBJECT_TYPES.VERSE) target.callSessionId = 902;
    const result = await submitContentReport({ post: async (...args) => { calls.push(args); return {
      status: 201, data: { reportId: 'fixture-receipt', status: 'open', reviewAutomationPending: true },
    }; } }, target, 'child_grooming', '');
    assert.equal(result.action, 'reported');
    assert.deepEqual(calls, [['/rora/main/moderation/report', {
      subject_type: subjectType, subject_id: '901', origin_architecture: target.originArchitecture,
      verse_type: target.verseType, reason_code: 'child_grooming', details: null, subaccount_id: null,
      ...(target.callSessionId ? { call_session_id: '902' } : {}),
    }]]);
  }
});
