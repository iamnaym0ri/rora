import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ios = resolve(dirname(fileURLToPath(import.meta.url)), '../../ios/App');
const available = process.platform === 'darwin' && spawnSync('xcrun', ['--find', 'swiftc']).status === 0;

test('iOS network-path observation: conservative mapping, deadline, races and cleanup', {
  skip: available ? false : 'requires macOS with Xcode; native evidence remains unverified',
}, () => {
  const output = mkdtempSync(join(tmpdir(), 'rora-network-path-'));
  try {
    const binary = join(output, 'fixtures');
    execFileSync('xcrun', ['swiftc', '-swift-version', '5', '-o', binary,
      join(ios, 'App/RoraNetworkPath.swift'), join(ios, 'Tests/NetworkPathFixtures/main.swift')], { stdio: 'pipe' });
    const result = execFileSync(binary, { encoding: 'utf8', timeout: 10_000 });
    const [, passed] = result.match(/network path fixtures: (\d+)\/\1 passed/) || [];
    assert.ok(Number(passed) >= 45, result);
    process.stdout.write(result);
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});
