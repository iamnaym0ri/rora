// Documentation checkpoint integrity. Reads product/source only; no build or phone input.
import assert from 'node:assert/strict';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../../../../..');
const baseline = 'dec33f2181d378b97cae4d62e7281a672d27692d';
const code = '7e5e51fa99dde20e50f9a0d1945720ea3e38c9da';
const importCommit = 'f069746c1ce96589efe368cfd5a3ac548e71b99b';
const originalRepo = 'C:/rw/verse-reader';
const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const trees = {};
for (const path of ['rora-frontend', 'rora-frontend/src', 'rora-frontend/android', 'rora-frontend/ios', 'backend-logic', 'shared']) {
  const a = git('rev-parse', `${baseline}:${path}`);
  assert.equal(a, git('rev-parse', `${code}:${path}`));
  trees[path] = a;
}
const baseDelta = git('diff', '--name-only', code, baseline).split('\n').filter(Boolean);
assert(baseDelta.every(path => path.startsWith('docs/')));
assert.equal(trees['backend-logic'], git('rev-parse', '1805fe28588588fc8b744c73ba0c0ca0f8d701da:backend-logic'));
assert.equal(git('diff', '--name-only', baseline, '--', 'rora-frontend', 'backend-logic', 'shared', 'rora-admin-portal', 'infra'), '');
assert.equal(JSON.parse(readFileSync(resolve(repo, 'shared/legal/release.json'))).activationAllowed, false);

const importFiles = [
  'reader-investigation-2026-10-17.md',
  'reader-investigation-2026-10-17-evidence/command-panel-inventory.md',
  'reader-investigation-2026-10-17-evidence/main-aesthetic-patterns-and-b5-overlaps.md',
  'reader-investigation-2026-10-17-evidence/shared-shell-findings.md',
];
const imported = {};
for (const path of importFiles) {
  const originalPath = `docs/reports/verse-experience/reader/${path}`;
  const original = readFileSync(resolve(originalRepo, originalPath));
  const copied = readFileSync(resolve(repo, 'docs/reports/verse-batch6/investigations/android', path));
  const committed = execFileSync('git', ['show', `${importCommit}:${originalPath}`], { cwd: originalRepo });
  assert(original.equals(copied), `Copied bytes: ${path}`);
  assert(original.equals(committed), `Original committed bytes: ${path}`);
  imported[path] = { sha256: hash(copied), bytes: copied.length };
}

const catalogs = [
  ['reader/presentation/readerLayoutCatalog.js', 'readerLayoutCatalogIds', 'readerLayoutIdFromProjection', 'reader.layout.ink_archive.v1', ['reader.layout.ink_archive.v1', 'reader.layout.reading_room.v1', 'reader.layout.broadsheet.v1']],
  ['channel-hub/presentation/channelHubLayoutCatalog.js', 'channelHubLayoutCatalogIds', 'channelHubLayoutIdFromProjection', 'channel_hub.layout.switchboard.v1', ['channel_hub.layout.switchboard.v1', 'channel_hub.layout.stage_forward_rail.v1', 'channel_hub.layout.community_map.v1']],
  ['showcase/presentation/showcaseLayoutCatalog.js', 'showcaseLayoutCatalogIds', 'showcaseLayoutIdFromProjection', 'showcase.layout.homeRail.v1', ['showcase.layout.homeRail.v1', 'showcase.layout.promenade.v1', 'showcase.layout.cabinet.v1']],
];
const layoutIds = [];
for (const [path, idsName, normalizeName, canonical, expected] of catalogs) {
  const module = await import(pathToFileURL(resolve(repo, 'rora-frontend/src/blocks/features', path)));
  assert.deepEqual(module[idsName](), expected);
  for (const absent of [undefined, null, '']) assert.equal(module[normalizeName](absent), canonical);
  for (const present of ['unknown-layout', 42, false]) assert.equal(module[normalizeName](present), present);
  layoutIds.push(...expected);
}

const map = readFileSync(resolve(repo, 'docs/reports/verse-batch6/android/source-map.md'), 'utf8');
const mapped = {};
for (const [, shorthand] of map.matchAll(/`((?:src|android|ios|backend-logic)\/[^`]+)`/g)) {
  const clean = shorthand.replace(/:\d+$/, '');
  const path = clean.startsWith('backend-logic/') ? clean : `rora-frontend/${clean}`;
  assert(existsSync(resolve(repo, path)), `Missing map path: ${path}`);
  if (path.endsWith('/')) continue;
  mapped[path] = git('rev-parse', `${baseline}:${path}`);
}
const ledger = readFileSync(resolve(repo, 'docs/reports/verse-batch6/ledger.md'), 'utf8');
const ids = [...ledger.matchAll(/^\| (B6-1\.\d{2}) \|/gm)].map(match => match[1]);
assert.deepEqual(ids, Array.from({ length: 26 }, (_, i) => `B6-1.${String(i + 1).padStart(2, '0')}`));
const output = {
  evidence: 'C; repository/document integrity, not rendered or physical proof',
  at: new Date().toISOString(), baseline, executable: code,
  branch: git('branch', '--show-current'), trees,
  baseDeltaDocsOnly: true, backendEqualsReportedReleaseSource: true,
  productDiff: [], activationAllowed: false,
  importSource: { path: originalRepo, commit: importCommit }, imported,
  layoutIds, normalization: 'absent defaults; present unknown passes through for registry rejection',
  mappedFiles: mapped, ledgerIds: ids,
};
writeFileSync(resolve(here, 'verification.json'), `${JSON.stringify(output, null, 2)}\n`);
process.stdout.write(`PASS: 6 baseline trees, 4 exact imports, 9 layouts, ${Object.keys(mapped).length} mapped paths, 26 ledger rows; product unchanged.\n`);
