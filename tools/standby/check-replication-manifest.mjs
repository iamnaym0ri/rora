#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';

const mode = process.argv.includes('--json') ? 'json' : 'human';
const positional = process.argv.slice(2).filter((argument) => argument !== '--json');
const manifestPath = path.resolve(positional[0] || 'infra/standby/database-replication-manifest.yaml');
const publicationPath = path.resolve(positional[1] || 'infra/standby/sql/managed-publication.sql');
const categories = [
  'REPLICATE',
  'LOCAL_ONLY',
  'MANAGED_INTERNAL',
  'REBUILD_FROM_GIT',
  'STORAGE_MANAGED_SEPARATELY',
  'DERIVED_RECOMPUTABLE',
  'REVIEW_REQUIRED',
];

function fail(message) {
  const result = { status: 'INVALID', reason: message };
  process.stdout.write(mode === 'json' ? `${JSON.stringify(result)}\n` : `Replication manifest: INVALID — ${message}\n`);
  process.exit(2);
}

const manifest = fs.readFileSync(manifestPath, 'utf8');
const publication = fs.readFileSync(publicationPath, 'utf8');
const objectStart = manifest.indexOf('\nobjects:\n');
const objectEnd = manifest.indexOf('\nstorage_boundary:', objectStart);
if (objectStart < 0 || objectEnd < 0) fail('objects block was not found');

const parsed = Object.fromEntries(categories.map((category) => [category, []]));
let currentCategory = null;
for (const line of manifest.slice(objectStart, objectEnd).split(/\r?\n/)) {
  const heading = line.match(/^  ([A-Z_]+):(?: \[\])?$/);
  if (heading) {
    currentCategory = categories.includes(heading[1]) ? heading[1] : null;
    continue;
  }
  const item = line.match(/^    - ([a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*)$/);
  if (item && currentCategory) parsed[currentCategory].push(item[1]);
}

if (parsed.REPLICATE.length === 0) fail('REPLICATE is empty');
const ownership = new Map();
const duplicateAssignments = [];
for (const category of categories) {
  for (const relation of parsed[category]) {
    if (ownership.has(relation)) duplicateAssignments.push({ relation, categories: [ownership.get(relation), category] });
    else ownership.set(relation, category);
  }
}

const publicationTables = [...publication.matchAll(/^  "([a-z_][a-z0-9_]*)"\."([a-z_][a-z0-9_]*)"[,]?$/gm)]
  .map((match) => `${match[1]}.${match[2]}`);
const publicationSet = new Set(publicationTables);
const replicateSet = new Set(parsed.REPLICATE);
const missingFromPublication = parsed.REPLICATE.filter((relation) => !publicationSet.has(relation));
const extraInPublication = publicationTables.filter((relation) => !replicateSet.has(relation));
const storageObjectsSafe = parsed.STORAGE_MANAGED_SEPARATELY.includes('storage.objects')
  && !replicateSet.has('storage.objects');
const broadPublication = /FOR\s+ALL\s+TABLES/i.test(publication);

let status = 'GREEN';
let reason = 'manifest and explicit publication table list agree';
if (duplicateAssignments.length || missingFromPublication.length || extraInPublication.length
    || !storageObjectsSafe || broadPublication) {
  status = 'DRIFT';
  reason = 'manifest safety or publication parity failed';
} else if (parsed.REVIEW_REQUIRED.length > 0) {
  status = 'BLOCKED_REVIEW_REQUIRED';
  reason = 'continuity-critical tables still require an explicit decision';
}

const result = {
  status,
  reason,
  counts: Object.fromEntries(categories.map((category) => [category, parsed[category].length])),
  publicationTables: publicationTables.length,
  duplicateAssignments,
  missingFromPublication,
  extraInPublication,
  storageObjectsSafe,
  broadPublication,
};

if (mode === 'json') {
  process.stdout.write(`${JSON.stringify(result)}\n`);
} else {
  process.stdout.write(`Replication manifest: ${status} — ${reason}\n`);
  process.stdout.write(`  REPLICATE=${parsed.REPLICATE.length} publication_tables=${publicationTables.length} REVIEW_REQUIRED=${parsed.REVIEW_REQUIRED.length}\n`);
  process.stdout.write(`  storage.objects separate=${storageObjectsSafe} broad_publication=${broadPublication}\n`);
  if (missingFromPublication.length) process.stdout.write(`  missing_from_publication=${missingFromPublication.join(',')}\n`);
  if (extraInPublication.length) process.stdout.write(`  extra_in_publication=${extraInPublication.join(',')}\n`);
}
process.exit(status === 'GREEN' ? 0 : 1);
