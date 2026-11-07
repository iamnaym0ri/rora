import fs from 'node:fs';
export const evidence = 'docs/reports/platform-sweep-2026-10/android/evidence/release226-final';
export const candidate = 'rora-frontend/.cache/sweep226-suite-ab7/rora-frontend/test-results';
export const baseline = 'rora-frontend/.cache/sweep226-suite-base/rora-frontend/test-results';
export const key = row => `${row.file}|${row.title.split(' > ').slice(1).join(' > ')}`;
export const failed = row => ['failed', 'timedOut'].includes(row?.status);
export const touchedPattern = /messag|call|vc|feed|overview|focus|deep|link|landing|verse-?nav|shell|notif|incoming/i;
export const isTouched = row => touchedPattern.test(row.file.split('/').at(-1));
export const read = p => fs.readFileSync(p, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
export const optional = p => fs.existsSync(p) ? read(p) : [];

export function exactSelection(dir, phase, rows) {
  const selected = JSON.parse(fs.readFileSync(`${dir}/${phase}-selection.json`, 'utf8'));
  const index = new Map(rows.map(row => [key(row), row]));
  if (index.size !== rows.length || selected.length !== rows.length || selected.some(row => !index.has(key(row)))) {
    throw Error(`${phase}: incomplete, duplicate, or different case selection`);
  }
}

export function loadState() {
  const full = read(`${evidence}/browser-executed.ndjson`);
  const selected = full.filter(failed);
  const originalCandidate = read(`${candidate}/candidate-rerun.ndjson`);
  const originalBase = read(`${baseline}/baseline-rerun.ndjson`);
  const sample = optional(`${baseline}/baseline-sample.ndjson`);
  exactSelection(baseline, 'baseline-sample', sample);
  const primary = [...originalBase, ...sample];
  const specRows = new Map();
  for (const row of primary) {
    if (!specRows.has(row.file)) specRows.set(row.file, []);
    specRows.get(row.file).push(row);
  }
  // Any passing representative requires case-level expansion, including specs
  // with mixed results in the preserved partial run.
  const expandedSpecs = new Set([...specRows].filter(([, rows]) =>
    !isTouched(rows[0]) && rows.some(row => row.status === 'passed')).map(([file]) => file));
  const expand = optional(`${baseline}/baseline-expand.ndjson`);
  const timeouts = optional(`${baseline}/baseline-timeouts.ndjson`);
  const confirmations = optional(`${candidate}/candidate-confirm.ndjson`);
  const baseRows = [...primary, ...expand];
  const candidateRows = [...originalCandidate, ...confirmations];
  const selectedKeys = new Set(selected.map(key));
  for (const [name, rows] of [['baseline', baseRows], ['candidate', candidateRows], ['timeouts', timeouts]]) {
    if (new Set(rows.map(key)).size !== rows.length || rows.some(row => !selectedKeys.has(key(row)))) {
      throw Error(`${name}: duplicate or unselected case`);
    }
  }
  const baseIndex = new Map(baseRows.map(row => [key(row), row]));
  const candidateIndex = new Map(candidateRows.map(row => [key(row), row]));
  const perCase = row => isTouched(row) || expandedSpecs.has(row.file);
  return { full, selected, originalCandidate, originalBase, sample, primary, expandedSpecs,
    expand, timeouts, confirmations, baseRows, candidateRows, baseIndex, candidateIndex, perCase, specRows };
}
