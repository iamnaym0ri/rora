import test from 'node:test';
import assert from 'node:assert/strict';
import { trustedShareUrl, performExternalShare } from './sharePolicy.js';
import { failureReportPayload } from '../components/discussion/failureReport.js';
import { createReliableActions } from './reliableActions.js';

const link = 'https://rorasocial.com/s/verse-post/123';
test('share URL refuses credentials, fragments, foreign origins and oversized input', () => {
  assert.equal(trustedShareUrl(link), link);
  assert.ok(trustedShareUrl('https://app.rorasocial.com/s/profile/example'));
  for (const url of ['http://rorasocial.com/', 'https://rorasocial.com.evil.test/', 'https://a@rorasocial.com/', `${link}#x`, `${link} x`, `${link}\\x`, `${link}${'a'.repeat(2049)}`]) assert.equal(trustedShareUrl(url), null);
});
test('the 2.2.19k short links are Rora links; look-alike and other subdomains are not', () => {
  for (const url of ['https://post.rorasocial.com/123', 'https://invite.rorasocial.com/aesthetics',
    'https://invite.rorasocial.com/aB3dE5gH9k/aesthetics', 'https://profile.rorasocial.com/someone']) assert.equal(trustedShareUrl(url), url);
  for (const url of ['https://post.rorasocial.com.evil.test/1', 'https://x.post.rorasocial.com/1', 'https://api.rorasocial.com/',
    'http://post.rorasocial.com/1', 'https://invite.rorasocial.com:8443/a', 'https://profile.rorasocial.com/a#b']) assert.equal(trustedShareUrl(url), null);
});
test('every social target copies, toasts and paints before opening on both phones', async () => {
  for (const platform of ['ios', 'android']) for (const target of ['instagram', 'tiktok', 'discord', 'x']) {
    const log = [], native = { copyLink: async () => log.push('copy'), openApp: async () => log.push('open') };
    await performExternalShare(target, link, { platform, native, copied: () => log.push('toast'), paint: async () => log.push('paint') });
    assert.deepEqual(log, ['copy', 'toast', 'paint', 'open']);
  }
});
test('failed copy offers native sheet without opening an app; cancellation is not Sent', async () => {
  let opened = 0, notices = 0;
  const native = { copyLink: async () => { throw Error('denied'); }, openApp: async () => opened++, share: async () => ({ cancelled: true }) };
  for (const platform of ['ios', 'android']) {
    assert.deepEqual(await performExternalShare('discord', link, { platform, native }), { cancelled: true });
  }
  assert.equal(opened, 0);
  assert.deepEqual(await performExternalShare('share', link, { platform: 'ios', native, copied: () => notices++ }), { cancelled: true });
  assert.equal(notices, 0);
});
test('failure report excludes message content and narrows diagnostic metadata', () => {
  const payload = failureReportPayload({ id: 'same-operation', kind: 'comment_edit', failureStatus: 503, failureCode: 'SERVER_SECRET WITH SPACES', snapshot: { fields: { text: 'PRIVATE_MESSAGE' } }, stack: 'PRIVATE_STACK' }, { platform: 'android', surface: 'profile.comments' });
  assert.equal(payload.failure.operationType, 'comment_edit');
  assert.equal(payload.failure.operationId, 'same-operation');
  assert.equal(payload.failure.errorClass, 'server');
  assert.equal(JSON.stringify(payload).includes('PRIVATE'), false);
  assert.equal(Object.hasOwn(payload.failure, 'text'), false);
});

test('Android launcher fallback copies and paints first; absent/failed apps use native share sheet', async () => {
  const log = [];
  const native = {
    openApp: async options => { log.push(options.launchOnly ? 'launch' : 'intent'); return options.launchOnly ? { opened: true } : { needsCopy: true }; },
    copyLink: async () => log.push('copy'), share: async () => log.push('sheet'),
  };
  const options = { platform: 'android', native, copied: () => log.push('toast'), paint: async () => log.push('paint') };
  await performExternalShare('instagram', link, options);
  assert.deepEqual(log, ['copy', 'toast', 'paint', 'intent', 'launch']);
  log.length = 0;
  native.openApp = async () => { throw Error('app absent'); };
  await performExternalShare('tiktok', link, options);
  assert.deepEqual(log, ['copy', 'toast', 'paint', 'sheet']);
  log.length = 0;
  native.openApp = async () => ({ destination: 'web' });
  await performExternalShare('discord', link, { ...options, platform: 'ios' });
  assert.deepEqual(log, ['copy', 'toast', 'paint', 'sheet']);
});
function engine() {
  const rows = new Map(), calls = [];
  let status = 'missing', patches = 0;
  const body = { format: 'json', fields: { body: 'exact original' }, files: [] };
  const actions = createReliableActions({
    store: { get: (_, key) => rows.get(key), put: (_, key, row) => { rows.set(key, row); return true; }, flush: async () => true },
    boundary: { capture: () => 1, current: value => value === 1, account: () => 999, onReset: () => {} },
    uuid: () => 'stable-edit-id', buildBody: value => value.fields,
    http: {
      get: async url => { calls.push(['get', url]); if (status === 'committed') return { data: { result: { comment: { id: 42 } } } }; throw { response: { status: status === 'missing' ? 404 : 503, data: { code: status === 'missing' ? 'operation_not_found' : 'operation_status_unavailable' } } }; },
      patch: async (url, value, config) => { calls.push(['patch', url, value, config.headers]); if (++patches === 1) throw Error('response lost'); return { data: { comment: { id: 42 } } }; },
    },
  });
  return { actions, calls, body, status: value => { status = value; } };
}
test('lost edit response retries PATCH only after typed absence with same ID and payload', async () => {
  const e = engine();
  e.actions.prepare(999, 'edit:42', { snapshot: e.body, endpoint: '/comments/42', kind: 'profile_verse_comment_edit', method: 'patch' });
  await assert.rejects(e.actions.run(999, 'edit:42'));
  await e.actions.run(999, 'edit:42');
  assert.deepEqual(e.calls.map(call => call[0]), ['patch', 'get', 'patch']);
  assert.deepEqual(e.calls[0], e.calls[2]);
  assert.match(e.calls[1][1], /profile_verse_comment_edit\/stable-edit-id$/);
});
test('status unavailable blocks edit resend; committed status returns receipt without another PATCH', async () => {
  const e = engine();
  e.actions.prepare(999, 'edit:42', { snapshot: e.body, endpoint: '/comments/42', kind: 'main_comment_edit', method: 'patch' });
  await assert.rejects(e.actions.run(999, 'edit:42'));
  e.status('unavailable'); await assert.rejects(e.actions.run(999, 'edit:42'));
  e.status('committed'); const receipt = await e.actions.run(999, 'edit:42');
  assert.equal(receipt.reconciled, true);
  assert.equal(e.calls.filter(call => call[0] === 'patch').length, 1);
});
