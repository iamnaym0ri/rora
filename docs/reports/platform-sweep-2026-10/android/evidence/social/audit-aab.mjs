import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { inspectArtifact } from '../../../../../../rora-frontend/scripts/mobile/verifyArtifact.mjs';
import { readZip, entryBytes } from '../../../../../../rora-frontend/scripts/mobile/zipEntries.mjs';

const artifact = process.argv[2];
assert.ok(artifact?.endsWith('.aab'));
const bytes = readFileSync(artifact), entries = readZip(bytes);
const report = inspectArtifact(artifact, { assetsDir: new URL('../../../../../../rora-frontend/dist-mobile', import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1') });
const patterns = [
  ['private-key', /-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/g],
  ['aws-access-key', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g],
  ['github-token', /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/g],
  ['jwt-shape', /\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\b/g],
  ['assigned-secret-literal', /(?:client_secret|service_role_key|secret_access_key|private_key)\s*["']?\s*[:=]\s*["'][^"']{12,}["']/gi],
];
const hits = [], fixtureHits = [];
let scanned = 0;
const classNames = {
  firebaseMessaging: 'Lcom/google/firebase/messaging/FirebaseMessaging;',
  firebaseInstallations: 'Lcom/google/firebase/installations/FirebaseInstallations;',
  firebaseAnalytics: 'Lcom/google/firebase/analytics/FirebaseAnalytics;',
  firebaseCrashlytics: 'Lcom/google/firebase/crashlytics/FirebaseCrashlytics;',
  advertisingId: 'Lcom/google/android/gms/ads/identifier/AdvertisingIdClient;',
  ageSignals: 'Lcom/google/android/play/agesignals/AgeSignalsManager;',
};
const dexClassMarkers = Object.fromEntries(Object.keys(classNames).map(k => [k, false]));
for (const entry of entries.filter(e => /\.(?:js|html|css|json|map|xml|txt|pem|key|dex)$/.test(e.name))) {
  scanned++;
  const text = entryBytes(bytes, entry).toString('utf8');
  for (const [rule, pattern] of patterns) {
    const count = [...text.matchAll(pattern)].length;
    if (count) hits.push({ entry: entry.name, rule, count });
  }
  if (/\.(js|html|json)$/.test(entry.name)) {
    for (const marker of ['__B6_DEVICE_FIXTURE__', '__B6_DE_FIXTURE__', '/tests/fixtures/', 'verse-b6-device-data.json']) {
      if (text.includes(marker)) fixtureHits.push({ entry: entry.name, marker });
    }
  }
  if (entry.name.endsWith('.dex')) for (const [name, marker] of Object.entries(classNames)) dexClassMarkers[name] ||= text.includes(marker);
}
const config = JSON.parse(entryBytes(bytes, entries.find(e => e.name === 'base/assets/capacitor.config.json')));
const manifest = readFileSync(new URL('bundle-manifest.xml', import.meta.url), 'utf8');
const bundleConfig = JSON.parse(readFileSync(new URL('bundle-config.json', import.meta.url), 'utf8'));
const result = {
  ...report,
  at: new Date().toISOString(),
  source: 'f13b4f1c485aa4ae6fecab0a69c87b8edb6385db',
  frontendTree: 'd41216028d5c9331694ea911e73a62e1c191ccd7',
  evidenceKind: 'local release-signed audit AAB; not installed, uploaded, final combined R or Play acceptance',
  config: { appId: config.appId, hostname: config.server?.hostname, androidScheme: config.server?.androidScheme, cleartext: config.server?.cleartext, serverUrlPresent: !!config.server?.url, allowNavigation: config.server?.allowNavigation || [], allowMixedContent: config.android?.allowMixedContent, debugOverride: config.android?.webContentsDebuggingEnabled ?? null },
  manifest: { sha256: createHash('sha256').update(manifest).digest('hex'), target36: /android:targetSdkVersion="36"/.test(manifest), debuggableTrue: /android:debuggable="true"/.test(manifest), testOnlyTrue: /android:testOnly="true"/.test(manifest), versionCode2: /android:versionCode="2"/.test(manifest), applicationId: /package="com.rorasocial.app"/.test(manifest) },
  bundleAlignment: bundleConfig.optimizations?.uncompressNativeLibraries?.alignment,
  secretPatternScan: { scanned, hits, limitation: 'Bounded known-format/named-literal scan only; no universal absence claim. Values never emitted.' },
  devFixtureMarkerScan: { markers: 4, hits: fixtureHits, limitation: 'Enumerated markers only, plus production import/build guards.' },
  dexClassMarkers,
  maps: entries.filter(e => e.name.endsWith('.map')).map(e => e.name),
};
writeFileSync(new URL('aab-audit.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
assert.deepEqual(result.issues, []);
assert.deepEqual(hits, []);
assert.deepEqual(fixtureHits, []);
assert.equal(result.bundleAlignment, 'PAGE_ALIGNMENT_16K');
assert.equal(result.manifest.target36, true);
assert.equal(result.manifest.debuggableTrue, false);
assert.equal(result.manifest.testOnlyTrue, false);
assert.equal(result.signing.state, 'jar-signed');
process.stdout.write(JSON.stringify({ sha256: result.sha256, bytes: result.bytes, libraries: result.nativeLibraries.length, assets: result.webAssets.packaged, issues: result.issues, scanned, hits: hits.length, bundleAlignment: result.bundleAlignment, manifest: result.manifest, dexClassMarkers }, null, 2) + '\n');
