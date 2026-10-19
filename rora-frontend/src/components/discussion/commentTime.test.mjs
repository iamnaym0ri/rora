import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCommentAge } from './commentTime.js';

test('comment ages cross each boundary and remain weeks through week four', () => {
  const now = new Date(2026, 9, 17, 12).getTime();
  for (const [age, expected] of [[0,'1s'],[1,'1s'],[59,'59s'],[60,'1m'],[3599,'59m'],[3600,'1h'],[86399,'23h'],[86400,'1d'],[604799,'6d'],[604800,'1w'],[2419200,'4w'],[3023999,'4w']]) {
    assert.equal(formatCommentAge(new Date(now - age * 1000).toISOString(), now), expected);
  }
  assert.equal(formatCommentAge(new Date(2026, 0, 1).toISOString(), now), '1 Jan');
  assert.equal(formatCommentAge(new Date(2025, 11, 14).toISOString(), now), '14 Dec 2025');
  assert.equal(formatCommentAge(new Date(now + 10000).toISOString(), now), '1s');
  assert.equal(formatCommentAge('invalid', now), '');
  assert.equal(formatCommentAge(null, now), '');
});
