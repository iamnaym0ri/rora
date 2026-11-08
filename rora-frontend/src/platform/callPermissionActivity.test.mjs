import test from 'node:test';
import assert from 'node:assert/strict';
import { createCallPermissionActivity, runOwnedCallCapture } from './callPermissionActivity.js';
import { createLifecycleRecovery } from './lifecycleRecovery.js';

const tick = () => new Promise(resolve => setImmediate(resolve));
function fixture() {
  const timers = new Set(), media = [];
  const activity = createCallPermissionActivity({ schedule: fn => { timers.add(fn); return fn; }, cancelTimer: fn => timers.delete(fn) });
  const recovery = createLifecycleRecovery({ boundary: { capture: () => 1, current: () => true },
    refresh: async () => ({ id: 30 }), reconcilePush() {}, replay() {}, resumeRealtime() {}, suspendRealtime() {},
    setMediaActive: active => media.push(active) });
  activity.subscribe(active => { void recovery.setActive(active); });
  return { activity, media, expire: () => { for (const timer of [...timers]) timer(); } };
}

test('iOS owned prompt preserves recovery until foreground; SDK result cannot escape while inactive', async () => {
  const f = fixture(); let finish, delivered = false;
  const task = runOwnedCallCapture(() => new Promise(resolve => { finish = resolve; }), { activity: f.activity }).then(() => { delivered = true; });
  await tick(); f.activity.setActive(false, 'ios'); finish('track'); await tick();
  assert.equal(delivered, false); assert.deepEqual(f.media, []);
  f.activity.setActive(true, 'ios'); await task;
  assert.equal(delivered, true); assert.ok(!f.media.includes(false));
});

for (const departure of ['android-stop', 'ios-background', 'route-or-account', 'deadline']) {
  test(`${departure} cancels owned capture and releases its late publication`, async () => {
    const f = fixture(); let finish, stopped = 0;
    const task = runOwnedCallCapture(() => new Promise(resolve => { finish = resolve; }), { activity: f.activity, release: () => stopped++ });
    const rejected = assert.rejects(task, { name: 'AbortError' });
    await tick(); f.activity.setActive(false, 'ios');
    if (departure === 'android-stop') f.activity.setActive(false, 'android');
    else if (departure === 'ios-background') f.activity.background();
    else if (departure === 'deadline') f.expire();
    else f.activity.cancel();
    await rejected; finish('late-track'); await tick(); assert.equal(stopped, 1);
    if (departure !== 'route-or-account') assert.ok(f.media.includes(false));
  });
}

test('unowned iOS inactivity cancels immediately; no background capture can begin', async () => {
  const f = fixture(); f.activity.setActive(false, 'ios');
  assert.deepEqual(f.media, [false]);
  await assert.rejects(runOwnedCallCapture(() => assert.fail('capture in background'), { activity: f.activity }), { name: 'AbortError' });
});

test('denial waits for foreground, preserves its typed error, and ends the exemption', async () => {
  const f = fixture(); let deny;
  const task = runOwnedCallCapture(() => new Promise((_, reject) => { deny = reject; }), { activity: f.activity });
  const rejected = assert.rejects(task, { name: 'NotAllowedError' });
  await tick(); f.activity.setActive(false, 'ios'); deny(new DOMException('fixture', 'NotAllowedError')); await tick();
  assert.deepEqual(f.media, []); f.activity.setActive(true, 'ios'); await rejected;
  f.activity.setActive(false, 'ios'); assert.ok(f.media.includes(false));
});

test('background after a granted track but before foreground releases it exactly once', async () => {
  const f = fixture(); let finish, stopped = 0;
  const task = runOwnedCallCapture(() => new Promise(resolve => { finish = resolve; }), { activity: f.activity, release: () => stopped++ });
  const rejected = assert.rejects(task, { name: 'AbortError' });
  await tick(); f.activity.setActive(false, 'ios'); finish('track'); await tick();
  f.activity.background(); await rejected; assert.equal(stopped, 1);
});
