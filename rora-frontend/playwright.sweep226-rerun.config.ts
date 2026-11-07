import { defineConfig } from '@playwright/test';
import fs from 'node:fs';
import base from './playwright.sweep226.config';

// Explicit phase files preserve earlier results across the owner-directed
// baseline timeout retry and the remaining candidate confirmations.
const phase = process.env.SWEEP226_RECONCILE_PHASE
  || (process.env.SWEEP226_BASELINE === '1' ? 'baseline-rerun' : 'candidate-rerun');
if (!/^(baseline-rerun|candidate-rerun|baseline-sample|baseline-expand|baseline-timeouts|candidate-confirm|baseline-repair|candidate-repair|candidate-negative)$/.test(phase)) {
  throw new Error('Unknown reconciliation phase');
}
if (phase.startsWith('baseline') !== (process.env.SWEEP226_BASELINE === '1')) {
  throw new Error('Reconciliation phase does not match the source archive');
}
const rows = JSON.parse(fs.readFileSync(`test-results/${phase}-selection.json`, 'utf8'));
if (!rows.length) throw new Error('No failed cases selected; do not run the suite again.');
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const selected = new RegExp(`(?:${rows.map(row => escape(row.title.split(' > ').slice(1).join(' '))).join('|')})$`);
export default defineConfig({
  ...base,
  workers: phase === 'baseline-sample' ? 3 : 2,
  retries: 0,
  grep: selected,
  grepInvert: undefined,
  projects: base.projects?.map(project => ({
    ...project,
    grep: selected,
    grepInvert: project.name === 'ordinary'
      ? /aesthetic-phone-(?:phase7-keyboard-overflow|shell-phase1).*keyboard inset/
      : undefined,
    // The keyboard project normally narrows by title. Retain that split.
    ...(project.name === 'aesthetic-keyboard' ? {
      grep: new RegExp(`(?=.*keyboard inset)${selected.source}`),
    } : {}),
  })),
  reporter: [['./tests/fixtures/sweep226-rerun-reporter.cjs'], ['line']],
  outputDir: `test-results/${phase}-browser`,
});
