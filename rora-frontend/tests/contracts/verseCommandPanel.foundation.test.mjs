import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { commandOutcome, intentOutcome, isSilentCommandOutcome } from '../../src/commands/commandOutcome.js';
import { accepted, cancelled, failed } from '../../src/commands/commandResult.js';
import { sourceFunction, fixture, errorFrom } from './cpSourceHarness.mjs';
const noop = () => {};

test('S2-8 role removal unavailable is definite and names the unchanged result', () => {
  const result = commandOutcome({ response: { status: 503, data: { code: 'ROLE_REMOVAL_UNAVAILABLE', reason: 'holder_clear_requires_upgrade' } } });
  assert.equal(result.outcomeState, 'unavailable');
  assert.match(result.message, /isn’t available yet. Nothing was changed/);
  assert.doesNotMatch(result.message, /Saved|Done|Try again/);
});

for (const [state, args] of [
  ['navigated', { navigated: true }],
  ['confirmed', { response: { status: 200, data: { changed: false } } }],
  ['refused_invalid', { error: errorFrom(fixture('resources.refused.managed')) }],
  ['refused_permission', { error: errorFrom(fixture('resources.refused.permission')) }],
  ['stale', { response: { status: 409, data: { code: 'READER_STALE_WRITE' } } }],
  ['pending_review', { response: { status: 202, data: fixture('resources.create.pdf.pending-review').body } }],
  ['partial', { response: { status: 202, data: { ...fixture('resources.create.partial').body, pending: true } } }],
  ['unavailable', { response: { status: 503, data: { code: 'NOT_AVAILABLE' } } }],
  ['uncertain', { error: new Error('Response lost') }],
  ['uncertain', { response: { status: 503, data: {} } }],
]) test(`C6-S2-RS precedence: ${state} ${JSON.stringify(args).slice(0,60)}`, () => {
  assert.equal(commandOutcome(args).outcomeState, state);
});
test('wire secrets do not enter command outcomes', () => {
  const result = commandOutcome({ response: { status: 200, data: { token: 'fixture-private', privateUrl: 'fixture-secret' } } });
  assert.doesNotMatch(JSON.stringify(result), /fixture-private|fixture-secret|privateUrl|token/);
});
test('role_removed names the vanished role and recovery; rank refusal is understandable', () => {
  assert.match(commandOutcome({ response: { status: 409, data: { reason: 'role_removed' } } }).message, /role was just removed.*Reload/i);
  assert.match(commandOutcome({ response: { status: 403, data: { reason: 'rank_peer_or_higher' } } }).message, /owner.*moderator/i);
});
test('navigation and cancellation are silent; pending and refusal are not', () => {
  assert.equal(isSilentCommandOutcome(intentOutcome(accepted())), true);
  assert.equal(isSilentCommandOutcome(intentOutcome(cancelled())), true);
  assert.equal(isSilentCommandOutcome(intentOutcome(failed('denied', 'Not permitted'))), false);
  assert.equal(isSilentCommandOutcome(commandOutcome({ response: { status: 202, data: { pending: true } } })), false);
});
test('a refused held upload never claims it is being checked or published', () => {
  const result = commandOutcome({ response: { status: 202, data: { pending: true, _moderation: { admission: { state: 'refused' } } } } });
  assert.match(result.message, /not accepted/i);
  assert.doesNotMatch(result.message, /Being checked|Published|Saved/);
});

const Sheet = sourceFunction('main/mobile/MobileOverlayPrimitives.jsx', 'MobileBottomSheet', {
  React, useRef: value => ({ current: value }), useState: value => [value, noop], useEffect: noop, useLayoutEffect: noop,
  useMobileOverlayRoot: () => ({ ready: true, mountNode: null }), useAnchoredSheetKeyboard: noop,
  useModalFocus: noop, useBodyScrollLock: noop, useSheetHandle: () => ({}),
  renderInMobileOverlayRoot: element => element, cx: (...parts) => parts.filter(Boolean).join(' '), X: () => null, SHEET_EXIT_MS: 200,
});
for (const expanded of [false,true]) test(`Q13 Main default label and markup unchanged: expanded=${expanded}`, () => {
  const props = { open: true, expandable: true, resizeWithHandle: true, expanded, title: 'Discussion' };
  const before = renderToStaticMarkup(React.createElement(Sheet, props));
  assert.match(before, new RegExp(`aria-label="${expanded ? 'Collapse' : 'Expand'} discussion"`));
  const sections = renderToStaticMarkup(React.createElement(Sheet, { ...props, handleLabel: 'sections' }));
  assert.equal(sections.replaceAll(`${expanded ? 'Collapse' : 'Expand'} sections`, `${expanded ? 'Collapse' : 'Expand'} discussion`), before);
});
test('Q13 a nonexpandable sheet still says Close overlay', () => {
  const html = renderToStaticMarkup(React.createElement(Sheet, { open: true, handleLabel: 'sections' }));
  assert.doesNotMatch(html, /Expand sections|Collapse sections/);
});
