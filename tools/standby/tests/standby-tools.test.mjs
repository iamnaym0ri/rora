#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
const toolsDirectory = path.resolve(testDirectory, '..');
const repositoryRoot = path.resolve(toolsDirectory, '../..');
const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'rora-standby-tools-'));

function writeJson(name, value) {
  const filePath = path.join(temporaryDirectory, name);
  fs.writeFileSync(filePath, `${JSON.stringify(value)}\n`);
  return filePath;
}

function writeLines(name, values) {
  const filePath = path.join(temporaryDirectory, name);
  fs.writeFileSync(filePath, `${values.join('\n')}\n`);
  return filePath;
}

try {
  const buckets = writeLines('buckets.txt', ['media']);
  const managedBuckets = writeLines('managed-buckets.txt', ['media']);
  const standbyBuckets = writeLines('standby-buckets.txt', ['media', 'retained']);
  writeJson('managed-media.json', [
    { Path: 'same.jpg', Size: 10, Hashes: { MD5: 'same' } },
    { Path: 'new.jpg', Size: 4, Hashes: { MD5: 'new' } },
    { Path: 'changed.jpg', Size: 8, Hashes: { MD5: 'managed' } },
  ]);
  writeJson('standby-media.json', [
    { Path: 'same.jpg', Size: 10, Hashes: { MD5: 'same' } },
    { Path: 'old.jpg', Size: 2, Hashes: { MD5: 'old' } },
    { Path: 'changed.jpg', Size: 8, Hashes: { MD5: 'standby' } },
  ]);

  const storageRun = spawnSync(process.execPath, [
    path.join(toolsDirectory, 'compare-storage-inventory.mjs'),
    '--inventory-dir', temporaryDirectory,
    '--buckets-file', buckets,
    '--managed-buckets-file', managedBuckets,
    '--standby-buckets-file', standbyBuckets,
    '--json',
  ], { encoding: 'utf8' });
  assert.equal(storageRun.status, 0, storageRun.stderr);
  const storage = JSON.parse(storageRun.stdout);
  assert.equal(storage.status, 'SYNC_NEEDED');
  assert.equal(storage.totals.copyCandidates, 2);
  assert.equal(storage.totals.deleteCandidates, 1);
  assert.equal(storage.totals.hashMismatches, 1);
  assert.deepEqual(storage.bucketMismatch.standbyOnly, ['retained']);

  const primary = writeJson('primary.json', {
    serverVersionNum: 170006,
    walLevel: 'logical',
    publicationExists: true,
    slotExists: true,
    slotActive: true,
    retainedWalBytes: 100,
  });
  const standby = writeJson('standby.json', {
    serverVersionNum: 170006,
    subscriptionExists: true,
    subscriptionEnabled: true,
    workerStatus: 'streaming',
    messageReceiptAgeSeconds: 10,
  });
  const databaseRun = spawnSync(process.execPath, [
    path.join(toolsDirectory, 'render-db-status.mjs'), primary, standby, 'json',
  ], { encoding: 'utf8' });
  assert.equal(databaseRun.status, 0, databaseRun.stderr);
  assert.equal(JSON.parse(databaseRun.stdout).status, 'GREEN');

  const inactivePrimary = writeJson('inactive-primary.json', {
    serverVersionNum: 170006,
    walLevel: 'logical',
    publicationExists: false,
    slotExists: false,
    slotActive: false,
    retainedWalBytes: 0,
  });
  const inactiveStandby = writeJson('inactive-standby.json', {
    serverVersionNum: 170006,
    subscriptionExists: false,
    subscriptionEnabled: false,
  });
  const inactiveRun = spawnSync(process.execPath, [
    path.join(toolsDirectory, 'render-db-status.mjs'), inactivePrimary, inactiveStandby, 'json',
  ], { encoding: 'utf8' });
  assert.equal(inactiveRun.status, 0, inactiveRun.stderr);
  assert.equal(JSON.parse(inactiveRun.stdout).status, 'PREPARED_NOT_ACTIVE');

  const publicationRun = spawnSync(process.execPath, [
    path.join(toolsDirectory, 'render-managed-publication.mjs'),
    path.join(repositoryRoot, 'infra/standby/database-replication-manifest.yaml'),
  ], { encoding: 'utf8' });
  assert.equal(publicationRun.status, 0, publicationRun.stderr);
  assert.match(publicationRun.stdout, /Explicit REPLICATE table count: 177/);
  assert.doesNotMatch(publicationRun.stdout, /"storage"\."objects"/);
  assert.doesNotMatch(publicationRun.stdout, /FOR ALL TABLES/);

  process.stdout.write('standby tool tests: 16 assertions passed\n');
} finally {
  fs.rmSync(temporaryDirectory, { recursive: true, force: true });
}
