import test from 'node:test';
import assert from 'node:assert/strict';
import { compactCount, countPhrase } from './compactCount.js';

// Run: node --test src/main/utils/compactCount.test.mjs

test('0 to 999 are shown as they are', () => {
  for (const [value, shown] of [[0, '0'], [1, '1'], [7, '7'], [42, '42'], [999, '999']]) assert.equal(compactCount(value), shown, String(value));
});

test("the owner's examples: 1k, 1.2k, 10k, 10.2k, 103k, 1M, 1.2M", () => {
  for (const [value, shown] of [
    [1000, '1k'], [1200, '1.2k'], [10000, '10k'], [10200, '10.2k'], [103000, '103k'],
    [1000000, '1M'], [1200000, '1.2M'],
  ]) assert.equal(compactCount(value), shown, String(value));
});

test('the pattern repeats past a million (one decimal, a trailing .0 dropped)', () => {
  for (const [value, shown] of [
    [10000000, '10M'], [10200000, '10.2M'], [103000000, '103M'], [103400000, '103.4M'],
    [1000000000, '1B'], [2500000000, '2.5B'], [1000000000000, '1T'],
  ]) assert.equal(compactCount(value), shown, String(value));
});

test('it truncates and never rounds a count up', () => {
  assert.equal(compactCount(1999), '1.9k');
  assert.equal(compactCount(1050), '1k');
  assert.equal(compactCount(1099), '1k');
  assert.equal(compactCount(10299), '10.2k');
  assert.equal(compactCount(999999), '999.9k');
  assert.equal(compactCount(1999999), '1.9M');
  assert.equal(compactCount(999.9), '999');
});

test('nothing usable is a zero, never NaN or a negative', () => {
  for (const value of [undefined, null, '', 'abc', NaN, -1, -2500, Infinity, {}]) assert.equal(compactCount(value), '0', String(value));
  assert.equal(compactCount('1200'), '1.2k');
  assert.equal(compactCount(' 15 '), '15');
});

test('countPhrase names the stat with the number the eye sees', () => {
  assert.equal(countPhrase(1, 'star'), '1 star');
  assert.equal(countPhrase(0, 'star'), '0 stars');
  assert.equal(countPhrase(1200, 'view'), '1.2k views');
  assert.equal(countPhrase(3, 'reply', 'replies'), '3 replies');
});
