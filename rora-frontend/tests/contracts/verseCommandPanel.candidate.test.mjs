import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';
import { sourceFunction } from './cpSourceHarness.mjs';
import { CAPABILITY_DESCRIPTORS, VERSE_CAPABILITY, resolveActorCapabilities, resolveVerseActor } from '../../src/commands/verseAuthority.js';

const resources = 'blocks/features/commandPanelResourcesSection.jsx';
function source(path) {
  return process.env.CP_TEST_SOURCE_REF
    ? execFileSync('git', ['show', `${process.env.CP_TEST_SOURCE_REF}:rora-frontend/src/${path}`], { encoding: 'utf8' })
    : readFileSync(new URL('../../src/' + path, import.meta.url), 'utf8');
}
function editHandler(bindings) {
  const tree = ts.createSourceFile('resources.jsx', source(resources), ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  let handler;
  function visit(n) {
    if (ts.isJsxOpeningElement(n) && n.attributes.properties.some(p => p.name?.text === 'data-role' && p.initializer?.text === 'resource-edit-open')) {
      handler = n.attributes.properties.find(p => p.name?.text === 'onClick').initializer.expression.getText(tree);
    }
    ts.forEachChild(n, visit);
  }
  visit(tree);
  const openEdit = handler === 'openEdit' ? sourceFunction(resources, 'openEdit', bindings) : undefined;
  return new Function(...Object.keys(bindings), 'openEdit', `return (${handler});`)(...Object.values(bindings), openEdit);
}

// Statement regressions now live in statementRealEntry.test.mjs. The original
// synthetic builder_config-only fixture hid the real entry/response contract.

test('resource: Edit starts at top, then Back restores detail and original page-2 list anchors separately', () => {
  const scroll = { scrollTop: 725 }, detailReturn = { current: null }, origin = { current: { focus() {} } }, listScroll = { current: 410 };
  const editButton = { focus() {} }, pageRef = { current: { closest: () => scroll } }, frames = [];
  let editOpen = false;
  const bindings = { pageRef, detailReturn, document: { activeElement: editButton }, setEditOpen: value => { editOpen = value; },
    requestAnimationFrame: cb => frames.push(cb), rememberOrigin: () => { origin.current = editButton; listScroll.current = scroll.scrollTop; } };
  editHandler(bindings)(); frames.splice(0).forEach(cb => cb());
  assert.equal(editOpen, true); assert.equal(scroll.scrollTop, 0, 'new edit task must reveal its heading');
  assert.equal(listScroll.current, 410, 'detail editor must not replace original list anchor');
  const close = () => sourceFunction(resources, 'closePage', { ...bindings, editOpen, origin, listScroll, selected: {}, setFormError() {}, setOperationNotice() {}, setEditForm() {}, setMode() {}, setForm() {}, newForm: () => ({}), setSelectedId() {}, setDetail() {}, onExit: null })();
  close(); frames.splice(0).forEach(cb => cb()); assert.equal(scroll.scrollTop, 725); assert.equal(editOpen, false);
  close(); frames.splice(0).forEach(cb => cb()); assert.equal(scroll.scrollTop, 410);
});

test('Reader About labels the existing member capability without granting it or changing other recipes', () => {
  const React = { createElement: (type, props, ...children) => ({ type, props, children }) };
  const aboutCapabilityLabel = source('commands/commandInformation.js').includes('function aboutCapabilityLabel')
    ? sourceFunction('commands/commandInformation.js', 'aboutCapabilityLabel', { VERSE_CAPABILITY }) : (_, __, fallback) => fallback;
  const Component = sourceFunction('blocks/features/commandPanelAudienceSections.jsx', 'MemberCapabilities', { React, VERSE_CAPABILITY, CAPABILITY_DESCRIPTORS, resolveActorCapabilities, aboutCapabilityLabel, AudienceCardHeader: 'header', KeyRound: 'key', BadgeCheck: 'check', roleLabel: () => 'Member' });
  const member = resolveVerseActor({ viewerUserId: 30, ownerUserId: 31, membership: { role: 'member', status: 'active' } });
  const reader = JSON.stringify(Component({ actor: member, recipeKey: 'reader' }));
  assert.match(reader, /Comment on Reader works/); assert.doesNotMatch(reader, /Post in Verse chat/);
  for (const recipeKey of ['channel_hub', 'showcase_wall', undefined]) assert.match(JSON.stringify(Component({ actor: member, recipeKey })), /Post in Verse chat/);
  const visitor = resolveVerseActor({ viewerUserId: 30, ownerUserId: 31, membership: null });
  assert.doesNotMatch(JSON.stringify(Component({ actor: visitor, recipeKey: 'reader' })), /Comment on Reader works/);
  assert.equal(CAPABILITY_DESCRIPTORS[VERSE_CAPABILITY.CHAT_WRITE].label, 'Post in Verse chat');
});
