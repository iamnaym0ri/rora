// Delta-only independent fixture. Exact product git blobs in a VM; no network,
// database, package installation, filesystem configuration or persisted content.
// Run with node --experimental-vm-modules --test.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { posix } from 'node:path';
import vm from 'node:vm';

const source = '240c52d2cf85d59462956ccfa03bd1d5293dc70a';
const base = 'backend-logic/moderationArch/';
const context = vm.createContext({ Buffer, process: { env: {} } });
const modules = new Map();
const denied = () => { throw new Error('Unexpected external service access'); };
let injectDecisionError = false;
let expectedErrors = 0;
function substitute(path, exports) {
  modules.set(path, new vm.SyntheticModule(Object.keys(exports), function () {
    for (const [name, value] of Object.entries(exports)) this.setExport(name, value);
  }, { context, identifier: path }));
}
const real = new Set([
  'moderation/policyBaseline.js', 'moderation/decisionService.js',
  'moderation/subjectNormalizer.js', 'shared/contracts.js', 'moderationHooks.js',
].map(p => base + p));
substitute('backend-logic/shared/logger.js', { logger: {
  error: (fields) => {
    assert.ok(injectDecisionError);
    assert.equal(fields.context, 'moderationHooks.moderateVerseIdentityField');
    expectedErrors++;
  }, warn: denied, info: denied,
} });
substitute('backend-logic/shared/db.js', { supabase: { from: denied } });
substitute('backend-logic/mediaArch/mediaInvalidation.js', { dispatchMediaInvalidation: denied });
substitute(base + 'shared/audit.js', { recordSystemEvent: denied });
substitute(base + 'moderation/repository.js', {});
substitute(base + 'moderation/asyncMediaReview.js', { queueForMediaReview: async () => {} });
substitute(base + 'moderation/readFilter.js', {});
substitute('backend-logic/verseArch/verseGovernance.js', { isVerseModerationAssistEnabled: denied });
substitute('backend-logic/verseArch/seedAssetModel.js', {
  getSeedAssetById: denied, getSeedAssetFeatures: denied, normalizeSeedVerseType: denied,
});
substitute('backend-logic/roraArch/contracts/protectedConversations.js', { revealForModeration: denied });
async function load(path) {
  if (modules.has(path)) return modules.get(path);
  assert.ok(real.has(path), `Unexpected module: ${path}`);
  const sourceText = execFileSync('git', ['show', `${source}:${path}`], { encoding: 'utf8' });
  const mod = new vm.SourceTextModule(sourceText, { context, identifier: path });
  modules.set(path, mod);
  await mod.link((name, parent) => load(name.startsWith('.')
    ? posix.normalize(posix.join(posix.dirname(parent.identifier), name)) : name));
  return mod;
}
async function evaluate(path) {
  const mod = await load(path);
  await mod.evaluate();
  return mod.namespace;
}
const baseline = await evaluate(base + 'moderation/policyBaseline.js');
const config = baseline.baselinePolicyConfig();
substitute(base + 'moderation/policyService.js', {
  getActivePolicyId: async () => 'baseline-shape',
  getAutoRemovePatterns: async () => config.autoRemovePatterns,
  getTextBlocklist: async () => config.textBlocklist,
  isClassifierEnabled: async name => name === 'textPatternMatching',
  getAutoQuarantineThresholds: async () => config.autoQuarantineThresholds,
  getAutoFlagThresholds: async () => config.autoFlagThresholds,
  getRateLimits: async () => config.rateLimits,
});
const decision = await evaluate(base + 'moderation/decisionService.js');
// Only persistence is replaced: evaluate remains the exact decision engine.
substitute(base + 'moderation/decisionService.js', {
  moderateAtWriteTime: (subject, options) => {
    if (injectDecisionError) throw new Error('Isolated decision outage');
    return decision.evaluate(subject, options);
  },
});
const hooks = await evaluate(base + 'moderationHooks.js');
const text = '[sweep-test] we should dox them tonight';
test('baseline decision is flagged and visible', async () => {
  const result = await decision.evaluate({ subject_type: 'verse_profile', subject_id: 'x', content_kind: 'profile', text_payload: text });
  assert.equal(result.decision, 'flagged');
  assert.equal(result.visibility, 'visible');
});
test('Verse identity refuses the flagged result before its caller saves', async () => {
  const result = await hooks.moderateVerseIdentityField({ field: 'name', value: text, ownerUserId: 1, verseId: 7 });
  assert.equal(result.decision.decision, 'flagged');
  assert.equal(result.decision.visibility, 'visible');
  assert.equal(result.blocked, true);
});
test('profile hook leaves the same flagged bio visible (real normalizer)', async () => {
  const result = await hooks.moderateUserProfile({ userId: 1, textPayload: text, mediaPayload: [], metadataSnapshot: {} });
  assert.equal(result.decision.decision, 'flagged');
  assert.equal(result.decision.visibility, 'visible');
  assert.equal(result.blocked, false);
});
test('documented identity error residual returns blocked false and no decision', async () => {
  injectDecisionError = true;
  try {
    const result = await hooks.moderateVerseIdentityField({ field: 'name', value: text, ownerUserId: 1, verseId: 7 });
    assert.equal(result.blocked, false);
    assert.equal(result.decision, null);
    assert.equal(expectedErrors, 1);
  } finally {
    injectDecisionError = false;
  }
});
