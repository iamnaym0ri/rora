import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { buildInstalledClientHeader } from '../../../../../../rora-frontend/src/main/contracts/installedClient.js';
import { parseInstalledClient, recipeCompatibility } from '../../../../../../backend-logic/roraArch/contracts/installedClient.js';

// Pure source contract, no network and no current-production policy assertion.
const versions = ['0.0.1', '1.0.0'];
const cases = versions.map(appVersion => {
  const client = parseInstalledClient(buildInstalledClientHeader({ platform: 'android', appVersion, build: '2' }));
  const known = recipeCompatibility(client, 'reader');
  const unknown = recipeCompatibility(client, 'future_recipe');
  assert.equal(known.supported, true);
  assert.equal(known.mutationsAllowed, true);
  assert.equal(unknown.supported, false);
  assert.equal(unknown.mutationsAllowed, false);
  return { appVersion: client.appVersion, known, unknown };
});
const result = { evidence: 'isolated source contract; zero network', cases, limit: 'No configured minimum is consumed by this contract. This is not a production refusal probe or a physical update-screen proof.' };
writeFileSync(new URL('version-boundary.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
process.stdout.write('2 version cases and unsupported-recipe negative controls passed; zero network\n');
