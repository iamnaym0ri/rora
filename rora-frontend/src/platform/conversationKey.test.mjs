import test from 'node:test';
import assert from 'node:assert/strict';
import { conversationKey } from './conversationKey.js';

// Notification contract v2 r2 §5.1.
const SECRET = Buffer.alloc(32, 1).toString('base64url');

test('conversation key: the contract vector (32 bytes of 0x01, thread "812")', async () => {
  assert.equal(await conversationKey(SECRET, '812'), '221d4689dd4b807b1fe3d619f93ebcc0');
  assert.equal(await conversationKey(SECRET, 812), '221d4689dd4b807b1fe3d619f93ebcc0');
  assert.equal(await conversationKey(`${SECRET}=`, '812'), '221d4689dd4b807b1fe3d619f93ebcc0', 'padding is tolerated');
});

test('conversation key: differs per thread and per secret', async () => {
  const other = Buffer.alloc(32, 2).toString('base64url');
  assert.notEqual(await conversationKey(SECRET, '813'), await conversationKey(SECRET, '812'));
  assert.notEqual(await conversationKey(other, '812'), await conversationKey(SECRET, '812'));
  assert.match(await conversationKey(other, '1'), /^[a-f0-9]{32}$/);
});

test('conversation key: nothing it cannot compute faithfully', async () => {
  assert.equal(await conversationKey(Buffer.alloc(16, 1).toString('base64url'), '812'), null, 'a short secret');
  assert.equal(await conversationKey('not base64!', '812'), null);
  assert.equal(await conversationKey(null, '812'), null);
  assert.equal(await conversationKey(SECRET, 'abc'), null);
  assert.equal(await conversationKey(SECRET, ''), null);
  assert.equal(await conversationKey(SECRET, '812', null), null, 'no WebCrypto');
});
