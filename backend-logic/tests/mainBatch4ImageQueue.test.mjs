import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const workers = vi.hoisted(() => []);
vi.mock('node:child_process', async () => {
  const { EventEmitter } = await import('node:events');
  return {
    spawn: vi.fn(() => {
      const child = new EventEmitter();
      child.stdout = new EventEmitter();
      child.stdin = new EventEmitter();
      child.stdin.end = () => {};
      child.kill = vi.fn(() => true);
      workers.push(child);
      return child;
    }),
  };
});

// Only process/queue scheduling is mocked here. These signature-only buffers
// are not valid-image evidence; the separate real decoder tests prove pixels.
const file = size => {
  const buffer = Buffer.alloc(size);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(buffer);
  return { buffer, mimetype: 'image/png', originalname: 'queue fixture.png' };
};
let prepare;
beforeEach(async () => {
  vi.resetModules();
  workers.length = 0;
  ({ prepareMessageAttachmentBytes: prepare } = await import('../shared/uploadBytes.js'));
});
afterEach(() => { vi.useRealTimers(); });
const start = bytes => prepare(file(bytes), { surface: 'chat' });
function finish(index, code = 0) {
  workers[index].stdout.emit('data', Buffer.from('isolated decoder result'));
  workers[index].emit('close', code);
}

test('a second 50 MB image is refused before spawning or queuing another decoder', async () => {
  const first = start(50_000_000);
  await expect(start(50_000_000)).rejects.toMatchObject({ code: 'image_processing_busy', status: 503 });
  expect(workers).toHaveLength(1);
  finish(0);
  await first;
  const retry = start(50_000_000);
  expect(workers).toHaveLength(2);
  finish(1);
  await retry;
});

test('the byte budget includes waiting images and is released per completed input', async () => {
  const first = start(50_000_000);
  const waiting = start(12_000_000);
  await expect(start(1_000_000)).rejects.toMatchObject({ code: 'image_processing_busy' });
  expect(workers).toHaveLength(1);
  finish(0);
  await first;
  expect(workers).toHaveLength(2);
  const later = start(50_000_000);
  expect(workers).toHaveLength(2);
  finish(1);
  await waiting;
  expect(workers).toHaveLength(3);
  finish(2);
  await later;
});

test('small images retain the one active plus four waiting count bound', async () => {
  const pending = Array.from({ length: 5 }, () => start(64));
  await expect(start(64)).rejects.toMatchObject({ code: 'image_processing_busy' });
  for (let i = 0; i < pending.length; i++) {
    expect(workers).toHaveLength(i + 1);
    finish(i);
    await pending[i];
  }
});

test('timeout keeps the slot and input reservation until the killed child closes', async () => {
  vi.useFakeTimers();
  const first = start(50_000_000).catch(error => error);
  const waiting = start(12_000_000);
  await vi.advanceTimersByTimeAsync(12_000);
  expect(workers[0].kill).toHaveBeenCalledWith('SIGKILL');
  expect(workers).toHaveLength(1);
  await expect(start(1_000_000)).rejects.toMatchObject({ code: 'image_processing_busy' });
  workers[0].emit('close', null);
  expect(await first).toMatchObject({ code: 'invalid_media_bytes' });
  expect(workers).toHaveLength(2);
  finish(1);
  await waiting;
});

test('oversized decoder output kills the child before advancing the queue', async () => {
  const first = start(50_000_000).catch(error => error);
  const waiting = start(12_000_000);
  workers[0].stdout.emit('data', Buffer.alloc(50_000_001));
  expect(workers[0].kill).toHaveBeenCalledWith('SIGKILL');
  expect(workers).toHaveLength(1);
  workers[0].emit('close', null);
  expect(await first).toMatchObject({ code: 'invalid_media_bytes' });
  expect(workers).toHaveLength(2);
  finish(1);
  await waiting;
});
