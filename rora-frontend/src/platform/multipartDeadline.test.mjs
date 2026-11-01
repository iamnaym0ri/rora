import test from 'node:test';
import assert from 'node:assert/strict';
import { multipartDeadline, MULTIPART_IDLE_MS, MULTIPART_MAX_MS } from './multipartDeadline.js';
test('mobile multipart progress extends only inactivity; no resend and caller progress survives', () => {
  const pending = new Map(); let next = 0, reported = 0;
  const config = { timeout: 12000, onUploadProgress: () => reported++ };
  const finish = multipartDeadline(config, { schedule: (fn, ms) => { pending.set(++next, { fn, ms }); return next; }, unschedule: id => pending.delete(id) });
  assert.equal(config.timeout, MULTIPART_MAX_MS);
  assert.deepEqual([...pending.values()].map(timer => timer.ms), [MULTIPART_IDLE_MS, MULTIPART_MAX_MS]);
  const absolute = [...pending.keys()][1];
  config.onUploadProgress({ loaded: 500 }); config.onUploadProgress({ loaded: 500 });
  assert.equal(reported, 2); assert.equal(pending.size, 2); assert.ok(pending.has(absolute));
  pending.get(absolute).fn(); assert.equal(config.signal.aborted, true);
  finish(); assert.equal(pending.size, 0);
});
test('caller cancel remains linked and cleanup removes timers and listener', () => {
  const upstream = new AbortController(), config = { signal: upstream.signal };
  const finish = multipartDeadline(config); upstream.abort(); assert.equal(config.signal.aborted, true); finish();
});
