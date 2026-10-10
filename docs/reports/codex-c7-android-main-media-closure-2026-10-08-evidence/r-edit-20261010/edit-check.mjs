// One ordinary edit entry on unchanged pr-12. No post-entry scroll, focus, typing or save.
// Usage: node edit-check.mjs enter|cancel output.json
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Device, adb, sleep } from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';

const [mode, file] = process.argv.slice(2);
assert.ok(['enter', 'cancel'].includes(mode) && file && !existsSync(file));
process.env.ANDROID_SERIAL = 'R5GL54K932P';
const prior = JSON.parse(readFileSync(new URL('../r2-window-1/lost-response.json', import.meta.url), 'utf8'));
assert.equal(prior.interception.messageId, 320);
const out = { startedAtUtc: new Date().toISOString(), case: 'R-EDIT', mode, build: 'pr-12',
  R: '1605270d40847ee95a9d9c869b7c0fa3496cd683', revision: 2, messageId: 320,
  method: 'Actual row/menu/Edit taps; application autofocus only; no textarea scroll, refocus, typing or save', mutations: [] };
const d = new Device(out);
const row = `document.querySelector('[data-message-id="320"] .main-chat-row')`;
const tap = async (expression, positionBeforeEdit = false) => {
  if (positionBeforeEdit) {
    assert.equal(mode, 'enter');
    assert.equal(await d.ev(`Boolean(document.querySelector('.main-chat-inline-edit'))`), false);
    await d.ev(`(${expression})?.scrollIntoView({block:'center'})`);
    await sleep(200);
  }
  const p = await d.ev(`(()=>{const x=${expression};if(!x)return null;const r=x.getBoundingClientRect();const cx=r.x+r.width/2,cy=r.y+r.height/2;return {x:Math.round(cx*devicePixelRatio),y:Math.round(cy*devicePixelRatio),visible:r.width>0&&r.height>0&&cx>=0&&cx<innerWidth&&cy>=0&&cy<innerHeight-(window.__roraKeyboardCover||0),hit:x.contains(document.elementFromPoint(cx,cy))}})()`);
  assert.ok(p?.visible && p.hit, 'Target must be visible and unobstructed before physical tap');
  adb('shell', 'input', 'tap', String(p.x), String(p.y));
  await sleep(250);
};
try {
  assert.equal(adb('forward', '--list').trim(), '', 'Do not replace another active connection');
  if (mode === 'enter') adb('shell', 'am', 'start', '-n', 'com.rorasocial.app/com.rorasocial.trial.MainActivity');
  await d.connect();
  d.s.on(m => {
    if (m.method !== 'Network.requestWillBeSent') return;
    const q = m.params.request;
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(q.method)) return;
    const u = new URL(q.url);
    if (u.hostname !== 'api.rorasocial.com') return;
    out.mutations.push({ atUtc: new Date().toISOString(), method: q.method,
      path: u.pathname.replace(/(\/actions\/[^/]+\/)[^/]+/, '$1<operation>') });
  });
  assert.ok(await d.until(`[...document.scripts].some(s=>s.type==='module'&&s.src.includes('/assets/')) && document.querySelector('button[aria-label="Feed"]')`, 15000), 'Wait for ordinary foreground loading before checking identity');
  out.entryPath = await d.ev(`[...document.scripts].find(s=>s.type==='module'&&s.src.includes('/assets/'))?.getAttribute('src')`);
  assert.equal(out.entryPath, '/assets/index-B8u4Z57v.js');
  const cookies = await d.s.send('Network.getCookies', { urls: ['https://api.rorasocial.com'] });
  const sid = cookies.result?.cookies?.find(x => x.name === 'connect.sid' && x.domain === 'api.rorasocial.com');
  out.sessionSha256 = sid ? createHash('sha256').update(sid.value).digest('hex') : null;
  assert.equal(out.sessionSha256, '751bd73cf9a894723b3fb07ba8ef7ffc09999cde014168fd703351406400ab95');

  if (mode === 'enter') {
    assert.equal(await d.ev(`Boolean(document.querySelector('.main-chat-inline-edit'))`), false, 'Existing edit must not be replaced');
    await d.openThread(210);
    if (await d.ev(`document.querySelector('.main-messaging-core')?.getAttribute('data-phone-view')`) !== 'thread') {
      await tap(`[...document.querySelectorAll('.main-thread-row')].find(x=>{const k=Object.keys(x).find(k=>k.startsWith('__reactFiber$'));return k&&String(x[k]?.key)==='210'})`);
    }
    await sleep(2400);
    assert.equal(await d.ev(`document.querySelector('.main-messaging-core')?.getAttribute('data-phone-view')`), 'thread');
    assert.ok(await d.until(`Boolean(${row})`, 10000));
    assert.equal(await d.ev(`(${row}).querySelector('.main-chat-text').textContent.trim()===${JSON.stringify(prior.cue)}`), true);
    await tap(`(${row}).querySelector('.main-chat-text')`, true);
    await tap(`(${row}).querySelector('summary')`);
    out.editEntryAtUtc = new Date().toISOString();
    await tap(`[...(${row}).querySelectorAll('.rora-msg-actions-popover button')].find(x=>x.textContent.trim()==='Edit message')`);
    assert.ok(await d.until(`document.querySelector('.main-chat-inline-edit textarea')`, 5000));
    await sleep(1200);
    out.nativeKeyboardShown = /mInputShown=true|isInputViewShown=true/.test(adb('shell', 'dumpsys', 'input_method'));
    out.geometryAtUtc = new Date().toISOString();
    out.geometry = await d.ev(`(()=>{
      const f=document.querySelector('.main-chat-inline-edit'), t=f.querySelector('textarea'), body=document.querySelector('.main-chat-body');
      const br=body.getBoundingClientRect(),cover=window.__roraKeyboardCover||0,keyboardTop=innerHeight-cover;
      const inspect=selector=>{const x=f.querySelector(selector),r=x.getBoundingClientRect();const cx=r.x+r.width/2,cy=r.y+r.height/2;
        return {label:x.textContent.trim(),rect:r.toJSON(),enabled:!x.disabled,tabIndex:x.tabIndex,
          centerHit:x.contains(document.elementFromPoint(cx,cy)),insideBody:r.top>=br.top&&r.bottom<=br.bottom,
          aboveKeyboard:r.bottom<=keyboardTop,insideWidth:r.left>=0&&r.right<=innerWidth};};
      return {focused:document.activeElement===t,originalTextUnchanged:t.value===${JSON.stringify(prior.cue)},
        cover,keyboardTop,innerWidth,innerHeight,devicePixelRatio,viewport:{height:visualViewport.height,offsetTop:visualViewport.offsetTop},
        body:br.toJSON(),form:f.getBoundingClientRect().toJSON(),textarea:t.getBoundingClientRect().toJSON(),
        jumpPresent:!!document.querySelector('button.main-chat-jump'),save:inspect('.main-chat-inline-edit-save'),cancel:inspect('.main-chat-inline-edit-cancel')};
    })()`);
    assert.ok(out.nativeKeyboardShown && out.geometry.focused && out.geometry.originalTextUnchanged);
    const controls = [out.geometry.save, out.geometry.cancel];
    out.geometryPass = !out.geometry.jumpPresent && controls.every(x => x.enabled && x.centerHit && x.insideBody && x.aboveKeyboard && x.insideWidth);
    out.result = out.geometryPass ? 'GEOMETRY_PASS_OWNER_OBSERVATION_PENDING' : 'GEOMETRY_FAIL_PRESERVED_FOR_OWNER';
  } else {
    assert.equal(await d.ev(`document.querySelector('.main-chat-inline-edit textarea')?.value===${JSON.stringify(prior.cue)}`), true, 'Only cancel this unchanged controlled edit');
    // Cleanup after recording the failure/owner observation. Hide the IME first
    // when the real Cancel target is covered; this is not part of the test entry.
    out.cleanupBlurAtUtc = new Date().toISOString();
    await d.ev(`document.activeElement?.blur()`);
    await d.until(`!(window.__roraKeyboardCover>0)`, 5000);
    out.cancelAtUtc = new Date().toISOString();
    await tap(`document.querySelector('.main-chat-inline-edit-cancel')`);
    assert.ok(await d.until(`!document.querySelector('.main-chat-inline-edit')`, 5000));
    out.originalTextUnchanged = await d.ev(`(${row}).querySelector('.main-chat-text').textContent.trim()===${JSON.stringify(prior.cue)}`);
    assert.equal(out.originalTextUnchanged, true);
    out.result = 'CANCELLED_WITHOUT_SAVING';
  }
  const ordinaryForegroundPost = x => x.method === 'POST' && (
    /\/threads\/210\/read$/.test(x.path) ||
    x.path === '/rora/realtime/v1/subscriptions' || x.path === '/rora/main/presence/heartbeat' ||
    x.path === '/rora/main/push/installations');
  assert.equal(out.mutations.filter(x => !ordinaryForegroundPost(x)).length, 0, 'No send/edit/account mutation');
} catch (error) {
  out.result = 'INCOMPLETE_OR_FAIL'; out.error = String(error.message).slice(0, 300); process.exitCode = 1;
} finally {
  d.close();
  adb('forward', '--remove', 'tcp:9222');
  if (mode === 'cancel') { adb('shell', 'input', 'keyevent', '3'); out.appBackgrounded = true; }
  out.forwardList = adb('forward', '--list').trim();
  out.finishedAtUtc = new Date().toISOString();
  writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
}
process.stdout.write(JSON.stringify(out) + '\n');
