// Execute the exact unchanged scanner on immutable Git bytes without checkout edits.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { registerHooks, syncBuiltinESMExports } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = process.cwd();
const source = '1d4f0f5a5901819772188768c8caf825f8f3a996';
const base = 'f3f5a86179d1d9f9bfdb546a99e2d1d085192c27';
const oldClient = '8c98051d0a7a0ff542072ba0e45e53c285f914c7';
const peer = 'e47ce6143a91a740a8b28a8b3afe03f43930e111';
const scannerPath = 'backend-logic/tests/commandPanelFreeze/intentSurface.mjs';
const pathsPath = 'backend-logic/tests/commandPanelFreeze/paths.mjs';
const freezePath = 'backend-logic/tests/commandPanelFreeze/frozen/intent-surface.json';
const navPath = 'rora-frontend/src/verseNav.jsx';
const blob = (ref, path) => execFileSync('git', ['show', `${ref}:${path}`], { cwd: root });
const modules = new Map([scannerPath, pathsPath].map(path => [
  pathToFileURL(resolve(root, path)).href, blob(source, path).toString('utf8'),
]));
let selected = oldClient;
const originalRead = fs.readFileSync;
fs.readFileSync = function(path, options) {
  const target = path instanceof URL ? fileURLToPath(path) : path;
  if (typeof target === 'string' && resolve(target) === resolve(root, navPath)) {
    const bytes = blob(selected, navPath);
    const encoding = typeof options === 'string' ? options : options?.encoding;
    return encoding ? bytes.toString(encoding) : bytes;
  }
  return originalRead.call(this, path, options);
};
syncBuiltinESMExports();
const hooks = registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('file:') || specifier.startsWith('.')) {
    const url = new URL(specifier, context.parentURL).href;
    if (modules.has(url)) return { url, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}, load(url, context, nextLoad) {
  if (modules.has(url)) return { format: 'module', source: modules.get(url), shortCircuit: true };
  return nextLoad(url, context);
} });
try {
  const { extractIntentCases } = await import(pathToFileURL(resolve(root, scannerPath)).href);
  const before = extractIntentCases();
  selected = peer;
  const after = extractIntentCases();
  const stripLine = ({ line, ...rest }) => rest;
  const previous = before.arms.map(stripLine);
  const current = after.arms.map(stripLine);
  const changed = current.filter((arm, i) => JSON.stringify(arm) !== JSON.stringify(previous[i]));
  assert.equal(changed.length, 1);
  assert.deepEqual(changed[0].intents, ['OPEN_POST_MODAL']);
  const expected = JSON.parse(blob(source, freezePath));
  const oldExpected = JSON.parse(blob(base, freezePath));
  const stripMetadata = ({ line, bodyChars, ...rest }) => rest;
  assert.deepEqual(current.map(stripMetadata), expected.arms.map(stripMetadata));
  assert.deepEqual(previous.map(stripMetadata), oldExpected.arms.map(stripMetadata));
  assert.throws(() => assert.deepEqual(current.map(stripMetadata), oldExpected.arms.map(stripMetadata)), assert.AssertionError);
  const oldArm = before.arms.find(arm => arm.intents.includes('OPEN_POST_MODAL'));
  const newArm = after.arms.find(arm => arm.intents.includes('OPEN_POST_MODAL'));
  assert.deepEqual(stripLine(newArm), stripLine(expected.arms.find(arm => arm.intents.includes('OPEN_POST_MODAL'))));
  assert.deepEqual(stripLine(oldArm), stripLine(oldExpected.arms.find(arm => arm.intents.includes('OPEN_POST_MODAL'))));
  const metadataDifferences = (derived, frozen) => derived.flatMap((arm, i) =>
    arm.bodyChars === frozen[i].bodyChars ? [] : [{ intents: arm.intents, derived: arm.bodyChars, frozen: frozen[i].bodyChars }]);
  const carriedBodyChars = metadataDifferences(current, expected.arms);
  assert.deepEqual(carriedBodyChars, metadataDifferences(previous, oldExpected.arms));
  const result = {
    source, base, peer, oldClient, proofScope: 'Exact unchanged scanner executed with Git-only input overlay; no product files copied or edited.',
    scannerSha256: createHash('sha256').update(blob(source, scannerPath)).digest('hex'),
    oldArm, newArm, derivedArmsCompared: current.length,
    positiveAllArmHashesAndBehaviorMatch: true,
    changedArmAllFieldsExceptLineMatch: true,
    carriedBodyCharsMetadataDifferences: carriedBodyChars,
    oldBaselineNegativeOnlyChangedArm: changed[0].intents,
    lineMetadataPreservedInFold: true,
    fullFreezeSuiteRerun: false,
  };
  fs.writeFileSync(new URL('./scanner-verification.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
  process.stdout.write(`PASS: ${current.length} derived arms match; only OPEN_POST_MODAL changes; old baseline rejected; new hash ${newArm.bodyHash}/${newArm.bodyChars}.\n`);
} finally {
  hooks.deregister();
  fs.readFileSync = originalRead;
  syncBuiltinESMExports();
}
