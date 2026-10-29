// CHILD-SAFETY-L1: this file tests other upload behaviour, so the known-content
// stage clears every upload here (tests/childSafetyL1*.test.mjs prove the stage).
import { __setKnownContentStageForTests, __passThroughKnownContentStageForTests } from "../mediaArch/knownContent/admissionStage.js";
__setKnownContentStageForTests(__passThroughKnownContentStageForTests());
import sharp from 'sharp';
const validPng=await sharp({create:{width:2,height:2,channels:3,background:'red'}}).png().toBuffer();
const otherPng=await sharp({create:{width:2,height:2,channels:3,background:'blue'}}).png().toBuffer();
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.SUPABASE_URL = 'https://example.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'synthetic-test-only';
const { uploadOperatorMedia } = await import('../shared/operatorMediaUpload.js');

test('operator import remains independent and cannot create a copyright approval', async () => {
  const writes = [], uploads = [];
  const client = {
    from: table => ({ insert: async row => { writes.push({ table, row }); return { error: null }; } }),
    storage: { getBucket: async () => ({ data: { public: false } }), from: () => ({ upload: async (...args) => { uploads.push(args); return { error: null }; } }) },
  };
  const result = await uploadOperatorMedia({ file: { originalname: 'synthetic.png', mimetype: 'image/png', buffer: validPng }, bucket: 'test', folder: 'editorial-seeds/test' }, client);
  assert.equal(writes.length, 1); assert.equal(writes[0].table, 'owned_media_objects');
  assert.equal(writes[0].row.audience, 'independent'); assert.equal(writes[0].row.owner_user_id, null);
  assert.equal(writes[0].row.provenance, 'operator-source-import'); assert.equal(uploads.length, 1);
  assert.equal(result.mediaId, writes[0].row.id);
});
