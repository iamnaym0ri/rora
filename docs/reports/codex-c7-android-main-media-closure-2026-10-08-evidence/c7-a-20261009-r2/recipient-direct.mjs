// Bounded GET under the phone's unchanged existing session. No new session,
// session update, read-credit POST, foreground action or credential output.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { attach, ADB } from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/cdp.mjs';
const file = process.argv[2];
assert.ok(file && !existsSync(file));
process.env.ANDROID_SERIAL = 'R5GL54K932P';
const adb = (...args) => execFileSync(ADB, ['-s', 'R5GL54K932P', ...args], { encoding: 'utf8', timeout: 15000 }).trim();
assert.equal(adb('forward', '--list'), '');
const initial = JSON.parse(readFileSync(new URL('../c7-a-20261009/identity.json', import.meta.url), 'utf8'));
const out = { startedAtUtc: new Date().toISOString(), source: 'read-only GET using existing account30 session', method: 'GET', thread: 210, sender: 54, since: '2026-10-09T04:11:30.034Z' };
let s;
try {
  s = await attach({ start: false });
  const answer = await s.send('Network.getCookies', { urls: ['https://api.rorasocial.com/rora/main/messages/threads/210'] });
  const cookie = answer.result?.cookies?.find((entry) => entry.name === 'connect.sid' && entry.domain === 'api.rorasocial.com');
  assert.ok(cookie);
  out.sessionHash = createHash('sha256').update(cookie.value).digest('hex');
  assert.equal(out.sessionHash, initial.session.fingerprints[0].sha256);
  s.close(); s = null;
  out.requestStartedAtUtc = new Date().toISOString();
  const response = await fetch('https://api.rorasocial.com/rora/main/messages/threads/210?limit=20', { method: 'GET', headers: { Cookie: `${cookie.name}=${cookie.value}`, Origin: 'https://localhost', Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(10000) });
  out.status = response.status; out.serverDate = response.headers.get('date');
  const body = await response.json();
  out.messages = (body.messages || []).filter((message) => Number(message.senderId ?? message.sender_id) === 54 && Date.parse(message.createdAt ?? message.created_at) >= Date.parse(out.since)).map((message) => ({ id: message.id, threadId: message.threadId ?? message.thread_id ?? 210, senderId: message.senderId ?? message.sender_id, createdAt: message.createdAt ?? message.created_at, visibleAt: message.visibleAt ?? message.visible_at ?? null, admission: message._moderation?.admission || null, moderationState: message._moderation?.moderationState || null, viewerVisibility: message._moderation?.viewerVisibility || null, attachments: (message.attachments || message.meta?.attachments || []).map((attachment) => ({ type: attachment.type || null, size: attachment.size ?? null })) }));
  out.requestCompletedAtUtc = new Date().toISOString();
  assert.equal(out.status, 200);
  out.readCreditPosted = false; out.sessionChanged = false; out.credentialsWritten = false;
} catch { out.error = 'Metadata GET unavailable; private details omitted'; process.exitCode = 1; }
finally { s?.close(); adb('forward', '--remove', 'tcp:9222'); out.forwardRemoved = true; out.finishedAtUtc = new Date().toISOString(); writeFileSync(file, JSON.stringify(out, null, 2) + '\n'); }
process.stdout.write(JSON.stringify(out, null, 2) + '\n');
