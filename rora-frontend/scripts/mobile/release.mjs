import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveProfile, describeProfile } from './releaseProfile.mjs';
import { inspectArtifact } from './verifyArtifact.mjs';

/**
 * One command from a resolved profile to a verified, provenance-stamped
 * Android artifact.
 *
 *   node scripts/mobile/release.mjs --android-bundle     # the AAB Play takes
 *   node scripts/mobile/release.mjs --android-apk        # a sideloadable APK
 *   node scripts/mobile/release.mjs --plan               # resolve and stop
 *
 * ─── WHY THIS EXISTS RATHER THAN A README SECTION ──────────────────────────
 *
 * Through Phase 6 the release path was four commands in `docs/mobile/README.md`
 * with an environment variable that had to be exported by hand. That works
 * until the day someone forgets one, and the failure is not an error — it is
 * an artifact with the wrong link host, or last week's web bundle, or a
 * version number nobody bumped. Each of those ships.
 *
 * So the profile is resolved once, passed to every step, and then checked
 * against what actually came out of the archive.
 *
 * ─── WHAT IT WILL NOT DO ───────────────────────────────────────────────────
 *
 * It does not sign, upload, publish, or talk to a store. With no keystore it
 * produces a genuinely unsigned artifact and says so in the provenance;
 * `RORA_REQUIRE_SIGNING=1` turns that into a failure. There is no path here
 * that produces something described as a release signature that is not one.
 */

const root = fileURLToPath(new URL('../../', import.meta.url));
const args = process.argv.slice(2);
const wants = {
  bundle: args.includes('--android-bundle'),
  apk: args.includes('--android-apk'),
  planOnly: args.includes('--plan'),
};
if (!wants.bundle && !wants.apk && !wants.planOnly) wants.bundle = true;

function fail(message) {
  console.error(`\n  ${message}\n`);
  process.exit(1);
}

function run(command, commandArgs, { cwd = root, env = process.env } = {}) {
  const result = spawnSync(command, commandArgs, { cwd, env, stdio: 'inherit', shell: false });
  if (result.error) throw result.error;
  if (result.status !== 0) fail(`${command} ${commandArgs.join(' ')} exited ${result.status}`);
}

// ── Resolve, and say exactly what is about to be built ─────────────────────
let profile;
try {
  profile = resolveProfile(process.env, {
    allowPlaceholders: process.env.RORA_MOBILE_ALLOW_PLACEHOLDERS === '1',
  });
} catch (error) {
  fail(`Release profile is incomplete: ${error.message}`);
}

const description = describeProfile(profile);
console.log('\nRelease profile');
for (const [key, value] of Object.entries(description)) console.log(`  ${key.padEnd(20)} ${value}`);
if (profile.provisionalIdentity) {
  console.log('\n  NOTE: provisional trial identity. Not a store artifact.');
}
if (!profile.signing.configured) {
  console.log('  NOTE: no keystore supplied. The artifact will be genuinely unsigned.');
}
console.log('');
if (wants.planOnly) process.exit(0);

// The toolchain is not this repo's to install, so say which piece is missing
// rather than letting Gradle fail with a stack trace about a JVM.
const androidDir = path.join(root, 'android');
if (!process.env.JAVA_HOME || !existsSync(process.env.JAVA_HOME)) {
  fail('JAVA_HOME must point at a JDK 21 installation (see docs/mobile/README.md).');
}
if (!process.env.ANDROID_HOME || !existsSync(process.env.ANDROID_HOME)) {
  fail('ANDROID_HOME must point at an Android SDK with API 36 and build-tools 36.0.0.');
}

// ── Build the web bundle, then hand it to the native project ───────────────
const env = { ...process.env, RORA_MOBILE_ALLOW_PLACEHOLDERS: process.env.RORA_MOBILE_ALLOW_PLACEHOLDERS || '0' };
run(process.execPath, [path.join(root, 'scripts/mobile/build.mjs')], { env });
run(process.execPath, [path.join(root, 'node_modules/@capacitor/cli/bin/capacitor'), 'sync', 'android'], { env });

const gradleTasks = [];
if (wants.bundle) gradleTasks.push('bundleRelease');
if (wants.apk) gradleTasks.push('assembleRelease');
run(path.join(androidDir, 'gradlew'), [...gradleTasks, '--no-daemon'], { cwd: androidDir, env });

// ── Open what was produced and check it against the profile ────────────────
const artifacts = [
  wants.bundle && path.join(androidDir, 'app/build/outputs/bundle/release/app-release.aab'),
  wants.apk && path.join(androidDir, 'app/build/outputs/apk/release/app-release-unsigned.apk'),
  wants.apk && path.join(androidDir, 'app/build/outputs/apk/release/app-release.apk'),
].filter((file) => file && existsSync(file));
if (!artifacts.length) fail('Gradle reported success but produced no artifact at the expected path.');

const reports = artifacts.map((file) => inspectArtifact(file, { assetsDir: path.join(root, 'dist-mobile') }));
const issues = reports.flatMap((report) => report.issues.map((issue) => `${path.basename(report.artifact)}: ${issue}`));

// The output-metadata Gradle writes beside the artifact is the only place the
// resolved applicationId and versionCode appear after the build; compare them
// with the profile so a half-exported environment cannot pass silently.
const metadataPath = path.join(androidDir, 'app/build/outputs/apk/release/output-metadata.json');
let applied = null;
if (existsSync(metadataPath)) {
  const metadata = JSON.parse(readFileSync(metadataPath, 'utf8'));
  applied = {
    applicationId: metadata.applicationId,
    versionCode: metadata.elements?.[0]?.versionCode,
    versionName: metadata.elements?.[0]?.versionName,
  };
  if (applied.applicationId !== profile.appId) {
    issues.push(`built applicationId ${applied.applicationId} is not the profile's ${profile.appId}`);
  }
  if (String(applied.versionName) !== String(profile.version)) {
    issues.push(`built versionName ${applied.versionName} is not the profile's ${profile.version}`);
  }
  if (Number(applied.versionCode) !== Number(profile.build)) {
    issues.push(`built versionCode ${applied.versionCode} is not the profile's ${profile.build}`);
  }
}

const provenance = {
  producedAt: new Date().toISOString(),
  profile: description,
  toolchain: {
    node: process.version,
    javaHome: path.basename(process.env.JAVA_HOME),
    androidHome: path.basename(process.env.ANDROID_HOME),
  },
  applied,
  artifacts: reports,
  issues,
  // Said plainly, because a provenance file is exactly where an overstatement
  // becomes someone else's evidence.
  limits: [
    'Source and packaging evidence only. Nothing here was installed or run on a device.',
    'An unsigned artifact is not a store artifact; signing, upload and review are Phase 8.',
  ],
};

const outDir = path.join(root, 'android/app/build/outputs/rora');
mkdirSync(outDir, { recursive: true });
const provenancePath = path.join(outDir, 'release-provenance.json');
writeFileSync(provenancePath, `${JSON.stringify(provenance, null, 2)}\n`);

console.log('\nArtifacts');
for (const report of reports) {
  console.log(`  ${path.basename(report.artifact)}  ${report.bytes} bytes  ${report.signing.state}`);
  console.log(`    sha256 ${report.sha256}`);
  console.log(`    ${report.webAssets.packaged} web assets, ${report.nativeLibraries.length} native libraries, all 16 KB aligned: ${report.nativeLibraries.every((lib) => lib.segmentAligned)}`);
}
console.log(`\nProvenance ${path.relative(root, provenancePath)}`);

if (issues.length) {
  console.error(`\n${issues.length} issue(s):\n  ${issues.join('\n  ')}\n`);
  process.exitCode = 1;
}
