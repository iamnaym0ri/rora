import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';
import { normalizeVerseAvailabilityKey } from '../../src/main/utils/verseAvailability.js';

// Execute the actual identity expressions with conflicting presentation props.
// Real component/React coverage is canonical-author.html, not this AST harness.
function source(path) {
  return process.env.CP_TEST_SOURCE_REF
    ? execFileSync('git', ['show', `${process.env.CP_TEST_SOURCE_REF}:rora-frontend/src/${path}`], {encoding:'utf8'})
    : readFileSync(new URL(`../../src/${path}`, import.meta.url), 'utf8');
}
function value(path, name, bindings) {
  const tree = ts.createSourceFile(path, source(path), ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  const found = [];
  const visit = node => {
    if (ts.isVariableDeclaration(node) && node.name.getText(tree) === name && node.initializer) found.push(node.initializer.getText(tree));
    ts.forEachChild(node, visit);
  };
  visit(tree); assert.equal(found.length, 1, `${path}: unique ${name}`);
  return new Function(...Object.keys(bindings), `return (${found[0]});`)(...Object.values(bindings));
}
const paths = [
  ['blocks/features/overlays/postCuration.jsx', 'verseType'],
  ['blocks/features/chatBlock.jsx', 'verseType'],
  ['blocks/features/chatroomMembersBlock.jsx', 'verseType'],
  ['blocks/features/feedBlock.jsx', 'rawVerseType'],
  ['blocks/features/collectionAtlasBlock.jsx', 'verseType'],
  ['blocks/features/discoveryLoopBlock.jsx', 'verseType'],
  ['blocks/features/readerArchiveBlock.jsx', 'verseType'],
  ['blocks/features/grunge/postFocusBlock.jsx', 'rawVerseType'],
  ['blocks/features/overlays/boardCreation.jsx', 'verseType'],
  ['blocks/features/overlays/userDisplayOverlayBlock.jsx', 'resolvedVerseType'],
];
for (const [path, name] of paths) test(`${path}: runtime type beats recipe/layout type for self and predefined`, () => {
  for (const verseType of ['self_verse', 'aesthetics']) {
    const runtime = {verseId:138, verseType};
    const bindings = {runtime, shellRuntime:runtime, manifest:{verseType:'aesthetic_club'}, behavior:{verseType:'aesthetic_club'},
      data:{verseType:'aesthetic_club'}, verseType:'aesthetic_club', verseTypeProp:'aesthetic_club', userSubAccount:{versetype:'aesthetic_club'}, verseName:'grunge-v'};
    assert.equal(value(path, name, bindings), verseType);
  }
});
for (const path of ['blocks/features/overlays/postCuration.jsx', 'blocks/features/chatBlock.jsx', 'blocks/features/feedBlock.jsx', 'blocks/features/overlays/boardCreation.jsx']) {
  test(`${path}: canonical numeric ID beats supplied slug`, () => {
    assert.equal(value(path, 'verseId', {runtime:{verseId:138}, verseIdProp:'grunge-v'}), 138);
  });
}
test('real Verse JSX boundaries cannot be overridden by layout or route props', () => {
  const tree = ts.createSourceFile('Verse.jsx', source('Verse.jsx'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  const ids = [];
  const visit = node => {
    if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && node.tagName.getText(tree) === 'Block') {
      let props = {};
      for (const attr of node.attributes.properties) {
        if (ts.isJsxSpreadAttribute(attr)) props = {...props, verseId:'grunge-v'};
        else if (attr.name.getText(tree) === 'verseId') props.verseId = new Function('canonicalVerseId', 'payload', `return ${attr.initializer.expression.getText(tree)}`)(138, {id:'grunge-v'});
      }
      ids.push(props.verseId);
    }
    ts.forEachChild(node, visit);
  };
  visit(tree); assert.deepEqual(ids, [138,138]);
});
test('normalization retains the runtime write type, never maps a layout slug to an ID', () => {
  assert.equal(normalizeVerseAvailabilityKey('self_verse'), 'self_verse');
  assert.equal(normalizeVerseAvailabilityKey('aesthetic'), 'aesthetics');
});
