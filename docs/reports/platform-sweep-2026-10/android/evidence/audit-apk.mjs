import { readFileSync, writeFileSync } from 'node:fs';
import { inspectArtifact } from '../../../../../rora-frontend/scripts/mobile/verifyArtifact.mjs';
import { readZip, entryBytes } from '../../../../../rora-frontend/scripts/mobile/zipEntries.mjs';
const file = process.argv[2];
if (!file) throw new Error('APK path required');
// Inspect the retained artifact itself; this checkout's dist-mobile is unrelated.
const report = inspectArtifact(file);
const bytes = readFileSync(file), entries = readZip(bytes);
const patterns = [
  ['private-key', /-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/g],
  ['aws-access-key', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g],
  ['github-token', /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/g],
  ['jwt-shape', /\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\b/g],
  ['assigned-secret-literal', /(?:client_secret|service_role_key|secret_access_key|private_key)\s*["']?\s*[:=]\s*["'][^"']{12,}["']/gi],
];
const hits = [];
let scanned = 0;
for (const entry of entries.filter(e => /\.(?:js|html|css|json|map|xml|txt|pem|key|dex)$/.test(e.name))) {
  scanned++;
  const text = entryBytes(bytes, entry).toString('utf8');
  for (const [rule, pattern] of patterns) {
    const count = [...text.matchAll(pattern)].length;
    if (count) hits.push({ entry: entry.name, rule, count });
  }
}
const configEntry = entries.find(e => e.name === 'assets/capacitor.config.json');
const config = JSON.parse(entryBytes(bytes, configEntry));
const result = { ...report, at: new Date().toISOString(), evidenceKind: 'retained development artifact, not freshly read from phone and not a release AAB', config: { appId: config.appId, hostname: config.server?.hostname, androidScheme: config.server?.androidScheme, cleartext: config.server?.cleartext, serverUrlPresent: !!config.server?.url, allowNavigation: config.server?.allowNavigation || [], allowMixedContent: config.android?.allowMixedContent, debugOverride: config.android?.webContentsDebuggingEnabled ?? null }, secretPatternScan: { scanned, hits, limitation: 'Known-format and named-literal pattern check only. Zero hits does not establish absence of every possible credential. Values never emitted.' }, mapFiles: entries.filter(e => e.name.endsWith('.map')).map(e => e.name) };
writeFileSync(new URL('apk-audit.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify(result, null, 2) + '\n');
