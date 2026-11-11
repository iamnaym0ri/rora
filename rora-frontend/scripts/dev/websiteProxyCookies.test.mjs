import test from 'node:test';
import assert from 'node:assert/strict';
import { developmentCookies } from '../../vite.website.config.mjs';

const hosts = new Set(['100.101.215.2']);
const request = { headers: { host: '100.101.215.2:5173' }, socket: { encrypted: false } };
const cookies = [
  'XSRF-TOKEN=test-token; Path=/; Secure; SameSite=None',
  'connect.sid=test-session; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=3600',
  'csrf_token=legacy-token; Secure; SameSite=None; Path=/',
];

test('an opted-in HTTP host can retain CSRF and HttpOnly session cookies', () => {
  assert.deepEqual(developmentCookies(cookies, request, hosts), [
    'XSRF-TOKEN=test-token; Path=/; SameSite=Lax',
    'connect.sid=test-session; Path=/; HttpOnly; SameSite=Lax; Max-Age=3600',
    'csrf_token=legacy-token; SameSite=Lax; Path=/',
  ]);
  assert.equal(cookies[0], 'XSRF-TOKEN=test-token; Path=/; Secure; SameSite=None');
});

test('HTTPS retains Secure and SameSite=None even on an opted-in host', () => {
  assert.strictEqual(developmentCookies(cookies, { ...request, socket: { encrypted: true } }, hosts), cookies);
});

test('hosts not explicitly opted in keep their original cookies', () => {
  for (const host of ['localhost:5173', '127.0.0.1:5173', '100.101.215.3:5173', '100.101.215.2.example.test:5173']) {
    assert.strictEqual(developmentCookies(cookies, { ...request, headers: { host } }, hosts), cookies);
  }
  assert.strictEqual(developmentCookies(cookies, request, new Set()), cookies);
});

test('unrelated cookies, Secure-prefixed cookies and existing stricter SameSite survive', () => {
  const input = [
    'other=token; Secure; HttpOnly; SameSite=None',
    '__Secure-session=token; Secure; SameSite=None',
    'connect.sid=token; HttpOnly; Secure; SameSite=Strict; Expires=Wed, 11 Nov 2026 00:00:00 GMT',
  ];
  assert.deepEqual(developmentCookies(input, request, hosts), [
    input[0], input[1],
    'connect.sid=token; HttpOnly; SameSite=Strict; Expires=Wed, 11 Nov 2026 00:00:00 GMT',
  ]);
});

test('absent or invalid headers are left alone', () => {
  assert.equal(developmentCookies(undefined, request, hosts), undefined);
  assert.strictEqual(developmentCookies(cookies, { headers: {}, socket: {} }, hosts), cookies);
  assert.strictEqual(developmentCookies(cookies, { headers: { host: '[' }, socket: {} }, hosts), cookies);
});
