// Read the isolated run without conflating collection, execution, or reruns.
// Run from the repository root; --complete refuses a partial result.
import fs from 'node:fs';
import crypto from 'node:crypto';

const archive = 'rora-frontend/.cache/sweep226-suite-ab7/rora-frontend/test-results';
const evidence = 'docs/reports/platform-sweep-2026-10/android/evidence/release226-final';
const bytes = fs.readFileSync(`${archive}/sweep226-executed.ndjson`);
const rows = bytes.toString('utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
const key = row => `${row.file}|${row.title.split(' > ').slice(1).join(' > ')}`;
if (new Set(rows.map(key)).size !== rows.length) throw Error('Duplicate cases in stitched execution evidence');
const counts = {};
for (const row of rows) counts[row.status] = (counts[row.status] || 0) + 1;
const complete = rows.length === 3261;
if (process.argv.includes('--complete') && !complete) throw Error(`Partial execution: ${rows.length}/3261 records`);
const summary = {
  source: 'ab7d8c46e739ed93d9c5dc60c75b8a4d8d93ac97 plus the containing commit\'s fixture corrections',
  capturedAt: new Date().toISOString(), complete,
  collection: 3261, recorded: rows.length, unique: rows.length, counts,
  attempted: rows.filter(row => ['passed', 'failed', 'timedOut'].includes(row.status)).length,
  skipped: rows.filter(row => row.status === 'skipped').map(({ file, title, expectedStatus }) => ({ file, title, expectedStatus })),
  failures: rows.filter(row => row.status !== row.expectedStatus),
  evidenceSha256: crypto.createHash('sha256').update(bytes).digest('hex'),
  provenance: ['suite-mapping-transition.json', 'browser-before-suite-mapping.ndjson',
    'browser-before-snapshot-path-repair.ndjson', 'repaired-fixtures.json', 'checkpoint-repaired.json'],
};
fs.writeFileSync(`${evidence}/browser-${complete ? 'final' : 'progress'}.json`, JSON.stringify(summary, null, 2));
if (complete) fs.writeFileSync(`${evidence}/browser-executed.ndjson`, bytes);
process.stdout.write(JSON.stringify({ complete, recorded: rows.length, attempted: summary.attempted, counts }) + '\n');
