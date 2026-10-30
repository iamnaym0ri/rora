import test from 'node:test';
import assert from 'node:assert/strict';
import { settingRestriction, settingsPolicyMeta, settingRefusal, rememberSettingRefusal, restoreSettingValue } from './settingRestrictions.js';

const path = 'privacy.directMessagePolicy';
const minorMode = { active: true, limits: { [path]: ['friends', 'none'], 'verseSystem.data.allowPersonalization': [false] } };
const fail = (data, status = 409) => ({ response: { status, data } });
test('server limits keep alternatives visible but unavailable; adults and legacy reads stay compatible', () => {
  const policy = settingRestriction({ minorMode }, path);
  assert.equal(policy.permits('everyone'), false);
  assert.equal(policy.permits('friends'), true);
  assert.equal(policy.permits('none'), true);
  assert.equal(settingRestriction({ minorMode }, 'verseSystem.data.allowPersonalization').permits(true), false);
  assert.equal(settingRestriction({ minorMode }, 'verseSystem.data.allowPersonalization').permits(false), true);
  for (const meta of [{}, { minorMode: { active: false, limits: {} } }]) assert.equal(settingRestriction(meta, path).permits('everyone'), true);
});
test('an unavailable policy freezes its fields but does not invent an age or limit unrelated fields', () => {
  const meta = { minorMode: { active: null, state: 'unavailable' } };
  assert.equal(settingRestriction(meta, path).permits('friends'), false);
  assert.equal(settingRestriction(meta, 'appearance.theme').permits('light'), true);
  assert.match(settingRestriction(meta, path).message, /Reload/);
});
test('PATCH omission retains limits; a new explicit adult GET clears them', () => {
  const previous = { minorMode };
  assert.equal(settingsPolicyMeta({}, previous).minorMode, minorMode);
  const adult = settingsPolicyMeta({ minorMode: { active: false, limits: {} } });
  assert.equal(settingRestriction(adult, path).permits('everyone'), true);
});
test('only a matching sent field and exact 409 refusal becomes a policy error', () => {
  const data = { code: 'setting_limited_by_minor_mode', key: path, allowed: ['friends', 'none'] };
  const patch = { privacy: { directMessagePolicy: 'everyone' } };
  assert.equal(settingRefusal(fail(data), patch).keyPath, path);
  for (const status of [400, 403, 422, 500]) assert.equal(settingRefusal(fail(data, status), patch), null);
  for (const key of ['appearance.theme', '__proto__.value', 'privacy.constructor.value', null]) assert.equal(settingRefusal(fail({ ...data, key }), patch), null);
  assert.equal(settingRefusal(fail({ ...data, code: 'unknown' }), patch), null);
  assert.equal(settingRefusal(fail(null), patch), null);
});
test('a refused parent control remembers typed boolean values and ignores supplied copy', () => {
  const key = 'verseSystem.data.allowPersonalization';
  const refusal = settingRefusal(fail({ code: 'setting_locked_by_parent', key, lockedTo: false, message: 'untrusted-copy' }), { verseSystem: { data: { allowPersonalization: true } } });
  const policy = settingRestriction(rememberSettingRefusal({}, refusal), key);
  assert.equal(policy.permits(false), true);
  assert.equal(policy.permits('false'), false);
  assert.equal(policy.permits(true), false);
  assert.equal(policy.message, 'Your linked parent set this setting.');
});
test('a rejected field restores its saved value without dropping a sibling or another section draft', () => {
  const draft = { privacy: { directMessagePolicy: 'everyone', profileVisibility: 'private' }, appearance: { theme: 'light' } };
  const restored = restoreSettingValue(draft, { privacy: { directMessagePolicy: 'friends' } }, path);
  assert.deepEqual(restored, { privacy: { directMessagePolicy: 'friends', profileVisibility: 'private' }, appearance: { theme: 'light' } });
  assert.equal(draft.privacy.directMessagePolicy, 'everyone');
  const verse = { verseSystem: { data: { allowPersonalization: true, allowTasteLearning: true } } };
  assert.deepEqual(restoreSettingValue(verse, { verseSystem: { data: { allowPersonalization: false } } }, 'verseSystem.data.allowPersonalization'), { verseSystem: { data: { allowPersonalization: false, allowTasteLearning: true } } });
});
test('malformed limits never become enabled choices; false is not absent', () => {
  const key = 'verseSystem.data.allowPersonalization';
  assert.equal(settingRestriction({ minorMode: { active: true, limits: { [key]: ['false'] } } }, key).permits(false), false);
  for (const allowed of [null, {}, ['friends', {}]]) assert.equal(settingRestriction({ minorMode: { active: true, limits: { [path]: allowed } } }, path).permits('everyone'), false);
  const refusal = settingRefusal(fail({ code: 'setting_locked_by_parent', key, lockedTo: false }), { verseSystem: { data: { allowPersonalization: false } } });
  assert.ok(refusal);
});
