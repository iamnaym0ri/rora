#!/usr/bin/env node
// Phone UI freeze (owner decision, 10 Nov 2026).
//
// The phone apps (Android and iPhone) are frozen at the reference release named in phone-freeze.json.
// Website/desktop work must not move a single phone pixel. That is enforced as byte identity: if
// the bundle the phone apps ship is byte-for-byte the reference bundle, the native shells are
// unchanged and every locked dependency is the same version, the phones cannot render differently.
//
//   node scripts/mobile/phoneFreeze.mjs check
//       Builds the phone bundle from the WORKING TREE the way scripts/mobile/build.mjs does
//       (vite.mobile.config.mjs, mode native-trial). It uses a fixed reference profile and none of
//       the local .env files, so only source decides the result. Then it compares:
//         1. every output file's sha256 with phone-freeze.json;
//         2. rora-frontend/android, rora-frontend/ios and capacitor.config.ts with the reference commit;
//         3. every package locked at the reference: same version and integrity (new packages are allowed).
//       Exit 0 = phone UI unchanged. Exit 1 = something reaches the phones.
//
//   node scripts/mobile/phoneFreeze.mjs record --approved-phone-release <git ref>
//       Re-records the reference. ONLY for a phone release the owner has approved, after both phones
//       are retested on it. The working tree must equal <ref> for rora-frontend/ and shared/.
//
// Desktop code stays out of the phone bundle by living in src/desktop/** and being entered only
// through a gated dynamic import:  if (import.meta.env.VITE_MOBILE_BUNDLED !== '1') import('./desktop/…')
// The mobile build defines VITE_MOBILE_BUNDLED as '1', so that branch, and everything it imports
// (JS and CSS), is removed from the phone bundle. See ../../PHONE-FREEZE.md.
import { build } from 'vite';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const repo = path.resolve(frontend, '..');
const MANIFEST = path.join(frontend, 'phone-freeze.json');
const OUT = path.join(frontend, 'dist-mobile'); // vite.mobile.config.mjs always writes here (its closeBundle copies public/ into it)
const NATIVE_PATHS = ['rora-frontend/android', 'rora-frontend/ios', 'rora-frontend/capacitor.config.ts'];
// A fixed, real-looking release profile. Both the record and every check use exactly this, so the
// comparison is like for like. It is NOT the profile of any store build and never ships.
const PROFILE = {
  RORA_RELEASE_CHANNEL: 'release',
  VITE_BACKEND_URL: 'https://api.rorasocial.com',
  VITE_MOBILE_SITE_ORIGIN: 'https://app.rorasocial.com',
  RORA_APP_ID: 'com.rorasocial.app',
  RORA_APP_NAME: 'Rora',
  RORA_LINK_HOST: 'app.rorasocial.com',
  RORA_APP_VERSION: '1.0.0',
  RORA_APP_BUILD: '2',
};

const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
const sha256 = data => createHash('sha256').update(data).digest('hex');

function hashTree(dir) {
  const files = {};
  (function walk(d) {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else files[path.relative(dir, full).split(path.sep).join('/')] = sha256(readFileSync(full));
    }
  })(dir);
  const sorted = Object.fromEntries(Object.keys(files).sort().map(k => [k, files[k]]));
  return { files: sorted, combined: sha256(Object.entries(sorted).map(([k, v]) => `${v}  ${k}`).join('\n')) };
}

async function buildPhoneBundle() {
  const saved = { ...process.env };
  const emptyEnvDir = mkdtempSync(path.join(os.tmpdir(), 'rora-phone-freeze-env-'));
  const cwd = process.cwd();
  try {
    for (const key of Object.keys(process.env)) if (/^(VITE_|RORA_)/.test(key)) delete process.env[key];
    Object.assign(process.env, PROFILE);
    process.chdir(frontend);
    await build({
      configFile: path.join(frontend, 'vite.mobile.config.mjs'),
      mode: 'native-trial',
      envDir: emptyEnvDir, // no .env* file can change what the phone bundle contains
      logLevel: 'error',
    });
    return hashTree(OUT);
  } finally {
    process.chdir(cwd);
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
    rmSync(emptyEnvDir, { recursive: true, force: true });
    // The output used the reference profile, not a store profile: never leave it where cap sync could ship it.
    rmSync(OUT, { recursive: true, force: true });
  }
}

function lockedPackages(text) {
  const lock = JSON.parse(text);
  return Object.fromEntries(Object.entries(lock.packages || {})
    .filter(([key]) => key !== '')
    .map(([key, v]) => [key, `${v.version || ''} ${v.integrity || v.resolved || ''}`]));
}

function nativeAndDependencyFindings(commit) {
  const findings = [];
  const changed = git('diff', '--name-only', commit, '--', ...NATIVE_PATHS).split('\n').filter(Boolean);
  const untracked = git('ls-files', '--others', '--exclude-standard', '--', ...NATIVE_PATHS).split('\n').filter(Boolean);
  for (const f of [...changed, ...untracked]) findings.push(`native shell changed: ${f}`);
  const before = lockedPackages(git('show', `${commit}:rora-frontend/package-lock.json`));
  const now = lockedPackages(readFileSync(path.join(frontend, 'package-lock.json'), 'utf8'));
  for (const [pkg, locked] of Object.entries(before)) {
    if (!(pkg in now)) findings.push(`dependency removed: ${pkg}`);
    else if (now[pkg] !== locked) findings.push(`dependency changed: ${pkg} (${locked.split(' ')[0]} -> ${now[pkg].split(' ')[0]})`);
  }
  return findings;
}

async function check() {
  if (!existsSync(MANIFEST)) throw new Error('phone-freeze.json is missing: the phone UI has no recorded reference');
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  const commit = manifest.reference.commit;
  const findings = nativeAndDependencyFindings(commit);
  const bundle = await buildPhoneBundle();
  const ref = manifest.bundle.files;
  for (const f of Object.keys(ref)) if (!(f in bundle.files)) findings.push(`phone bundle file missing: ${f}`);
  for (const [f, h] of Object.entries(bundle.files)) {
    if (!(f in ref)) findings.push(`phone bundle file added: ${f}`);
    else if (ref[f] !== h) findings.push(`phone bundle file changed: ${f}`);
  }
  if (!findings.length) {
    console.log(`PHONE UI FREEZE: PASS. The phone bundle is byte-identical to ${manifest.reference.ref} (${commit.slice(0, 12)}): ${Object.keys(ref).length} files, ${bundle.combined.slice(0, 16)}. Native shells and locked dependencies unchanged.`);
    return 0;
  }
  console.error(`PHONE UI FREEZE: FAIL. This change reaches the phone apps (reference ${manifest.reference.ref}, ${commit.slice(0, 12)}):`);
  for (const f of findings.slice(0, 40)) console.error(`  - ${f}`);
  if (findings.length > 40) console.error(`  ... and ${findings.length - 40} more`);
  console.error('\nPut desktop-only code under rora-frontend/src/desktop/ and enter it only through');
  console.error("  if (import.meta.env.VITE_MOBILE_BUNDLED !== '1') import('./desktop/...')");
  console.error(`Shared files you changed: git diff --stat ${commit.slice(0, 12)} -- rora-frontend/src rora-frontend/public ':!rora-frontend/src/desktop'`);
  console.error('See rora-frontend/PHONE-FREEZE.md. Changing the phones needs an owner-approved phone release.');
  return 1;
}

async function record(ref) {
  if (!ref) throw new Error('record needs --approved-phone-release <git ref> (an owner-approved phone release)');
  const commit = git('rev-parse', '--verify', `${ref}^{commit}`).trim();
  const dirty = git('diff', '--name-only', commit, '--', 'rora-frontend', 'shared').split('\n').filter(Boolean)
    .filter(f => f !== 'rora-frontend/phone-freeze.json' && f !== 'rora-frontend/scripts/mobile/phoneFreeze.mjs'
      && f !== 'rora-frontend/PHONE-FREEZE.md' && f !== 'rora-frontend/package.json');
  if (dirty.length) throw new Error(`the working tree differs from ${ref} in phone inputs; record only from that release:\n  ${dirty.slice(0, 20).join('\n  ')}`);
  const bundle = await buildPhoneBundle();
  const manifest = {
    note: 'Phone UI freeze (owner, 10 Nov 2026). Re-record ONLY for an owner-approved phone release. See PHONE-FREEZE.md.',
    reference: { ref, commit },
    profile: PROFILE,
    recordedWith: { node: process.version, platform: process.platform },
    bundle,
  };
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Recorded the phone UI reference ${ref} (${commit.slice(0, 12)}): ${Object.keys(bundle.files).length} files, ${bundle.combined.slice(0, 16)}.`);
  return 0;
}

const [command = 'check', flag, value] = process.argv.slice(2);
try {
  process.exitCode = command === 'record' && flag === '--approved-phone-release' ? await record(value)
    : command === 'check' ? await check()
    : (console.error('usage: phoneFreeze.mjs check | record --approved-phone-release <git ref>'), 2);
} catch (error) {
  console.error(`PHONE UI FREEZE: ERROR. ${error.message}`);
  process.exitCode = 2;
}
