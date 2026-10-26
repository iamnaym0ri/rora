// Run from the exact review snapshot as backend-logic/tests/imac-boundaries.mjs.
// No DB driver, script entry point, refresh command, or network is invoked.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { canonicalToCompilerInput, translateLegacyToCanonical } from '../verseArch/configCore/legacyTranslator.js';
import { compilePersistedProjection, validatePersistedPayload } from '../verseArch/configCore/runtimeProjection.js';
import { compilePersistedProjection as compileBefore } from '../../base-55927c6a/backend-logic/verseArch/configCore/runtimeProjection.js';
import { semanticDiffPaths } from '../verseArch/configCore/shadowParity.js';
import { buildContext, DESIGN_AUTHORITY_STATES, RECIPE_LAYOUT_PAIRS } from './commandPanelFreeze/contexts.mjs';
import { getVerseCommands } from '../../rora-frontend/src/commands/commandRegistry.js';
import { validateCommandPanelSupply } from '../../rora-frontend/src/commands/commandPanelContract.js';
import { commandOutcome } from '../../rora-frontend/src/commands/commandOutcome.js';

const require = createRequire(import.meta.url);
const tc = require('../verseArch/templateCompiler/index.cjs');
const script = fs.readFileSync(new URL('../scripts/refreshActiveCommandPanelManifests.mjs', import.meta.url), 'utf8');
// Evaluate the exact pure candidate function and its lexical helpers, not main.
// No pg/client/logger is injected. Calling readTargets would fail, not connect.
const pure = script.slice(script.indexOf('const ALLOWED_PATHS ='), script.indexOf('async function verifyStored'));
const buildCandidate = vm.runInNewContext(`${pure}\nbuildCandidate`, {
  createHash, canonicalToCompilerInput, compilePersistedProjection,
  validatePersistedPayload, validateCompiledPayload: tc.validateCompiledPayload,
  semanticDiffPaths, structuredClone,
});
let passed = 0;
const check = (name, fn) => { fn(); passed++; process.stdout.write(`PASS ${name}\n`); };
for (const [archetype, recipe] of [['editorial_journal', 'reader'], ['gallery_showcase', 'showcase_wall'], ['chat_community', 'channel_hub']]) {
  const selection = tc.resolveRecipeSelection({ archetype, recipe }).resolved;
  const cfg = { tone: 'expressive', privacy: 'public', hero: {type:'palette',value:'#7c5cff'}, name:'Independent review', slug:'independent-review',
    archetype:selection.archetype, recipe:selection.recipe, variant:selection.variant, mode:selection.mode, recipeStarter:selection.starter };
  const args = {templateKey:'aesthetic_club',compilerInput:cfg,verseId:999071};
  const before = compileBefore(args), fresh = compilePersistedProjection(args);
  const config = translateLegacyToCanonical({builderConfig:cfg,manifest:before.manifest}).config;
  const row = {verse_id:999071,template_key:'aesthetic_club',compiled_payload:before,payload_version:1,
    config,config_revision:1,config_hash:'isolated-fixture',compiled_config_revision:1,compiled_payload_version:1,recipe_key:recipe};
  check(`${recipe}: actual refresh candidate equals fresh compile; only allowed paths; source not mutated`, () => {
    const saved = JSON.stringify(row);
    const candidate = buildCandidate(row);
    assert.equal(semanticDiffPaths(candidate.payload, fresh).length, 0);
    const paths = semanticDiffPaths(before, candidate.payload);
    assert(paths.every(p => p === '/manifest/runtime/commandPanel' || p.startsWith('/manifest/runtime/commandPanel/') || p === '/manifest/recipe/firstRunTasks' || p.startsWith('/manifest/recipe/firstRunTasks/')));
    assert.equal(candidate.changed, recipe !== 'channel_hub');
    assert.equal(JSON.stringify(row), saved);
    process.stdout.write(`  actual candidate: ${paths.length} paths, changed=${candidate.changed}\n`);
  });
  check(`${recipe}: actual refresh candidate refuses stale config and projection stamps`, () => {
    assert.throws(() => buildCandidate({...row,compiled_config_revision:0}), /revision stamp is stale/);
    assert.throws(() => buildCandidate({...row,compiled_payload_version:0}), /version stamps disagree/);
  });
}

for (const recipeKey of ['reader','showcase_wall']) {
  const pair = RECIPE_LAYOUT_PAIRS.find(p => p.recipeKey === recipeKey);
  const all = new Map(); let manifest;
  for (const designAuthority of DESIGN_AUTHORITY_STATES) for (const key of ['owner','mod','member']) {
    const context = buildContext({recipeKey,layoutId:pair.layoutId,role:{key,value:key},ownership:key === 'owner'?'owner':'legacy',
      lifecycle:'active',designAuthority,panelEnabled:true});
    manifest ||= context.manifest;
    for (const command of getVerseCommands(context)) all.set(command.id, command);
  }
  const commands = [...all.values()];
  const ids = ['comms:invite','access:invite-links',...(recipeKey === 'showcase_wall'?['showcase:report-wall']:[])];
  check(`${recipeKey}: current combined source refuses exactly the declared unsupplied IDs`, () => {
    const result = validateCommandPanelSupply({manifest,commands});
    assert.equal(result.valid,false);
    assert.equal(result.errors.length,ids.length * 2);
    assert.equal(result.errors.filter(e => e.code === 'DECLARED_CONTROL_UNSUPPLIED').length,ids.length);
    assert.equal(result.errors.filter(e => e.code === 'DECLARED_SURFACE_UNSUPPLIED').length,ids.length);
    process.stdout.write(`  ${result.errors.length} expected declaration errors\n`);
  });
  check(`${recipeKey}: validator accepts exactly the named ID placeholders; each is necessary (no runtime proof)`, () => {
    const placeholders = ids.map(id => ({id}));
    assert.equal(validateCommandPanelSupply({manifest,commands:[...commands,...placeholders]}).valid,true);
    for (const id of ids) assert.equal(validateCommandPanelSupply({manifest,commands:[...commands,...placeholders.filter(c => c.id !== id)]}).valid,false);
  });
}
const fixture = JSON.parse(fs.readFileSync(new URL('../../shared/contracts/verseCommandPanel/v1/fixtures/reports.refused.decision-unavailable.json',import.meta.url)));
check('SR-S214-01: exact HTTP fixture becomes unavailable; removing typed code stays uncertain', () => {
  const error = {response:{status:fixture.status,data:fixture.body}};
  assert.equal(commandOutcome({error}).outcomeState,'unavailable');
  const {code,...data}=fixture.body;
  assert.equal(commandOutcome({error:{response:{status:503,data}}}).outcomeState,'uncertain');
});
process.stdout.write(`Independent boundary probes: ${passed}/${passed}\n`);
