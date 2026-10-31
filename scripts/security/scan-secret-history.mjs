#!/usr/bin/env node
// History secret scan (PLATFORM-SWEEP PS-SEC-CI-021): applies the same rules as
// the tracked-tree scan (secretRules.mjs) to every line ADDED by every commit
// reachable from the scanned refs, so a secret that was committed and later
// deleted is still found.
//
// Findings print commit, path and rule only, never a value. Paths named
// parking* are excluded by pathspec, so git never hands their content to the
// scanner (they are an owner-accepted risk, PS-SEC-REPO-020).
//
// Historical hits that were reviewed are listed in
// .secret-scanner-history-baseline.json by path, rule and the git blob that
// carried them. A blob id is git's own content address, so the baseline holds
// nothing derived from a secret value alone, and a cherry-pick or merge of the
// same file content is still recognised. Any other hit fails the scan.
//
//   node scripts/security/scan-secret-history.mjs                 (all refs)
//   node scripts/security/scan-secret-history.mjs --refs <rev>... (e.g. HEAD)
//   node scripts/security/scan-secret-history.mjs --write-baseline (owner/agent review step)
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hasInlineAllowance, lineMatches, matchFingerprint } from './secretRules.mjs';

const REPOSITORY_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PARKING = /(^|\/)parking[^/]*$/i;

function parseArguments(argv) {
  const options = {
    root: REPOSITORY_ROOT,
    allowlistPath: path.join(REPOSITORY_ROOT, '.secret-scanner-allowlist.json'),
    baselinePath: path.join(REPOSITORY_ROOT, '.secret-scanner-history-baseline.json'),
    refs: ['--all'],
    writeBaseline: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    const value = () => {
      const next = argv[index + 1];
      if (!next) throw new Error(`${argument} requires a value.`);
      index += 1;
      return next;
    };
    if (argument === '--root') options.root = path.resolve(value());
    else if (argument === '--allowlist') options.allowlistPath = path.resolve(value());
    else if (argument === '--baseline') options.baselinePath = path.resolve(value());
    else if (argument === '--write-baseline') options.writeBaseline = true;
    else if (argument === '--refs') {
      options.refs = argv.slice(index + 1);
      if (!options.refs.length || options.refs.some((ref) => ref.startsWith('-') && ref !== '--all')) throw new Error('--refs takes revisions and must come last.');
      break;
    } else throw new Error(`Unknown argument: ${argument}`);
  }
  return options;
}

function loadAllowlist(allowlistPath) {
  if (!allowlistPath || !fs.existsSync(allowlistPath)) return new Set();
  const parsed = JSON.parse(fs.readFileSync(allowlistPath, 'utf8'));
  if (parsed.version !== 1 || !Array.isArray(parsed.allow)) throw new Error('Secret scanner allowlist must use version 1 and an allow array.');
  return new Set(parsed.allow.map((entry) => `${entry.path}\0${entry.rule}\0${entry.matchSha256}`));
}

function loadBaseline(baselinePath) {
  if (!fs.existsSync(baselinePath)) return { entries: new Map(), document: null };
  const parsed = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
  if (parsed.version !== 1 || !Array.isArray(parsed.accepted)) throw new Error('History baseline must use version 1 and an accepted array.');
  const entries = new Map();
  for (const entry of parsed.accepted) {
    if (!entry?.path || !entry?.rule || !/^[0-9a-f]{40}$/.test(entry?.blob || '') || !entry?.class) {
      throw new Error('Every history baseline entry requires path, rule, a 40-hex blob and a class.');
    }
    entries.set(`${entry.path}\0${entry.rule}\0${entry.blob}`, entry);
  }
  return { entries, document: parsed };
}

// The review class of a historical hit, for the baseline file only.
function classify(filePath) {
  if (filePath.startsWith('output/playwright/')) return 'PS-SEC-REPO-018: browser profile in history (owner-accepted risk, 29 Oct 2026)';
  if (['.claude/settings.local.json', 'backend-logic/_phase4_regression_tests.cjs', 'backend-logic/_regression_tests.cjs'].includes(filePath)) {
    return 'PS-SEC-REPO-019: managed-database URL in history (old project; owner confirms deletion, D3)';
  }
  return 'fixture: disposable, loopback, template or reserved-host value (Phase 1 classification, server report.md §8)';
}

async function scan(options) {
  const allowlist = loadAllowlist(options.allowlistPath);
  const baseline = loadBaseline(options.baselinePath);
  const args = ['log', ...options.refs, '-p', '--full-index', '--no-color', '--no-ext-diff', '--no-renames', '--no-textconv', '-U0',
    '--format=COMMIT %H', '--', '.', ':(glob,exclude)**/parking*', ':(glob,exclude)parking*'];
  const git = spawn('git', args, { cwd: options.root, stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';
  git.stderr.on('data', (chunk) => { stderr += chunk; });
  const exited = new Promise((resolve) => git.on('close', resolve));
  const lines = readline.createInterface({ input: git.stdout, crlfDelay: Infinity });

  let commit = '';
  let file = '';
  let blob = '';
  let commits = 0;
  let suppressed = 0;
  let accepted = 0;
  const seen = new Map();
  const findings = [];
  for await (const line of lines) {
    if (line.startsWith('COMMIT ')) { commit = line.slice(7); commits += 1; file = ''; blob = ''; continue; }
    if (line.startsWith('diff --git ')) { file = ''; blob = ''; continue; }
    if (line.startsWith('index ')) { blob = (/^index [0-9a-f]+\.\.([0-9a-f]{40})/.exec(line) || [])[1] || ''; continue; }
    if (line.startsWith('+++ ')) { file = line.startsWith('+++ b/') ? line.slice(6) : ''; continue; }
    if (!file || !line.startsWith('+')) continue;
    if (PARKING.test(file)) continue;
    const added = line.slice(1);
    for (const match of lineMatches(added)) {
      if (hasInlineAllowance(added, match.rule) || allowlist.has(`${file}\0${match.rule}\0${matchFingerprint(match.value)}`)) { suppressed += 1; continue; }
      const key = `${file}\0${match.rule}\0${blob}`;
      if (!seen.has(key)) seen.set(key, { path: file, rule: match.rule, blob, firstSeenCommit: commit.slice(0, 12), class: classify(file) });
      if (baseline.entries.has(key)) { accepted += 1; continue; }
      findings.push({ commit: commit.slice(0, 12), path: file, rule: match.rule });
    }
  }
  const code = await exited;
  if (code !== 0) throw new Error(`git log exited ${code}: ${stderr.trim().split('\n').slice(-1)[0] || 'no detail'}`);
  return { commits, suppressed, accepted, findings, seen };
}

function annotationPath(filePath) {
  return filePath.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A').replaceAll(',', '%2C');
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  const result = await scan(options);
  if (options.writeBaseline) {
    const accepted = [...result.seen.values()].sort((a, b) => `${a.path}\0${a.rule}\0${a.blob}`.localeCompare(`${b.path}\0${b.rule}\0${b.blob}`));
    fs.writeFileSync(options.baselinePath, `${JSON.stringify({
      version: 1,
      note: 'Reviewed historical secret-scan hits (PLATFORM-SWEEP PS-SEC-CI-021). Keys are path, rule and git blob; no value is stored. Regenerate only after reviewing every new hit.',
      accepted,
    }, null, 2)}\n`);
    process.stdout.write(`History baseline written: ${accepted.length} reviewed hit(s) over ${result.commits} commit(s).\n`);
    return;
  }
  if (result.findings.length) {
    const unique = new Map(result.findings.map((f) => [`${f.commit}\0${f.path}\0${f.rule}`, f]));
    process.stderr.write(`History secret scan failed: ${unique.size} redacted finding(s) outside the reviewed baseline.\n`);
    for (const f of unique.values()) {
      process.stderr.write(`::error file=${annotationPath(f.path)}::[${f.rule}] credential-like material added in commit ${f.commit}; value redacted.\n`);
    }
    process.exitCode = 1;
    return;
  }
  process.stdout.write(`History secret scan passed: ${result.commits} commit(s) walked; ${result.accepted} reviewed historical hit(s); ${result.suppressed} allowlisted fixture hit(s); parking* excluded by pathspec.\n`);
}

main().catch((error) => {
  process.stderr.write(`History secret scanner error: ${error.message}\n`);
  process.exitCode = 2;
});
