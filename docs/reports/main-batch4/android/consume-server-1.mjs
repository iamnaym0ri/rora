import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const source = 'b9921b889539d0bb18a279ab2a0ddeaa7bdf32a9';
const pins = {
  'docs/reports/main-batch4/contracts.md': '624ef90137c7c55c739448b8e2561232ed978ebe98c42d2d3d74fb87f3c3cd0e',
  'docs/reports/main-batch4/server/reader-investigation.md': '0a911c9a633bae648b8ed37ddede64b2807bef516f94979d55d223cc2f5c4bbc',
  'docs/reports/main-batch4/server/baseline-reconciliation.md': '8f42746db72b0718fdf22ab5ca0d51beb1c2142dc3953a9f359a745500773732',
  'docs/reports/main-batch4/server/evidence/reader-inventory.json': '740180aa61318a8525a9b6b5f6b740e560d67b87ce053f2266c3c128d4d2c085',
};
for (const [file, hash] of Object.entries(pins)) {
  const actual = createHash('sha256').update(execFileSync('git', ['show', `${source}:${file}`], { cwd: root })).digest('hex');
  if (actual !== hash) throw Error(`Artifact mismatch: ${file}`);
}
const tree = suffix => execFileSync('git', ['rev-parse', `${source}:${suffix}`], { cwd: root, encoding: 'utf8' }).trim();
if (tree('backend-logic') !== '42a5b36b0708e8428afd36fa468943a7db7401fe') throw Error('Unexpected server runtime change');
const receipt = {
  source, message: '78a7a6f3-b40b-4b99-85a4-9fc0911ee501', sequence: 48,
  artifactHashesMatched: pins, backendTree: tree('backend-logic'),
  consumedContracts: ['C-2.1', 'C-3.1', 'C-4.1', 'C-4.2', 'C-5.1'],
  evidenceClass: 'Server metadata/pure-policy findings, not authenticated phone observations',
  serverRuntimeIntegrated: false, reason: 'Documentation-only publication; existing backend retained unchanged',
};
fs.writeFileSync(path.join(here, 'server-1-consumption.json'), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify(receipt) + '\n');
