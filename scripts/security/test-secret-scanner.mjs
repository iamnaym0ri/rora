#!/usr/bin/env node

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const scannerPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'scan-secrets.mjs');
const fixtureDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'rora-secret-scan-'));

function runScanner(filePath) {
  return spawnSync(process.execPath, [scannerPath, '--no-allowlist', '--path', filePath], {
    encoding: 'utf8',
  });
}

try {
  const fakeUrl = [
    'postgresql',
    '://future_leak_user',
    ':future_leak_password',
    '@db.invalid:5432/example',
  ].join('');
  const leakedFixture = path.join(fixtureDirectory, 'representative-leak.txt');
  fs.writeFileSync(leakedFixture, `${fakeUrl}\n`, { mode: 0o600 });

  const leakedResult = runScanner(leakedFixture);
  const leakedOutput = `${leakedResult.stdout}${leakedResult.stderr}`;
  assert.equal(leakedResult.status, 1);
  assert.match(leakedOutput, /database-url-password/);
  assert.match(leakedOutput, /value redacted/);
  assert.equal(leakedOutput.includes(fakeUrl), false);
  assert.equal(leakedOutput.includes('future_leak_password'), false);

  const allowedFixture = path.join(fixtureDirectory, 'allowed-placeholder.txt');
  fs.writeFileSync(
    allowedFixture,
    `${fakeUrl} # secret-scan: allow=database-url-password\n`,
    { mode: 0o600 },
  );

  const allowedResult = runScanner(allowedFixture);
  assert.equal(allowedResult.status, 0);
  assert.match(allowedResult.stdout, /1 local suppression\(s\) applied/);

  const jwtHeader = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const jwtPayload = Buffer.from(JSON.stringify({ role: 'service_role', iss: 'fake-test' })).toString('base64url');
  const jwtSignature = crypto.randomBytes(24).toString('base64url');
  const fakeServiceRoleJwt = [jwtHeader, jwtPayload, jwtSignature].join('.');
  const jwtFixture = path.join(fixtureDirectory, 'representative-service-role.txt');
  fs.writeFileSync(jwtFixture, `${fakeServiceRoleJwt}\n`, { mode: 0o600 });

  const jwtResult = runScanner(jwtFixture);
  const jwtOutput = `${jwtResult.stdout}${jwtResult.stderr}`;
  assert.equal(jwtResult.status, 1);
  assert.match(jwtOutput, /supabase-service-role-jwt/);
  assert.equal(jwtOutput.includes(fakeServiceRoleJwt), false);

  process.stdout.write('Secret scanner tests passed with redacted findings and local suppression.\n');
} finally {
  fs.rmSync(fixtureDirectory, { recursive: true, force: true });
}
