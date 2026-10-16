import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import express from 'express';
import request from 'supertest';
import { createMessageUploadTransport, MESSAGE_MULTIPART_ALLOWANCE_BYTES } from '../middlewares/messageUploadTransport.js';
import { uploadChat, uploadReliableAttachment, mapUploadError } from '../middlewares/multer.js';

const baseline = process.env.B4_UPLOAD_TRANSPORT_BASELINE === '1';
const MAX = 50_000_000;
const HUB = 10 * 1024 * 1024;
const boundary = 'b4-upload-isolated-fixture';
const head = (name = 'attachment', mime = 'image/png') => Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"; filename="Original name.png"\r\nContent-Type: ${mime}\r\n\r\n`);
const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { resolve, promise }; };

function fixture(options = {}) {
  const transport = createMessageUploadTransport(options);
  const app = express();
  const state = { called: 0, entered: deferred(), gate: null, failures: 0 };
  app.use(express.json());
  // Synthetic authentication only: no account/session/database access.
  app.use((req, _res, next) => { if (req.get('x-actor') !== 'none') req.user = { id: req.get('x-actor') || '1' }; next(); });
  const handler = async (req, res) => {
    state.called++;
    state.entered.resolve();
    if (req.body?.hold === 'yes') await state.gate.promise;
    if (req.body?.fail === 'yes') { state.failures++; throw new Error('isolated handler failure'); }
    res.json({ files: (req.files || (req.file ? [req.file] : [])).map(f => ({ size: f.size, name: f.originalname, attempt: f.roraUploadAttempt || null })), body: req.body });
  };
  const run = baseline ? h => h : transport.run;
  app.post('/chat', baseline ? uploadChat.array('attachments', 3) : transport.chat, run(handler));
  app.post('/hub', baseline ? uploadReliableAttachment.single('attachment') : transport.channelHub, run(handler));
  app.post('/stage', transport.stage('chat'), run(handler));
  app.post('/hub-stage', transport.stage('channelHub'), run(handler));
  app.post('/reject', transport.channelHub, (_req, res) => res.status(400).json({ code: 'validation_error' }));
  app.use((error, _req, res, _next) => { const m = mapUploadError(error); res.status(m?.status || 500).json(m?.body || { code: 'isolated_failure' }); });
  return { app, state, transport };
}

// Stream reusable 64 KiB chunks: no giant on-disk fixtures or encoded bodies.
async function* repeated(size) {
  const chunk = Buffer.alloc(64 * 1024, 32);
  while (size > 0) { const length = Math.min(size, chunk.length); yield chunk.subarray(0, length); size -= length; }
}
async function* body({ size = 64, epilogue = 0, preamble = 0, field = 'attachment', mime = 'image/png' } = {}) {
  if (preamble) { yield* repeated(preamble); yield Buffer.from('\r\n'); }
  yield head(field, mime); yield* repeated(size); yield tail;
  yield* repeated(epilogue);
}
async function stream(app, { route = '/hub', chunks, length, actor = '1' }) {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    return await new Promise((resolve, reject) => {
      let answered = false;
      const headers = { 'Content-Type': `multipart/form-data; boundary=${boundary}`, 'x-actor': actor };
      if (length != null) headers['Content-Length'] = length;
      const req = http.request({ hostname: '127.0.0.1', port: server.address().port, path: route, method: 'POST', headers }, res => {
        answered = true;
        let text = '';
        res.setEncoding('utf8').on('data', chunk => { text += chunk; });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(text) }));
        res.on('error', reject);
      });
      req.on('error', error => { if (!answered) reject(error); });
      (async () => {
        for await (const chunk of chunks) {
          if (answered || req.destroyed) break;
          if (!req.write(chunk)) await once(req, 'drain');
        }
        if (!answered && !req.destroyed) req.end();
      })().catch(error => { if (!answered) reject(error); });
    });
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
}

test('whole-body limit includes declared multipart epilogue, with no downstream call', async () => {
  const { app, state } = fixture();
  const epilogue = HUB + MESSAGE_MULTIPART_ALLOWANCE_BYTES;
  const res = await stream(app, { chunks: body({ epilogue }), length: head().length + 64 + tail.length + epilogue });
  assert.equal(res.status, 400); assert.equal(res.body.reason, 'request_body_too_large'); assert.equal(state.called, 0);
});

test('whole-body limit counts chunked preamble without Content-Length', async () => {
  const { app, state } = fixture();
  const res = await stream(app, { chunks: body({ preamble: HUB + MESSAGE_MULTIPART_ALLOWANCE_BYTES + 1 }) });
  assert.equal(res.status, 400); assert.equal(res.body.reason, 'request_body_too_large'); assert.equal(state.called, 0);
});

test('whole-body limit counts chunked epilogue before invoking the handler', async () => {
  const { app, state } = fixture();
  const res = await stream(app, { chunks: body({ epilogue: HUB + MESSAGE_MULTIPART_ALLOWANCE_BYTES + 1 }) });
  assert.equal(res.status, 400); assert.equal(res.body.reason, 'request_body_too_large'); assert.equal(state.called, 0);
});

test('exact whole-body ceiling passes and one byte above fails', async () => {
  const { app } = fixture();
  const epilogue = HUB + MESSAGE_MULTIPART_ALLOWANCE_BYTES - head().length - 64 - tail.length;
  assert.equal((await stream(app, { chunks: body({ epilogue }) })).status, 200);
  const over = await stream(app, { chunks: body({ epilogue: epilogue + 1 }) });
  assert.equal(over.status, 400); assert.equal(over.body.code, 'file_too_large');
});

test('future one-file parser accepts exact 50,000,000 bytes and rejects N+1', async () => {
  const { app, state } = fixture();
  const exact = await stream(app, { route: '/stage', chunks: body({ size: MAX }) });
  assert.equal(exact.status, 200); assert.equal(exact.body.files[0].size, MAX);
  const over = await stream(app, { route: '/stage', chunks: body({ size: MAX + 1 }) });
  assert.equal(over.status, 400); assert.equal(over.body.code, 'file_too_large'); assert.equal(state.called, 1);
});

test('current chat/Hub parsers retain their smaller inclusive file limits', async () => {
  for (const [route, field, limit] of [['/chat', 'attachments', 12 * 1024 * 1024], ['/hub', 'attachment', HUB]]) {
    const { app } = fixture();
    assert.equal((await stream(app, { route, chunks: body({ size: limit, field }) })).status, 200);
    const over = await stream(app, { route, chunks: body({ size: limit + 1, field }) });
    assert.equal(over.status, 400); assert.equal(over.body.code, 'file_too_large');
  }
});

test('existing chat count and idempotent file identity survive request wrapping', async () => {
  const { app } = fixture();
  let req = request(app).post('/chat').set('Idempotency-Key', 'stable-upload-key');
  for (let i = 0; i < 3; i++) req = req.attach('attachments', Buffer.alloc(64), { filename: `Original ${i}.png`, contentType: 'image/png' });
  const res = await req;
  assert.equal(res.status, 200); assert.equal(res.body.files.length, 3);
  assert.equal(res.body.files[1].name, 'Original 1.png'); assert.equal(res.body.files[1].attempt, 'stable-upload-key:attachments:2');
  req = request(app).post('/chat');
  for (let i = 0; i < 4; i++) req = req.attach('attachments', Buffer.alloc(64), 'a.png');
  assert.equal((await req).body.code, 'too_many_files');
});

test('future parser refuses two files, unexpected field, nested metadata and unsupported surface types', async () => {
  const { app, transport } = fixture();
  assert.throws(() => transport.stage('profileImage'), /surface/);
  for (const route of ['/stage', '/hub-stage']) {
    const two = await request(app).post(route).attach('attachment', Buffer.alloc(64), 'a.png').attach('attachment', Buffer.alloc(64), 'b.png');
    assert.equal(two.body.code, 'too_many_files');
    assert.equal((await request(app).post(route).attach('other', Buffer.alloc(64), 'a.png')).body.code, 'upload_error');
    assert.equal((await request(app).post(route).field('target[id]', '1').attach('attachment', Buffer.alloc(64), 'a.png')).body.code, 'upload_error');
  }
  assert.equal((await request(app).post('/stage').attach('attachment', Buffer.from('%PDF-'), 'a.pdf')).body.code, 'unsupported_media_type');
  assert.equal((await request(app).post('/hub-stage').attach('attachment', Buffer.alloc(64), 'a.mp4')).body.code, 'unsupported_media_type');
});

test('five flat fields and one file pass, sixth field is refused', async () => {
  const { app } = fixture();
  for (const n of [5, 6]) {
    let req = request(app).post('/stage');
    for (let i = 0; i < n; i++) req = req.field(`field${i}`, String(i));
    const res = await req.attach('attachment', Buffer.alloc(64), 'a.png');
    assert.equal(res.status, n === 5 ? 200 : 400);
  }
});

test('unauthenticated multipart requests cannot reserve capacity or reach a handler', async () => {
  const { app, state } = fixture();
  const res = await request(app).post('/stage').set('x-actor', 'none').attach('attachment', Buffer.alloc(64), 'a.png');
  assert.equal(res.status, 401); assert.equal(state.called, 0);
});

test('capacity is shared across surfaces; JSON sends stay available; capacity releases on completion', async () => {
  const { app, state } = fixture(); state.gate = deferred();
  const first = request(app).post('/hub').field('hold', 'yes').attach('attachment', Buffer.alloc(64), 'a.png').then(r => r);
  await state.entered.promise;
  const sameActor = await request(app).post('/stage').attach('attachment', Buffer.alloc(64), 'a.png');
  assert.equal(sameActor.status, 503); assert.equal(sameActor.body.reason, 'upload_capacity'); assert.equal(sameActor.headers['retry-after'], '3');
  assert.equal(sameActor.body.definite, undefined); assert.equal(sameActor.body.operation, undefined);
  assert.equal((await request(app).post('/chat').send({ text: 'isolated text' })).status, 200);
  state.entered = deferred();
  const second = request(app).post('/hub').set('x-actor', '2').field('hold', 'yes').attach('attachment', Buffer.alloc(64), 'a.png').then(r => r);
  await state.entered.promise;
  assert.equal((await request(app).post('/hub-stage').set('x-actor', '3').attach('attachment', Buffer.alloc(64), 'a.png')).status, 503);
  state.gate.resolve(); assert.equal((await first).status, 200); assert.equal((await second).status, 200);
  assert.equal((await request(app).post('/stage').attach('attachment', Buffer.alloc(64), 'a.png')).status, 200);
});

test('validation and handler failures release capacity without changing error outcomes', async () => {
  const { app, state } = fixture({ maxActiveRequests: 1 });
  assert.equal((await request(app).post('/reject').attach('attachment', Buffer.alloc(64), 'a.png')).status, 400);
  assert.equal((await request(app).post('/hub').field('fail', 'yes').attach('attachment', Buffer.alloc(64), 'a.png')).status, 500);
  assert.equal(state.failures, 1);
  assert.equal((await request(app).post('/hub').attach('attachment', Buffer.alloc(64), 'a.png')).status, 200);
});

test('client disconnect after handler dispatch does not release its upload slot prematurely', async () => {
  const { app, state } = fixture({ maxActiveRequests: 1 }); state.gate = deferred();
  // Supertest cannot close its implicit listener after an aborted request.
  // Own this listener explicitly so the fixture itself does not leak a server.
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  try {
    const first = request(server).post('/hub').field('hold', 'yes').attach('attachment', Buffer.alloc(64), 'a.png');
    first.end(() => {}); await state.entered.promise; first.abort();
    const busy = await request(server).post('/stage').set('x-actor', '2').attach('attachment', Buffer.alloc(64), 'a.png');
    assert.equal(busy.status, 503); assert.equal(busy.body.reason, 'upload_capacity');
    state.gate.resolve(); await new Promise(resolve => setImmediate(resolve));
    assert.equal((await request(server).post('/stage').set('x-actor', '2').attach('attachment', Buffer.alloc(64), 'a.png')).status, 200);
  } finally { state.gate.resolve(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});

test('stalled bodies time out without reaching a handler, then release capacity', async () => {
  const { app, state } = fixture({ requestTimeoutMs: 80, maxActiveRequests: 1 });
  const gate = deferred();
  async function* stalled() { yield head(); await gate.promise; }
  const res = await stream(app, { chunks: stalled() }); gate.resolve();
  assert.equal(res.status, 503); assert.equal(res.body.reason, 'upload_request_timeout'); assert.equal(state.called, 0);
  assert.equal((await request(app).post('/hub').attach('attachment', Buffer.alloc(64), 'a.png')).status, 200);
});

test('malformed multipart cleanup never invokes a handler or leaks a slot', async () => {
  const { app, state } = fixture({ maxActiveRequests: 1 });
  const res = await request(app).post('/hub').set('Content-Type', `multipart/form-data; boundary=${boundary}`).send('broken body');
  assert.equal(res.status, 400); assert.equal(res.body.code, 'upload_error'); assert.equal(state.called, 0);
  assert.equal((await request(app).post('/hub').attach('attachment', Buffer.alloc(64), 'a.png')).status, 200);
});

test('disconnect while parsing releases capacity without invoking a handler', async () => {
  const { app, state } = fixture({ maxActiveRequests: 1 });
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  try {
    const entered = once(server, 'request');
    const req = http.request({ hostname: '127.0.0.1', port: server.address().port, path: '/hub', method: 'POST', headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` } });
    req.on('error', () => {}); req.write(head()); const [incoming] = await entered;
    const disconnected = deferred(); incoming.once('close', disconnected.resolve);
    req.destroy();
    // Synchronize with the server-side aborted request, not an arbitrary wait.
    await disconnected.promise;
    assert.equal(state.called, 0);
    assert.equal((await request(server).post('/hub').attach('attachment', Buffer.alloc(64), 'a.png')).status, 200);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});

test('a complete multipart boundary alone cannot dispatch before HTTP body end', async () => {
  const { app, state } = fixture();
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  try {
    const response = deferred();
    const req = http.request({ hostname: '127.0.0.1', port: server.address().port, path: '/hub', method: 'POST', headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` } }, res => { res.resume(); res.on('end', () => response.resolve(res.statusCode)); });
    req.write(head()); req.write(Buffer.alloc(64)); req.write(tail);
    await new Promise(resolve => setTimeout(resolve, 20)); assert.equal(state.called, 0);
    req.end(); assert.equal(await response.promise, 200); assert.equal(state.called, 1);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
