import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionBoundary } from '../../platform/sessionBoundary.js';
import { createParentLinkChanges } from './parentLinkChanges.js';
import { reconcileSettingsDraft } from './settingsRefresh.js';
import { settingRestriction } from './settingRestrictions.js';
const linkId = '22222222-2222-4222-8222-222222222222';
const notice = () => ({ id: 'event:1', created_at: '2026-10-30T00:00:00Z', event_type: 'platform_notice', nav_target: { route: 'parent_link', id: linkId }, action_payload: { kind: 'parent_link_ended', linkId, settings: { bypass: true } } });
test('notice delivery is current-account/current-generation only and payload never supplies authority', () => {
  const boundary = createSessionBoundary(); boundary.reset(999); const bus = createParentLinkChanges(boundary), seen = [];
  const generation = boundary.capture(); bus.subscribe(999, event => seen.push(event));
  bus.observe(30, generation, [notice()]); bus.observe(999, generation - 1, [notice()]); assert.equal(seen.length, 0);
  bus.observe(999, generation, [notice(), notice()]); assert.equal(seen.length, 1);
  assert.deepEqual(seen[0], { kind: 'ended', linkId, origin: null });
  boundary.reset(999); bus.observe(999, generation, [notice()]); assert.equal(seen.length, 1);
  bus.subscribe(999, event => seen.push(event)); bus.observe(999, boundary.capture(), [notice()]); assert.equal(seen.length, 2);
});
test('unknown notice kind, wrong target and malformed JSON never trigger an invalidation', () => {
  const boundary = createSessionBoundary(); boundary.reset(999); const bus = createParentLinkChanges(boundary), seen = [];
  bus.subscribe(999, event => seen.push(event));
  for (const patch of [{ event_type: 'direct_message_received' }, { action_payload: '{bad' }, { nav_target: { route: 'parent_link', id: 'wrong' } }, { action_payload: { kind: 'parent_link_made_up', linkId } }]) bus.observe(999, boundary.capture(), [{ ...notice(), ...patch }]);
  assert.equal(seen.length, 0);
  assert.equal(bus.publish(999, boundary.capture(), { kind: 'ended', linkId: '../x' }), false);
});
test('data-free hints carry origin for self-loop suppression and unsubscribe retires listeners', () => {
  const boundary = createSessionBoundary(); boundary.reset(999); const bus = createParentLinkChanges(boundary), seen = [];
  const origin = {}; const off = bus.subscribe(999, event => seen.push(event));
  bus.publish(999, boundary.capture(), { kind: 'controls_changed', linkId, origin }); assert.equal(seen[0].origin, origin);
  off(); bus.publish(999, boundary.capture()); assert.equal(seen.length, 1);
});
test('fresh settings merge preserves dirty siblings and applies fresh untouched values', () => {
  const before = { account: { name: 'Before' }, privacy: { profileVisibility: 'friends', showOnlineStatus: true }, picks: [1] };
  const draft = { account: { name: 'Unsent' }, privacy: { profileVisibility: 'friends', showOnlineStatus: false }, picks: [2, 3] };
  const incoming = { account: { name: 'Server' }, privacy: { profileVisibility: 'private', showOnlineStatus: true }, picks: [4] };
  const result = reconcileSettingsDraft(before, draft, incoming, {});
  assert.deepEqual(result.draft, { account: { name: 'Unsent' }, privacy: { profileVisibility: 'private', showOnlineStatus: false }, picks: [2, 3] });
  assert.deepEqual(result.adjusted, []);
});
test('new policy replaces only disallowed dirty fields; known parent lock and minor limits both apply', () => {
  const before = { privacy: { directMessagePolicy: 'friends', showOnlineStatus: true }, appearance: { theme: 'dark' } };
  const draft = { privacy: { directMessagePolicy: 'everyone', showOnlineStatus: true }, appearance: { theme: 'light' } };
  const incoming = { ...before, privacy: { ...before.privacy, directMessagePolicy: 'none' } };
  const result = reconcileSettingsDraft(before, draft, incoming, { minorMode: { limits: { 'privacy.directMessagePolicy': ['none'] } } });
  assert.equal(result.draft.privacy.directMessagePolicy, 'none'); assert.equal(result.draft.appearance.theme, 'light');
  assert.deepEqual(result.adjusted, ['privacy.directMessagePolicy']);
  const parent = reconcileSettingsDraft(before, draft, incoming, { settingRestrictions: { 'privacy.directMessagePolicy': { allowed: ['none'] } } });
  assert.equal(parent.draft.privacy.directMessagePolicy, 'none');
});
test('missing keys do not resurrect old data; policy-refresh pending/failed cannot enable a choice', () => {
  const result = reconcileSettingsDraft({ account: { name: 'Old' } }, { account: { name: 'Draft' }, injected: true }, { account: {} }, {});
  assert.deepEqual(result.draft, { account: {} });
  for (const policyRefresh of ['pending', 'failed']) assert(!settingRestriction({ policyRefresh }, 'appearance.theme').permits('light'));
});
