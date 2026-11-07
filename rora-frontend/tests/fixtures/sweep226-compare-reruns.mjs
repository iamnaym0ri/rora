import fs from 'node:fs';
import path from 'node:path';
import { evidence, candidate, baseline, key, failed, loadState, exactSelection, optional } from './sweep226-reconcile-state.mjs';

// Owner a5: distinguish independently reproduced cases from representative
// spec-level inferences. Neither category is a passing browser assertion.
const s = loadState();
const expansion = s.selected.filter(row => s.expandedSpecs.has(row.file) && !s.primary.some(old => key(old) === key(row)));
if (expansion.length) exactSelection(baseline, 'baseline-expand', s.expand);
const timeoutSelection = s.baseRows.filter(row => s.perCase(row) && row.status === 'timedOut');
if (timeoutSelection.length) exactSelection(baseline, 'baseline-timeouts', s.timeouts);
for (const row of s.timeouts) s.baseIndex.set(key(row), row);
const originalCandidateKeys = new Set(s.originalCandidate.map(key));
const requiredConfirmations = s.selected.filter(row => !originalCandidateKeys.has(key(row)) &&
  (s.expandedSpecs.has(row.file) || (s.perCase(row) && s.baseIndex.get(key(row))?.status === 'passed')));
if (requiredConfirmations.length || s.confirmations.length) exactSelection(candidate, 'candidate-confirm', s.confirmations);
const candidateRepair = optional(`${candidate}/candidate-repair.ndjson`);
const baselineRepair = optional(`${baseline}/baseline-repair.ndjson`);
const negativeControls = optional(`${candidate}/candidate-negative.ndjson`);
const repairIndex = new Map();
if (candidateRepair.length || baselineRepair.length || negativeControls.length) {
  exactSelection(candidate, 'candidate-repair', candidateRepair);
  exactSelection(baseline, 'baseline-repair', baselineRepair);
  exactSelection(candidate, 'candidate-negative', negativeControls);
  for (const row of candidateRepair) {
    const before = baselineRepair.find(other => key(other) === key(row));
    const negative = negativeControls.find(other => key(other) === key(row));
    if (!before || !negative || row.status !== 'passed' || before.status !== 'passed' || !failed(negative)) {
      throw Error(`Fixture repair lacks paired passes and a failing negative control: ${key(row)}`);
    }
    repairIndex.set(key(row), { candidate: row, baseline: before, negative });
  }
  if (repairIndex.size !== baselineRepair.length || repairIndex.size !== negativeControls.length) throw Error('Different repair case sets');
}
const counts = {};
const comparisons = s.selected.map(original => {
  const retry = s.candidateIndex.get(key(original));
  const before = s.baseIndex.get(key(original));
  const representative = s.specRows.get(original.file)?.find(failed);
  const repair = repairIndex.get(key(original));
  if (repair && !(s.perCase(original) && before?.status === 'passed' && failed(retry))) {
    throw Error(`Repair must address a recorded candidate-only failure: ${key(original)}`);
  }
  const disposition = repair ? 'fixture-repaired'
    : retry?.status === 'passed' ? 'load-recovered'
    : failed(before) ? 'pre-existing-case'
    : s.perCase(original)
      ? before?.status === 'passed' && failed(retry) ? 'candidate-only' : 'unresolved'
      : representative ? 'pre-existing-spec-sampled' : 'unresolved';
  counts[disposition] = (counts[disposition] || 0) + 1;
  return { file: original.file, title: original.title, disposition, original,
    candidate: retry || null, baseline: before || null,
    representative: s.perCase(original) ? null : representative || null, repair: repair || null };
});
const summary = { protocol: 'owner-a5', full: s.full.length, failedSelection: s.selected.length,
  candidateOriginalRerun: s.originalCandidate.length, baselineOriginalRerun: s.originalBase.length,
  baselineSample: s.sample.length, baselineExpansion: s.expand.length,
  baselineTimeoutRetries: s.timeouts.length, candidateConfirmations: s.confirmations.length,
  fixtureRepairs: repairIndex.size, negativeControls: negativeControls.length,
  expandedSpecs: [...s.expandedSpecs], counts, comparisons };
fs.writeFileSync(`${evidence}/browser-comparison.json`, JSON.stringify(summary, null, 2));
const cause = row => {
  const text = (row?.errors || []).join('\n');
  if (/snapshot.*doesn't exist|snapshot.*does not exist/i.test(text)) return 'Missing committed screenshot baseline';
  if (/toHaveScreenshot|pixels.*different|screenshot comparison/i.test(text)) return 'Existing screenshot mismatch; expected image unchanged';
  const locator = text.match(/(?:Locator:|waiting for)\s*([^\n]+)/)?.[1];
  const expectation = text.match(/Expected(?:\s+\w+)?:\s*([^\n]+)/)?.[1];
  const received = text.match(/Received(?:\s+\w+)?:\s*([^\n]+)/)?.[1];
  const summary = [locator, expectation && `expected ${expectation}`, received && `received ${received}`].filter(Boolean).join('; ');
  return (summary || text.split('\n').find(line => line && !/timeout.*exceeded/i.test(line)) || 'Timed out before the asserted state').slice(0, 280);
};
const bySpec = new Map();
for (const row of comparisons) {
  if (!bySpec.has(row.file)) bySpec.set(row.file, { counts: {}, causes: new Set(), baselineCases: new Set() });
  const spec = bySpec.get(row.file);
  spec.counts[row.disposition] = (spec.counts[row.disposition] || 0) + 1;
  if (row.baseline) spec.baselineCases.add(key(row.baseline));
  if (row.representative) spec.baselineCases.add(key(row.representative));
  if (row.disposition.startsWith('pre-existing')) spec.causes.add(cause(failed(row.baseline) ? row.baseline : row.representative));
  if (row.disposition === 'candidate-only') spec.causes.add(cause(row.candidate));
  if (row.repair) spec.causes.add('Fixture timing precondition repaired; candidate and baseline pass; original bound fails under negative control');
}
const escapeCell = text => text.replaceAll('|', '\\|').replaceAll('\n', ' ');
const table = [...bySpec].sort(([a], [b]) => a.localeCompare(b)).map(([file, spec]) =>
  `| ${file} | ${Object.entries(spec.counts).map(([name, count]) => `${name}: ${count}`).join('; ')} | ${spec.baselineCases.size} | ${escapeCell([...spec.causes].slice(0, 3).join(' / ') || 'Recovered on candidate')}${spec.causes.size > 3 ? `; ${spec.causes.size - 3} further assertions in raw evidence` : ''} |`);
fs.writeFileSync(`${evidence}/browser-spec-inventory.md`, [
  '# A07 browser reconciliation by spec', '',
  'Fixture evidence only. Owner a5 directs per-case checks for named touched areas and a representative for other specs. Sampled spec classification is an explicit inference, not independent reproduction of every case. Inherited failures remain failures, not passes. Raw errors are in browser-comparison.json. Skips remain separate. No snapshots or assertions were relaxed.', '',
  '| Spec | Case disposition and count | Distinct baseline cases | Observed assertion or wait failure |',
  '| --- | --- | --- | --- |', ...table, '',
].join('\n'));
for (const [dir, name] of [[candidate, 'candidate-rerun'], [baseline, 'baseline-rerun'], [baseline, 'baseline-sample'], [baseline, 'baseline-expand'],
  [baseline, 'baseline-timeouts'], [candidate, 'candidate-confirm'], [candidate, 'candidate-repair'],
  [baseline, 'baseline-repair'], [candidate, 'candidate-negative']]) {
  for (const suffix of ['.ndjson', '.json', '-selection.json', '-network.json']) {
    const source = path.join(dir, name + suffix);
    if (fs.existsSync(source)) fs.copyFileSync(source, `${evidence}/${name}${suffix}`);
  }
}
process.stdout.write(JSON.stringify({ ...summary, comparisons: undefined }) + '\n');
if (counts.unresolved || counts['candidate-only']) process.exitCode = 1;
