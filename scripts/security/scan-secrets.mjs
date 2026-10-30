#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hasInlineAllowance, lineMatches, matchFingerprint } from './secretRules.mjs';

const REPOSITORY_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEFAULT_ALLOWLIST = path.join(REPOSITORY_ROOT, '.secret-scanner-allowlist.json');

function parseArguments(argv) {
  const options = {
    allowlistPath: DEFAULT_ALLOWLIST,
    explicitPaths: [],
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--path') {
      const value = argv[index + 1];
      if (!value) throw new Error('--path requires a file path.');
      options.explicitPaths.push(path.resolve(value));
      index += 1;
      continue;
    }
    if (argument === '--allowlist') {
      const value = argv[index + 1];
      if (!value) throw new Error('--allowlist requires a file path.');
      options.allowlistPath = path.resolve(value);
      index += 1;
      continue;
    }
    if (argument === '--no-allowlist') {
      options.allowlistPath = null;
      continue;
    }
    throw new Error(`Unknown argument: ${argument}`);
  }

  return options;
}

function normalizeRepositoryPath(filePath) {
  const relative = path.relative(REPOSITORY_ROOT, filePath);
  if (!relative.startsWith('..') && !path.isAbsolute(relative)) {
    return relative.split(path.sep).join('/');
  }
  return path.basename(filePath);
}

function trackedFiles() {
  // The tracked file list passed 1 MiB (execFileSync's default buffer) in
  // October 2026, which made the scan exit with ENOBUFS instead of scanning.
  const output = execFileSync('git', ['ls-files', '-z'], {
    cwd: REPOSITORY_ROOT,
    stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 256 * 1024 * 1024,
  });
  return output
    .toString('utf8')
    .split('\0')
    .filter(Boolean)
    .map((filePath) => path.join(REPOSITORY_ROOT, filePath));
}


function loadAllowlist(allowlistPath) {
  if (!allowlistPath || !fs.existsSync(allowlistPath)) return new Set();

  const parsed = JSON.parse(fs.readFileSync(allowlistPath, 'utf8'));
  if (parsed.version !== 1 || !Array.isArray(parsed.allow)) {
    throw new Error('Secret scanner allowlist must use version 1 and an allow array.');
  }

  const entries = new Set();
  for (const entry of parsed.allow) {
    if (!entry?.path || !entry?.rule || !/^[a-f0-9]{64}$/.test(entry?.matchSha256 || '')) {
      throw new Error('Every secret scanner allowlist entry requires path, rule, and matchSha256.');
    }
    entries.add(`${entry.path}\0${entry.rule}\0${entry.matchSha256}`);
  }
  return entries;
}




function githubAnnotationPath(filePath) {
  return filePath
    .replaceAll('%', '%25')
    .replaceAll('\r', '%0D')
    .replaceAll('\n', '%0A')
    .replaceAll(',', '%2C');
}

function scanFile(filePath, allowlist) {
  const stat = fs.lstatSync(filePath);
  if (!stat.isFile()) return { scanned: false, suppressed: 0, findings: [] };

  const buffer = fs.readFileSync(filePath);
  if (buffer.includes(0)) return { scanned: false, suppressed: 0, findings: [] };

  const repositoryPath = normalizeRepositoryPath(filePath);
  const lines = buffer.toString('utf8').split(/\r?\n/);
  const findings = [];
  let suppressed = 0;

  lines.forEach((line, lineIndex) => {
    for (const match of lineMatches(line)) {
      const allowlistKey = `${repositoryPath}\0${match.rule}\0${matchFingerprint(match.value)}`;
      if (hasInlineAllowance(line, match.rule) || allowlist.has(allowlistKey)) {
        suppressed += 1;
        continue;
      }
      findings.push({
        file: repositoryPath,
        line: lineIndex + 1,
        rule: match.rule,
      });
    }
  });

  return { scanned: true, suppressed, findings };
}

function main() {
  const options = parseArguments(process.argv.slice(2));
  const allowlist = loadAllowlist(options.allowlistPath);
  const files = options.explicitPaths.length > 0 ? options.explicitPaths : trackedFiles();
  const uniqueFiles = [...new Set(files.map((filePath) => path.resolve(filePath)))];
  const findings = [];
  let scannedFiles = 0;
  let missingTrackedFiles = 0;
  let suppressed = 0;

  for (const filePath of uniqueFiles) {
    if (!fs.existsSync(filePath)) {
      if (options.explicitPaths.length === 0) {
        missingTrackedFiles += 1;
        continue;
      }
      throw new Error(`Scan target does not exist: ${normalizeRepositoryPath(filePath)}`);
    }
    const result = scanFile(filePath, allowlist);
    if (result.scanned) scannedFiles += 1;
    suppressed += result.suppressed;
    findings.push(...result.findings);
  }

  if (findings.length > 0) {
    process.stderr.write(`Secret scan failed: ${findings.length} redacted finding(s).\n`);
    for (const finding of findings) {
      process.stderr.write(
        `::error file=${githubAnnotationPath(finding.file)},line=${finding.line}`
        + `::[${finding.rule}] credential-like material detected; value redacted.\n`,
      );
    }
    process.exitCode = 1;
    return;
  }

  process.stdout.write(
    `Secret scan passed: ${scannedFiles} text file(s) checked; ${suppressed} local suppression(s) applied; `
    + `${missingTrackedFiles} tracked worktree deletion(s) skipped.\n`,
  );
}

try {
  main();
} catch (error) {
  process.stderr.write(`Secret scanner error: ${error.message}\n`);
  process.exitCode = 2;
}
