#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';

function fail(message) {
  process.stderr.write(`storage inventory comparator: ${message}\n`);
  process.exit(2);
}

function parseArgs(argv) {
  const options = { mode: 'human' };
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (key === '--json') {
      options.mode = 'json';
      continue;
    }
    if (!['--inventory-dir', '--buckets-file', '--managed-buckets-file', '--standby-buckets-file'].includes(key)) {
      fail(`unknown argument: ${key}`);
    }
    const value = argv[index + 1];
    if (!value) fail(`${key} requires a value`);
    options[key.slice(2).replaceAll('-', '_')] = value;
    index += 1;
  }
  for (const key of ['inventory_dir', 'buckets_file', 'managed_buckets_file', 'standby_buckets_file']) {
    if (!options[key]) fail(`missing --${key.replaceAll('_', '-')}`);
  }
  return options;
}

function lines(filePath) {
  return fs.readFileSync(filePath, 'utf8').split(/\r?\n/).filter(Boolean);
}

function inventory(filePath) {
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!Array.isArray(parsed)) fail(`inventory is not an array: ${filePath}`);
  return new Map(parsed.filter((item) => !item.IsDir).map((item) => [item.Path, item]));
}

function commonHash(managed, standby) {
  const managedHashes = managed.Hashes || {};
  const standbyHashes = standby.Hashes || {};
  const preference = ['MD5', 'SHA-1', 'SHA1', 'CRC32', 'QuickXorHash'];
  const name = preference.find((candidate) => managedHashes[candidate] && standbyHashes[candidate]);
  if (!name) return null;
  return { name, managed: managedHashes[name], standby: standbyHashes[name] };
}

const options = parseArgs(process.argv.slice(2));
const selectedBuckets = lines(options.buckets_file);
const managedBuckets = new Set(lines(options.managed_buckets_file));
const standbyBuckets = new Set(lines(options.standby_buckets_file));

const result = {
  status: 'GREEN',
  bucketMismatch: {
    managedOnly: [...managedBuckets].filter((bucket) => !standbyBuckets.has(bucket)).sort(),
    standbyOnly: [...standbyBuckets].filter((bucket) => !managedBuckets.has(bucket)).sort(),
  },
  buckets: [],
  totals: {
    managedObjects: 0,
    standbyObjects: 0,
    managedOnlyObjects: 0,
    standbyOnlyObjects: 0,
    sizeMismatches: 0,
    hashMismatches: 0,
    hashUnavailable: 0,
    copyCandidates: 0,
    deleteCandidates: 0,
  },
  deletionPolicy: 'delayed; no deletes are performed by this tool',
};

for (const bucket of selectedBuckets) {
  if (!/^[A-Za-z0-9._-]+$/.test(bucket)) fail(`unsafe bucket name: ${bucket}`);
  const managed = inventory(path.join(options.inventory_dir, `managed-${bucket}.json`));
  const standby = inventory(path.join(options.inventory_dir, `standby-${bucket}.json`));
  const bucketResult = {
    bucket,
    managedObjects: managed.size,
    standbyObjects: standby.size,
    managedOnly: [],
    standbyOnly: [],
    mismatches: [],
    hashUnavailable: [],
  };

  for (const [objectPath, source] of managed) {
    const target = standby.get(objectPath);
    if (!target) {
      bucketResult.managedOnly.push(objectPath);
      continue;
    }
    if (Number(source.Size) !== Number(target.Size)) {
      bucketResult.mismatches.push({
        path: objectPath,
        reason: 'size',
        managedSize: Number(source.Size),
        standbySize: Number(target.Size),
      });
      continue;
    }
    const hash = commonHash(source, target);
    if (!hash) {
      bucketResult.hashUnavailable.push(objectPath);
    } else if (hash.managed !== hash.standby) {
      bucketResult.mismatches.push({ path: objectPath, reason: `hash:${hash.name}` });
    }
  }

  for (const objectPath of standby.keys()) {
    if (!managed.has(objectPath)) bucketResult.standbyOnly.push(objectPath);
  }

  const sizeMismatches = bucketResult.mismatches.filter((item) => item.reason === 'size').length;
  const hashMismatches = bucketResult.mismatches.length - sizeMismatches;
  result.totals.managedObjects += managed.size;
  result.totals.standbyObjects += standby.size;
  result.totals.managedOnlyObjects += bucketResult.managedOnly.length;
  result.totals.standbyOnlyObjects += bucketResult.standbyOnly.length;
  result.totals.sizeMismatches += sizeMismatches;
  result.totals.hashMismatches += hashMismatches;
  result.totals.hashUnavailable += bucketResult.hashUnavailable.length;
  result.totals.copyCandidates += bucketResult.managedOnly.length + bucketResult.mismatches.length;
  result.totals.deleteCandidates += bucketResult.standbyOnly.length;
  result.buckets.push(bucketResult);
}

if (result.totals.copyCandidates > 0 || result.bucketMismatch.managedOnly.length > 0) {
  result.status = 'SYNC_NEEDED';
} else if (result.totals.deleteCandidates > 0 || result.bucketMismatch.standbyOnly.length > 0) {
  result.status = 'GREEN_WITH_RETAINED_OBJECTS';
}

if (options.mode === 'json') {
  process.stdout.write(`${JSON.stringify(result)}\n`);
} else {
  process.stdout.write(`Storage standby dry run: ${result.status}\n`);
  process.stdout.write(`  buckets managed-only=${result.bucketMismatch.managedOnly.length} standby-only=${result.bucketMismatch.standbyOnly.length}\n`);
  process.stdout.write(`  objects managed=${result.totals.managedObjects} standby=${result.totals.standbyObjects}\n`);
  process.stdout.write(`  copy_candidates=${result.totals.copyCandidates} delete_candidates=${result.totals.deleteCandidates}\n`);
  process.stdout.write(`  size_mismatches=${result.totals.sizeMismatches} hash_mismatches=${result.totals.hashMismatches} hash_unavailable=${result.totals.hashUnavailable}\n`);
  for (const bucket of result.buckets) {
    for (const objectPath of bucket.managedOnly) {
      process.stdout.write(`  MANAGED_ONLY ${bucket.bucket}/${objectPath}\n`);
    }
    for (const mismatch of bucket.mismatches) {
      process.stdout.write(`  MISMATCH ${mismatch.reason} ${bucket.bucket}/${mismatch.path}\n`);
    }
    for (const objectPath of bucket.standbyOnly) {
      process.stdout.write(`  STANDBY_ONLY ${bucket.bucket}/${objectPath}\n`);
    }
    for (const objectPath of bucket.hashUnavailable) {
      process.stdout.write(`  HASH_UNAVAILABLE ${bucket.bucket}/${objectPath}\n`);
    }
  }
  process.stdout.write('  deletion_policy=delayed (this tool never deletes)\n');
}
