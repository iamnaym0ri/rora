// Reproduce only the affected historical source assertion against immutable
// sources. No checkout, database connection, environment or source mutation.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const testPath = 'backend-logic/tests/showcaseCanonicalRuntimeContract.mjs';
const servicePath = 'backend-logic/verseArch/recipes/showcaseRuntimeService.js';
const currentTest = readFileSync(testPath, 'utf8');
const marker = 'await check("the read model performs no feed side effects", () => {\n';
const start = currentTest.indexOf(marker) + marker.length;
assert(start >= marker.length);
const assertion = currentTest.slice(start, currentTest.indexOf('\n});', start));
const run = new Function('assert', 'serviceSrc', assertion);
const revisions = ['8de78a8b100e91055ed02401c9864bdb53af21c2', '2fb0be782b152b83553d5304c053738dc10a3dad', 'working-tree'];
const observations = revisions.map(revision => {
  const read = path => revision === 'working-tree' ? readFileSync(path, 'utf8')
    : execFileSync('git', ['show', `${revision}:${path}`], { encoding: 'utf8' });
  assert.equal(read(testPath), currentTest, 'test source must match the immutable baseline');
  const source = read(servicePath);
  let failure;
  try { run(assert, source); } catch (error) { failure = { message: error.message, expected: error.expected, actual: error.actual }; }
  assert(failure, 'the recorded historical assertion must still fail');
  return { revision, serviceSha256: createHash('sha256').update(source).digest('hex'), failure };
});
assert.deepEqual(observations[0].failure, observations[1].failure);
assert.deepEqual(observations[0].failure, observations[2].failure);
const result = { testPath, testSha256: createHash('sha256').update(currentTest).digest('hex'),
  assertion: 'the read model performs no feed side effects',
  method: 'Execute the unchanged exact assertion body against git-show R12, previous server-source and candidate service bytes; not a full historical-suite run.',
  observations, sameFailure: true,
  explanation: 'The historical scanner expects create_showcase_comment_v1 inline. R12 already routes that call through discussionOperation.js; continuation adds no RPC or mutation.' };
writeFileSync('docs/reports/main-batch4/server/evidence/native-replies-canonical-baseline.json', JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify({ sameFailure: true, revisions, actual: observations[0].failure.actual }) + '\n');
