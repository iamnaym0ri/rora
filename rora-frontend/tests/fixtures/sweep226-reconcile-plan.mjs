import fs from 'node:fs';
import { loadState, exactSelection } from './sweep226-reconcile-state.mjs';

// Run from the repository root after inspecting and stopping prior processes.
// Produces exact per-case selections; never starts a browser or repeats an
// already recorded candidate case. The final comparison checks coverage.
const evidence = 'docs/reports/platform-sweep-2026-10/android/evidence/release226-final';
const candidate = 'rora-frontend/.cache/sweep226-suite-ab7/rora-frontend/test-results';
const baseline = 'rora-frontend/.cache/sweep226-suite-base/rora-frontend/test-results';
const read = p => fs.readFileSync(p, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
const key = row => `${row.file}|${row.title.split(' > ').slice(1).join(' > ')}`;
const selected = read(`${evidence}/browser-executed.ndjson`).filter(row => ['failed', 'timedOut'].includes(row.status));
const base = read(`${baseline}/baseline-rerun.ndjson`);
const index = new Map(base.map(row => [key(row), row]));
const phase = process.argv[2];
if (phase === 'baseline-sample') {
  const touched = /messag|call|vc|feed|overview|focus|deep|link|landing|verse-?nav|shell|notif|incoming/i;
  const isTouched = row => touched.test(row.file.split('/').at(-1));
  const candidateRows = read(`${candidate}/candidate-rerun.ndjson`);
  const candidateIndex = new Map(candidateRows.map(row => [key(row), row]));
  const seenSpecs = new Set(base.map(row => row.file));
  const allTouched = selected.filter(row => isTouched(row) && !index.has(key(row)));
  const representatives = new Map();
  const duration = row => candidateIndex.get(key(row))?.durationMs ?? row.durationMs;
  for (const row of selected) {
    if (isTouched(row) || seenSpecs.has(row.file)) continue;
    const previous = representatives.get(row.file);
    if (!previous || duration(row) < duration(previous)) representatives.set(row.file, row);
  }
  const rows = [...allTouched, ...representatives.values()];
  if (fs.existsSync(`${baseline}/${phase}.ndjson`)) throw Error('Sample already started; do not repeat it');
  fs.writeFileSync(`${baseline}/${phase}-selection.json`, JSON.stringify(rows, null, 2));
  const plan = { protocol: 'owner-a5', touchedPattern: touched.source,
    existingBaseline: base.length, existingCandidate: candidateRows.length,
    touchedCases: allTouched.length, touchedSpecs: new Set(allTouched.map(row => row.file)).size,
    representatives: representatives.size, selected: rows.length,
    touched: allTouched.map(key), representativeCases: [...representatives.values()].map(key) };
  fs.writeFileSync(`${evidence}/browser-a5-plan.json`, JSON.stringify(plan, null, 2));
  process.stdout.write(JSON.stringify({ ...plan, touched: undefined, representativeCases: undefined }) + '\n');
  process.exit(0);
}
const s = loadState();
const expansion = s.selected.filter(row => s.expandedSpecs.has(row.file) && !s.primary.some(old => key(old) === key(row)));
let rows;
if (phase === 'baseline-expand') {
  rows = expansion;
} else {
  if (expansion.length) exactSelection(baseline, 'baseline-expand', s.expand);
  else if (s.expand.length) throw Error('Unexpected baseline expansion');
  const timeoutSelection = s.baseRows.filter(row => s.perCase(row) && row.status === 'timedOut');
  if (phase === 'baseline-timeouts') rows = timeoutSelection;
  else if (phase === 'candidate-confirm') {
    if (timeoutSelection.length) exactSelection(baseline, 'baseline-timeouts', s.timeouts);
    else if (s.timeouts.length) throw Error('Unexpected timeout retry');
    for (const row of s.timeouts) s.baseIndex.set(key(row), row);
    rows = s.selected.filter(row => !s.candidateIndex.has(key(row)) &&
      (s.expandedSpecs.has(row.file) || (s.perCase(row) && s.baseIndex.get(key(row))?.status === 'passed')));
  } else throw Error('Unknown reconciliation phase');
}
const dir = phase.startsWith('baseline') ? baseline : candidate;
const target = `${dir}/${phase}-selection.json`;
if (fs.existsSync(`${dir}/${phase}.ndjson`)) throw Error('Phase already started; inspect recorded results before resuming');
fs.writeFileSync(target, JSON.stringify(rows, null, 2));
process.stdout.write(JSON.stringify({ phase, selected: rows.length, files: new Set(rows.map(row => row.file)).size, target }) + '\n');
