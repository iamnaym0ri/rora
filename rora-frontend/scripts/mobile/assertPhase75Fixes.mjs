#!/usr/bin/env node
// ARE THE PHASE 7.5 COMPOSER FIXES ACTUALLY IN THIS ARTIFACT?
//
//   node scripts/mobile/assertPhase75Fixes.mjs <artifact.aab|apk>
//
// WHY THE EXISTING CHECK IS NOT ENOUGH. The previous artifact receipt recorded
// `containsPhase75Control: ["Mark as sensitive", ...]` and that was true — and
// the build it described published posts with no sensitivity mark and had no
// reachable way to open the composer at all. The strings were always there.
// The two defects were a CSS rule that hid every entry to the composer and a
// destructure that dropped `contentWarning` before it reached the request, and
// neither one changes a user-visible string.
//
// So this asserts the things that actually differ between the broken artifact
// and the fixed one, in the bytes Gradle packaged:
//
//   PRESENT  the FormData append that carries the author's mark
//   ABSENT   the `[aria-label="Create on Main"] { display: none !important }`
//            rule that made the composer unreachable
//
// A presence check alone would pass on the broken build; an absence check alone
// would pass on a build where the control is reachable and the toggle still
// does nothing. Both, or the artifact is not the one that was verified.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readZip, entryBytes } from './zipEntries.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const file = process.argv[2];
if (!file) {
  console.error('usage: node scripts/mobile/assertPhase75Fixes.mjs <artifact>');
  process.exit(1);
}

const buffer = readFileSync(file);
const entries = readZip(buffer);
const prefix = file.endsWith('.aab') ? 'base/' : '';
const assetRoot = `${prefix}assets/public/`;

// Read every packaged web asset once; the checks below are cheap string scans
// and the archive is the expensive part.
const assets = new Map();
for (const entry of entries) {
  if (!entry.name.startsWith(assetRoot)) continue;
  if (!/\.(css|html|js|json|map|svg|txt)$/.test(entry.name)) continue;
  assets.set(entry.name.slice(assetRoot.length), entryBytes(buffer, entry).toString('utf8'));
}

const findings = [];
const where = (predicate) => [...assets.entries()].filter(([, text]) => predicate(text)).map(([name]) => name);

// ── PRESENT: the sensitivity mark reaches the request ──────────────────────
// Minifiers rewrite quotes and whitespace but not the field name inside a
// string literal, so the append is matched loosely on its argument.
const appendHits = where((t) => /append\(\s*["'`]contentWarning["'`]/.test(t));
findings.push({
  check: 'the composer appends contentWarning to its FormData',
  expect: 'present',
  ok: appendHits.length > 0,
  detail: appendHits.length ? appendHits.join(', ') : 'NOT FOUND — the toggle would set state nothing sends',
});

// ── ABSENT: nothing hides the composer entries ─────────────────────────────
// The selector, not the whole declaration: a minifier may reorder or drop the
// space before `{`, and `!important` may be spelled without one.
//
// RUN THIS AGAINST THE ARTIFACT, NOT THE SOURCE. `main.css` still QUOTES the
// deleted rule inside the comment that records why it went, so this pattern
// matches the source file and would report a rule that no longer exists. The
// build strips CSS comments — the packaged stylesheet carries none at all — so
// against packaged bytes the match means the rule is really there. Verified
// both ways: the packaged CSS does not match, and the same pattern does fire
// when the rule is injected into it in minified form.
const hideHits = where((t) => /\[aria-label\s*=\s*["']Create on Main["']\]\s*\{[^}]*display\s*:\s*none/i.test(t));
findings.push({
  check: 'no rule hides [aria-label="Create on Main"]',
  expect: 'absent',
  ok: hideHits.length === 0,
  detail: hideHits.length ? `STILL PRESENT in ${hideHits.join(', ')}` : 'not in any packaged stylesheet',
});

// ── PRESENT: the control's own copy, kept from the previous receipt ────────
for (const needle of ['Mark as sensitive', 'Readers under 18 do not see it', 'Sensitivity']) {
  const hits = where((t) => t.includes(needle));
  findings.push({
    check: `the control's copy: ${JSON.stringify(needle)}`,
    expect: 'present',
    ok: hits.length > 0,
    detail: hits.length ? `${hits.length} asset(s)` : 'NOT FOUND',
  });
}

// ── The base rule that makes the control visible is still there ────────────
const baseRule = where((t) => /\.main-top-create-btn\s*\{[^}]*display\s*:\s*inline-flex/i.test(t));
findings.push({
  check: '.main-top-create-btn still declares display:inline-flex',
  expect: 'present',
  ok: baseRule.length > 0,
  detail: baseRule.length ? baseRule.join(', ') : 'NOT FOUND — the control would have no display of its own',
});

for (const f of findings) {
  console.log(`  ${f.ok ? 'PASS' : 'FAIL'}  ${f.check} (${f.expect}) — ${f.detail}`);
}
const failed = findings.filter((f) => !f.ok);
console.log(`\n${findings.length - failed.length}/${findings.length} Phase 7.5 artifact checks passed`);
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ artifact: path.relative(root, file), findings }, null, 2));
}
process.exit(failed.length ? 1 : 0);
