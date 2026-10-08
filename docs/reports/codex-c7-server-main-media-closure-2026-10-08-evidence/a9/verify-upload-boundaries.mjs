// HTTP multipart proof of the real production upload middleware. No .env,
// production app/auth, database, provider, dispatch, storage or message sends.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const root = new URL('../../../../', import.meta.url);
const require = createRequire(new URL('backend-logic/package.json', root));
const express = require('express'), request = require('supertest');
process.env.SUPABASE_URL = 'http://127.0.0.1:1';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'synthetic-no-network';
process.env.REDIS_URL = '';
const { uploadChat, CHAT_ATTACHMENT_LIMITS, uploadResource, uploadReliableAttachment, mapUploadError } = await import(new URL('backend-logic/middlewares/multer.js', root));
const { mediaClassForMime } = await import(new URL('backend-logic/shared/mediaClasses.js', root));
const { buildMediaAdmission } = await import(new URL('backend-logic/shared/mediaAdmission.js', root));
const manifest = JSON.parse(await readFile(new URL('./fixture-manifest.json', import.meta.url)));
const checks = [], app = express(); let handlersReached = 0;
const chat = [
  { path: '/rora/main/messages/send', source: 'backend-logic/roraArch/mainController.js', declaration: '"/messages/send"' },
  { path: '/rora/main/messages/look-into/send', source: 'backend-logic/roraArch/mainController.js', declaration: '"/messages/look-into/send"' },
  { path: '/verses/dm/message', source: 'backend-logic/verseArch/verseController.js', declaration: '"/dm/message"' },
  { path: '/verses/chat/send', source: 'backend-logic/verseArch/verseController.js', declaration: '"/chat/send"' },
];
for (const route of chat) {
  const source = await readFile(new URL(route.source, root), 'utf8');
  const line = source.split('\n').find((text) => text.includes(`router.post(${route.declaration},`));
  assert.ok(line?.includes('uploadChat.array("attachments", CHAT_ATTACHMENT_LIMITS.files)'), `production route parser identity: ${route.path}`);
  app.post(route.path, uploadChat.array('attachments', CHAT_ATTACHMENT_LIMITS.files), (_req, res) => { handlersReached++; res.json({ reached: true }); });
}
for (const [path, parser, field] of [['/local/resources', uploadResource, 'file'], ['/local/channel-hub', uploadReliableAttachment, 'attachment']]) {
  app.post(path, parser.single(field), (req, res) => {
    const object = { objectId: 'local-only', sha256: createHash('sha256').update(req.file.buffer).digest('hex'),
      mime: req.file.mimetype, class: mediaClassForMime(req.file.mimetype), bytes: req.file.buffer.length };
    const admission = buildMediaAdmission({ objects: [object], mode: 'enforce' });
    res.json({ hold: admission.hold, requiredCapabilities: admission.requiredCapabilities });
  });
}
app.use((err, _req, res, _next) => { const mapped = mapUploadError(err); res.status(mapped?.status || 500).json(mapped?.body || { code: 'unexpected' }); });
async function send(path, field, fixture) {
  const bytes = await readFile(new URL(fixture.path, import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), fixture.sha256);
  return request(app).post(path).attach(field, bytes, { filename: fixture.path.split('/').at(-1), contentType: fixture.mime });
}
for (const route of chat) {
  for (const fixture of manifest.fixtures.filter((item) => ['audio/wav', 'application/pdf', 'text/plain'].includes(item.mime))) {
    const before = handlersReached, response = await send(route.path, 'attachments', fixture);
    assert.equal(response.status, 400); assert.equal(response.body.code, 'unsupported_media_type');
    assert.equal(handlersReached, before, 'No service/message/storage handler reached');
    checks.push({ route: route.path, mime: fixture.mime, status: response.status, code: response.body.code, serviceReached: false, pass: true });
  }
  const before = handlersReached, response = await send(route.path, 'attachments', manifest.fixtures[0]);
  assert.equal(response.status, 200); assert.equal(handlersReached, before + 1);
  checks.push({ route: route.path, mime: 'image/png', status: response.status, positiveControl: true, pass: true });
}
for (const [path, field] of [['/local/resources', 'file'], ['/local/channel-hub', 'attachment']]) {
  for (const fixture of manifest.fixtures.filter((item) => ['application/pdf', 'text/plain'].includes(item.mime))) {
    const response = await send(path, field, fixture);
    assert.equal(response.status, 200);
    assert.deepEqual(response.body.hold, { stage: 'human', reason: 'unsupported_media_class' });
    assert.deepEqual(response.body.requiredCapabilities, []);
    checks.push({ route: path, mime: fixture.mime, status: response.status, hold: response.body.hold, requiredCapabilities: [], pass: true });
  }
}
await writeFile(new URL('./upload-boundaries.json', import.meta.url), JSON.stringify({
  batch: 'RORA-C7-20261008', ranAt: new Date().toISOString(), passed: checks.length,
  environment: 'Loopback ephemeral HTTP server; production multer and admission-class builder; no credentials or external dispatch.',
  limit: 'Real multipart parser boundary and class-policy proof, not full auth/controller/database or physical picker acceptance. Direct service mocks can bypass the parser; they do not describe a supported DM file type.',
  checks,
}, null, 2) + '\n');
process.stdout.write(`PASS ${checks.length}/${checks.length}: DM refusals, image controls and separate document human-review policy.\n`);
