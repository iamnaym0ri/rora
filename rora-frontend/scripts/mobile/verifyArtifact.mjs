import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readZip, entryBytes, loadSegmentAlignments } from './zipEntries.mjs';

/**
 * What is actually inside a built Android artifact.
 *
 * Every earlier phase's native evidence was the build log: Gradle said it
 * packaged the bundle, so the bundle was packaged. That is a record of an
 * intention. This opens the archive and asks it directly — which web assets
 * are in there, are the native libraries aligned for a 16 KB page, is it
 * signed, and is anything in it that the private-data-plane guard forbids.
 *
 * An APK and an AAB are both answered, because they fail differently: an APK
 * is what a phone installs, an AAB is what Play takes apart and rebuilds.
 *
 *   node scripts/mobile/verifyArtifact.mjs <artifact> [--assets dist-mobile]
 */

const PAGE = 16384;
const root = fileURLToPath(new URL('../../', import.meta.url));

// Repeated from `assertPrivateDataPlaneBundle.mjs` rather than imported: that
// script walks a directory and exits the process, and the point here is to ask
// the same question of the bytes that were actually packaged, after Gradle and
// Capacitor have both had a turn at them.
const FORBIDDEN = [
  ['managed provider hostname', /[a-z0-9-]+\.supabase\.co/i],
  ['private Storage hostname', /data\.rorasocial\.com/i],
  ['direct Storage object path', /\/storage\/v1\/object\//i],
  ['provider realtime package', /@supabase\/realtime-js/i],
  ['provider browser client', /SupabaseClient/i],
];

const TEXTUAL = /\.(css|html|js|json|map|svg|txt)$/;

export function inspectArtifact(file, { assetsDir = null } = {}) {
  const buffer = readFileSync(file);
  const entries = readZip(buffer);
  const kind = file.endsWith('.aab') ? 'aab' : 'apk';
  // An AAB keeps everything under `base/`; an APK does not.
  const prefix = kind === 'aab' ? 'base/' : '';

  const report = {
    artifact: path.relative(root, file),
    kind,
    bytes: buffer.length,
    sha256: createHash('sha256').update(buffer).digest('hex'),
    entries: entries.length,
    nativeLibraries: [],
    webAssets: { packaged: 0, matchedSource: null, missing: [], changed: [] },
    signing: { v1: false, v2OrLater: false, state: 'unsigned' },
    forbidden: [],
    issues: [],
  };

  // ── Native libraries ─────────────────────────────────────────────────────
  for (const entry of entries.filter((e) => e.name.endsWith('.so'))) {
    const abi = entry.name.split('/').at(-2);
    const elf = entryBytes(buffer, entry);
    const alignments = loadSegmentAlignments(elf);
    const segmentAligned = alignments.every((value) => value >= PAGE);
    // Only meaningful for an APK: an AAB's offsets are not what gets installed.
    const stored = entry.method === 0;
    const archiveAligned = kind === 'aab' ? null : stored && entry.dataOffset % PAGE === 0;

    report.nativeLibraries.push({
      name: entry.name, abi,
      segmentAlignment: alignments.map((value) => `0x${value.toString(16)}`),
      segmentAligned, stored, archiveAligned,
    });
    if (!segmentAligned) {
      report.issues.push(`${entry.name}: ELF LOAD segments are not 16 KB aligned (${alignments.join(', ')})`);
    }
    if (archiveAligned === false) {
      report.issues.push(`${entry.name}: not stored page-aligned in the APK`);
    }
  }
  // 64-bit ABIs are the ones 16 KB pages apply to; say so if none shipped.
  if (!report.nativeLibraries.some((lib) => lib.abi === 'arm64-v8a')) {
    report.issues.push('no arm64-v8a native library found; check the packaged ABI set');
  }

  // ── Web assets ───────────────────────────────────────────────────────────
  const packaged = new Map();
  for (const entry of entries) {
    if (!entry.name.startsWith(`${prefix}assets/public/`)) continue;
    const relative = entry.name.slice(`${prefix}assets/public/`.length);
    if (!relative) continue;
    packaged.set(relative, entry);
  }
  report.webAssets.packaged = packaged.size;
  if (!packaged.has('index.html')) report.issues.push('no assets/public/index.html: the app has no entrypoint');

  if (assetsDir && existsSync(assetsDir)) {
    // The artifact must carry the bundle that was just built, not whatever
    // `cap sync` last copied. A stale asset set is the failure that looks like
    // a working build and ships last week's product.
    report.webAssets.matchedSource = path.relative(root, assetsDir);
    const walk = (dir, base = '') => readdirSync(dir, { withFileTypes: true }).flatMap((item) => {
      const full = path.join(dir, item.name);
      return item.isDirectory() ? walk(full, path.posix.join(base, item.name)) : [[path.posix.join(base, item.name), full]];
    });
    for (const [relative, full] of walk(assetsDir)) {
      const entry = packaged.get(relative);
      if (!entry) { report.webAssets.missing.push(relative); continue; }
      if (statSync(full).size !== entry.size) { report.webAssets.changed.push(relative); continue; }
      const source = createHash('sha256').update(readFileSync(full)).digest('hex');
      const shipped = createHash('sha256').update(entryBytes(buffer, entry)).digest('hex');
      if (source !== shipped) report.webAssets.changed.push(relative);
    }
    if (report.webAssets.missing.length) {
      report.issues.push(`${report.webAssets.missing.length} built asset(s) are not in the artifact`);
    }
    if (report.webAssets.changed.length) {
      report.issues.push(`${report.webAssets.changed.length} packaged asset(s) differ from the built bundle`);
    }
  }

  // ── Exposure guard, against the packaged bytes ───────────────────────────
  for (const [relative, entry] of packaged) {
    if (!TEXTUAL.test(relative)) continue;
    const text = entryBytes(buffer, entry).toString('utf8');
    for (const [label, pattern] of FORBIDDEN) {
      if (pattern.test(text)) report.forbidden.push(`${label}: assets/public/${relative}`);
    }
  }
  if (report.forbidden.length) report.issues.push(`${report.forbidden.length} forbidden private-data-plane finding(s)`);

  // ── Signing ──────────────────────────────────────────────────────────────
  // v1 leaves files in META-INF. v2 and later live in a block before the
  // central directory, whose magic is the only honest way to detect them here.
  report.signing.v1 = entries.some((e) => /^META-INF\/.*\.(RSA|DSA|EC)$/i.test(e.name));
  report.signing.v2OrLater = buffer.includes(Buffer.from('APK Sig Block 42', 'utf8'));
  if (kind === 'aab') {
    // A bundle is signed with the upload key, and Play re-signs what it
    // generates. Saying "unsigned" about an AAB would be misleading either way.
    report.signing.state = report.signing.v1 ? 'jar-signed' : 'unsigned-upload-bundle';
  } else {
    report.signing.state = report.signing.v2OrLater ? 'signed'
      : report.signing.v1 ? 'v1-only' : 'unsigned';
  }

  return report;
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const [, , file, ...rest] = process.argv;
  if (!file) {
    console.error('usage: node scripts/mobile/verifyArtifact.mjs <artifact.apk|artifact.aab> [--assets <dir>]');
    process.exit(2);
  }
  const assetsFlag = rest.indexOf('--assets');
  const assetsDir = assetsFlag >= 0 ? path.resolve(rest[assetsFlag + 1]) : path.join(root, 'dist-mobile');
  const report = inspectArtifact(path.resolve(file), { assetsDir });
  console.log(JSON.stringify(report, null, 2));
  if (report.issues.length) {
    console.error(`\n${report.issues.length} issue(s):\n  ${report.issues.join('\n  ')}`);
    process.exitCode = 1;
  }
}
