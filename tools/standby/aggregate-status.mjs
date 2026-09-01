#!/usr/bin/env node

import fs from 'node:fs';

function readComponent(name, filePath, exitCode) {
  try {
    return { name, exitCode, result: JSON.parse(fs.readFileSync(filePath, 'utf8')) };
  } catch {
    return {
      name,
      exitCode,
      result: { status: 'BLOCKED', reason: `${name} status tool did not return machine-readable output` },
    };
  }
}

const [mode, dbPath, dbExit, storagePath, storageExit, schemaPath, schemaExit,
  manifestPath, manifestExit] = process.argv.slice(2);
if (!['human', 'json'].includes(mode) || !manifestExit) {
  process.stderr.write('usage: aggregate-status.mjs MODE DB_FILE DB_EXIT STORAGE_FILE STORAGE_EXIT SCHEMA_FILE SCHEMA_EXIT MANIFEST_FILE MANIFEST_EXIT\n');
  process.exit(2);
}

const components = [
  readComponent('database', dbPath, Number(dbExit)),
  readComponent('storage', storagePath, Number(storageExit)),
  readComponent('schema', schemaPath, Number(schemaExit)),
  readComponent('manifest', manifestPath, Number(manifestExit)),
];
const blocked = components.filter(({ exitCode }) => exitCode !== 0);
const databasePrepared = components[0].result.status === 'PREPARED_NOT_ACTIVE';
const overall = blocked.length > 0
  ? 'BLOCKED'
  : databasePrepared
    ? 'GREEN_PREPARED_NOT_ACTIVE'
    : 'GREEN';
const result = {
  status: overall,
  note: 'This is component status only; the activation gate also requires Opus GREEN and manifest review.',
  components: Object.fromEntries(components.map(({ name, result: value }) => [name, value])),
};

if (mode === 'json') {
  process.stdout.write(`${JSON.stringify(result)}\n`);
} else {
  process.stdout.write(`Warm standby component status: ${overall}\n`);
  for (const { name, result: value } of components) {
    process.stdout.write(`  ${name}=${value.status}${value.reason ? ` — ${value.reason}` : ''}\n`);
  }
  process.stdout.write(`  ${result.note}\n`);
}

process.exit(blocked.length > 0 ? 1 : 0);
