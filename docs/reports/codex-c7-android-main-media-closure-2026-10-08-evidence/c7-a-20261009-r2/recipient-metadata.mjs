// Authorized C7-A recipient metadata read AFTER the owner reports acceptance.
// GET only; never opens the conversation or posts its read endpoint.
import { writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { attach, ADB } from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/cdp.mjs';
const file = process.argv[2];
if (!file || existsSync(file)) throw new Error('Supply a new evidence path');
process.env.ANDROID_SERIAL = 'R5GL54K932P';
const adb = (...args) => execFileSync(ADB, ['-s', 'R5GL54K932P', ...args], { encoding: 'utf8', timeout: 15000 }).trim();
assert.equal(adb('forward', '--list'), '');
const out = { startedAtUtc: new Date().toISOString(), window: 'C7-A', R: 'b4642c052118e47f296f9373b494e0deb673d1ae', revision: 1, build: 'pr-10', ownerReportedWebsiteAccepted: true, scope: { sender: 54, recipient: 30, thread: 210, since: '2026-10-09T04:11:30.034Z' } };
let s;
try {
  s = await attach({ start: false });
  out.pageBefore = await s.eval(`({ route: location.pathname, hidden: document.hidden, conversationOpen: Boolean(document.querySelector('.main-chat-head')) })`);
  assert.equal(out.pageBefore.hidden, true); assert.equal(out.pageBefore.conversationOpen, false);
  out.recipientRead = await s.eval(`(async () => {
    const started = new Date().toISOString();
    const response = await fetch('https://api.rorasocial.com/rora/main/messages/threads/210?limit=20', { credentials: 'include' });
    const json = await response.json();
    const messages = (json.messages || []).filter((message) => Number(message.senderId ?? message.sender_id) === 54 && Date.parse(message.createdAt ?? message.created_at) >= Date.parse('2026-10-09T04:11:30.034Z')).map((message) => ({
      id: message.id, threadId: message.threadId ?? message.thread_id ?? 210, senderId: message.senderId ?? message.sender_id,
      createdAt: message.createdAt ?? message.created_at, visibleAt: message.visibleAt ?? message.visible_at ?? null,
      admission: message._moderation?.admission || null, moderationState: message._moderation?.moderationState || null, viewerVisibility: message._moderation?.viewerVisibility || null,
      attachments: (message.attachments || message.meta?.attachments || []).map((attachment) => ({ type: attachment.type || null, size: attachment.size ?? null }))
    }));
    return { startedAtUtc: started, completedAtUtc: new Date().toISOString(), status: response.status, serverDate: response.headers.get('date'), messages };
  })()`);
  assert.ok(out.recipientRead && Number.isInteger(out.recipientRead.status), 'Background evaluation returned no result');
  out.pageAfter = await s.eval(`({ route: location.pathname, hidden: document.hidden, conversationOpen: Boolean(document.querySelector('.main-chat-head')) })`);
  assert.deepEqual(out.pageAfter, out.pageBefore);
  out.topActivity = /topResumedActivity=ActivityRecord\{\S+ \S+ (\S+)/.exec(adb('shell', 'dumpsys', 'activity', 'activities'))?.[1] || null;
  assert.ok(out.topActivity?.startsWith('com.sec.android.app.launcher/'));
  out.readCreditPosted = false;
} catch { out.error = 'Recipient metadata check did not finish; private details omitted'; process.exitCode = 1; }
finally { s?.close(); adb('forward', '--remove', 'tcp:9222'); out.forwardRemoved = true; out.finishedAtUtc = new Date().toISOString(); writeFileSync(file, JSON.stringify(out, null, 2) + '\n'); }
process.stdout.write(JSON.stringify(out, null, 2) + '\n');
