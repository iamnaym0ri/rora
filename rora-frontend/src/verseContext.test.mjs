import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  VerseContext, useVerseManifest, useVerseBlockMode, useVerseRegionPolicy,
  useVerseBlockAdaptation, useVerseCapabilities, useVerseSupportAttachment,
} from './verseContext.js';

function read(context, selector) {
  let result;
  function Probe() { result = selector(); return null; }
  renderToStaticMarkup(createElement(VerseContext.Provider, { value: context }, createElement(Probe)));
  return result;
}

const regionPolicy = { shape: 'columns', regions: [{ id: 'center', role: 'reading', priority: 'primary', density: 'quiet' }], acceptedBlockRoles: ['body'], sharedDataHints: ['works'] };
const manifest = { kind: 'self-verse', runtime: { regionPolicy, archetype: 'archive' }, capabilities: ['read'] };

test('predefined blocks remain sealed even when adaptive data is present', () => {
  const context = { verseManifest: { ...manifest, kind: 'predefined' }, verseSupportAttachment: { id: 1 } };
  assert.equal(read(context, useVerseBlockMode), 'predefined');
  assert.equal(read(context, useVerseRegionPolicy), null);
  assert.equal(read(context, useVerseCapabilities), null);
  assert.equal(read(context, useVerseSupportAttachment), null);
  const adaptation = read(context, () => useVerseBlockAdaptation('center'));
  assert.equal(adaptation.blockMode, 'predefined');
  assert.equal(adaptation.regionId, 'center');
  assert.equal(adaptation.archetype, null);
  assert.deepEqual(adaptation.acceptedBlockRoles, []);
});

test('self Verse selectors preserve declared policy, capabilities and support precedence', () => {
  const context = { verseManifest: manifest, verseSupportAttachment: { id: 'context' }, rawPayload: { supportAttachment: { id: 'raw' } } };
  assert.equal(read(context, useVerseRegionPolicy), regionPolicy);
  assert.equal(read(context, useVerseCapabilities), manifest.capabilities);
  assert.deepEqual(read(context, useVerseSupportAttachment), { id: 'context' });
  const adaptation = read(context, () => useVerseBlockAdaptation('center'));
  assert.equal(adaptation.regionRole, 'reading');
  assert.equal(adaptation.regionDensity, 'quiet');
  assert.equal(adaptation.archetype, 'archive');
});

test('legacy raw manifests and runtime blockMode still select self Verse data', () => {
  for (const rawPayload of [{ manifest }, { verse: { manifest } }]) {
    const context = { rawPayload: { ...rawPayload, supportAttachment: { id: 'raw' } } };
    assert.equal(read(context, useVerseManifest), manifest);
    assert.equal(read(context, useVerseBlockMode), 'self_verse');
    assert.deepEqual(read(context, useVerseSupportAttachment), { id: 'raw' });
  }
  assert.equal(read({ verseManifest: { kind: 'predefined', runtime: { blockMode: 'self_verse' } } }, useVerseBlockMode), 'self_verse');
});

test('explicit null manifest wins over legacy payload and absence stays inert', () => {
  for (const context of [{}, { verseManifest: null, rawPayload: { manifest } }]) {
    assert.equal(read(context, useVerseManifest), null);
    assert.equal(read(context, useVerseBlockMode), 'predefined');
    assert.equal(read(context, useVerseRegionPolicy), null);
  }
});

test('optional support accessor stays safe outside a provider; required selectors still throw', () => {
  assert.equal(read(null, useVerseSupportAttachment), null);
  for (const selector of [useVerseManifest, useVerseBlockMode, useVerseRegionPolicy, useVerseCapabilities, () => useVerseBlockAdaptation('center')]) {
    assert.throws(() => read(null, selector), /must be used inside VerseContext.Provider/);
  }
});
