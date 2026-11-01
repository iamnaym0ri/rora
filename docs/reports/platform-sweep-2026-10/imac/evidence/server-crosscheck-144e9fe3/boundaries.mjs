// Offline review fixture. Run with node --experimental-vm-modules --test.
// Product modules are exact git blobs. Only service boundaries are substituted;
// no filesystem configuration, database, network or package installation is used.
import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as assertions from 'node:assert/strict';
import * as testing from 'node:test';
import { execFileSync } from 'node:child_process';
import { posix } from 'node:path';
import vm from 'node:vm';

const source = '144e9fe3e376e7a6164297aee0cd55a27b37173a';
const base = 'backend-logic/moderationArch/';
const blob = (path) => execFileSync('git', ['show', `${source}:${path}`], { encoding: 'utf8' });
const context = vm.createContext({ Buffer, process: { env: {} } });
const modules = new Map();
function substitute(path, exports) {
  const mod = new vm.SyntheticModule(Object.keys(exports), function () {
    for (const [name, value] of Object.entries(exports)) this.setExport(name, value);
  }, { context, identifier: path });
  modules.set(path, mod);
}
const denied = () => { throw new Error('External service boundary invoked'); };
const real = new Set([
  'backend-logic/middlewares/csrfDoubleSubmit.js',
  'docs/reports/platform-sweep-2026-10/server/evidence/a/csrf-boundary.test.mjs',
  ...['moderation/policyBaseline.js', 'moderation/publicationGate.js',
    'moderation/recipePublicationText.js', 'moderation/decisionService.js',
    'shared/contracts.js', 'moderationHooks.js'].map(p => base + p),
]);
substitute('node:crypto', { ...crypto, default: crypto });
substitute('node:assert/strict', { ...assertions, default: assert });
substitute('node:test', testing);
substitute('backend-logic/shared/logger.js', { logger: { error: denied, warn: denied, info: denied } });
substitute('backend-logic/shared/db.js', { supabase: { from: denied } });
substitute('backend-logic/mediaArch/mediaInvalidation.js', { dispatchMediaInvalidation: denied });
substitute(base + 'shared/audit.js', { recordSystemEvent: denied });
substitute(base + 'moderation/repository.js', {});
substitute(base + 'moderation/asyncMediaReview.js', { queueForMediaReview: async () => {} });
substitute(base + 'moderation/readFilter.js', {});
substitute(base + 'moderation/subjectNormalizer.js', {});
substitute('backend-logic/verseArch/verseGovernance.js', { isVerseModerationAssistEnabled: denied });
async function load(path) {
  if (modules.has(path)) return modules.get(path);
  assert.ok(real.has(path), `Unexpected module: ${path}`);
  const mod = new vm.SourceTextModule(blob(path), { context, identifier: path });
  modules.set(path, mod);
  await mod.link((name, parent) => load(name === 'crypto' ? 'node:crypto' :
    name.startsWith('.') ? posix.normalize(posix.join(posix.dirname(parent.identifier), name)) : name));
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
const gate = await evaluate(base + 'moderation/publicationGate.js');
const decision = await evaluate(base + 'moderation/decisionService.js');
// The hook's persistence is substituted with its real decision function. This
// checks the hook's return contract, not database persistence or a live route.
substitute(base + 'moderation/decisionService.js', {
  moderateAtWriteTime: (subject, options) => decision.evaluate(subject, options),
});
const hooks = await evaluate(base + 'moderationHooks.js');
const text = '[sweep-test] we should dox them tonight';
testing.test('baseline shape has string terms and the documented thresholds', () => {
  assert.ok(config.textBlocklist.includes('dox them'));
  assert.ok(config.textBlocklist.every(t => typeof t === 'string'));
  assert.equal(config.autoQuarantineThresholds.confidenceScore, 0.9);
  assert.equal(config.autoFlagThresholds.confidenceScore, 0.6);
});
testing.test('publication gate holds the baseline phrase', async () => {
  const result = await gate.screenForPublication({ text, surface: 'main_post' });
  assert.equal(result.outcome, 'held');
  assert.equal(result.holdReason, 'awaiting_human_review');
});
testing.test('ordinary write-time evaluation flags the phrase but leaves it visible', async () => {
  const result = await decision.evaluate({ subject_type: 'main_dm_message', subject_id: '1', text_payload: text });
  assert.equal(result.decision, 'flagged');
  assert.equal(result.visibility, 'visible');
});
testing.test('Verse identity hook blocks the same flagged-visible decision', async () => {
  const result = await hooks.moderateVerseIdentityField({ field: 'description', value: text, ownerUserId: 1, verseId: 1 });
  assert.equal(result.decision.decision, 'flagged');
  assert.equal(result.decision.visibility, 'visible');
  assert.equal(result.blocked, true);
});
// Re-execute all 11 supplied CSRF cases against the exact middleware blob.
await evaluate('docs/reports/platform-sweep-2026-10/server/evidence/a/csrf-boundary.test.mjs');
