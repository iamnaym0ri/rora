import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The iOS notification service extension's decisions (notification contract
// v2): its own Swift sources, compiled with the fixtures and run. Needs a Mac
// with Xcode; anywhere else the test is skipped, not passed.
const IOS = resolve(dirname(fileURLToPath(import.meta.url)), '../../ios/App');
const SOURCES = [
  'RoraShared/RoraNotificationStore.swift',
  'RoraNotificationService/NotificationPlan.swift',
  'Tests/NotificationPlanFixtures/main.swift',
].map((path) => join(IOS, path));
const swiftc = process.platform === 'darwin' && spawnSync('xcrun', ['--find', 'swiftc']).status === 0;

test('iOS notification extension: payload, details, avatar and credential fixtures',
  { skip: swiftc ? false : 'needs macOS with Xcode (xcrun swiftc)' }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'rora-notification-plan-'));
    try {
      const binary = join(dir, 'fixtures');
      execFileSync('xcrun', ['swiftc', '-o', binary, ...SOURCES], { stdio: 'pipe' });
      const output = execFileSync(binary, { encoding: 'utf8' });
      const [, passed] = output.match(/notification plan fixtures: (\d+)\/\1 passed/) || [];
      assert.ok(passed, output);
      // A floor, so a deleted decision cannot pass unnoticed (round 3: 128;
      // Main closure: 131, with the redirect checks).
      assert.ok(Number(passed) >= 131, `only ${passed} decisions ran`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
