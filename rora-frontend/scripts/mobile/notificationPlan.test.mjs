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
const SHARED = [
  'RoraShared/RoraNotificationStore.swift',
  'RoraNotificationService/NotificationPlan.swift',
];
const swiftc = process.platform === 'darwin' && spawnSync('xcrun', ['--find', 'swiftc']).status === 0;
const skip = swiftc ? false : 'needs macOS with Xcode (xcrun swiftc)';

/** Compiles `fixtures` with the shared sources, runs it, returns its count of passed checks. */
function run(fixtures, summary, flags = []) {
  const dir = mkdtempSync(join(tmpdir(), 'rora-notification-plan-'));
  try {
    const binary = join(dir, 'fixtures');
    const sources = [...SHARED, `Tests/${fixtures}/main.swift`].map((path) => join(IOS, path));
    execFileSync('xcrun', ['swiftc', ...flags, '-o', binary, ...sources], { stdio: 'pipe' });
    const output = execFileSync(binary, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    const [, passed] = output.match(new RegExp(`${summary}: (\\d+)/\\1 passed`)) || [];
    assert.ok(passed, output);
    return Number(passed);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('iOS notification extension: payload, details, avatar and credential fixtures', { skip }, () => {
  // A floor, so a deleted decision cannot pass unnoticed (round 3: 128;
  // Main closure: 131, with the redirect checks; Main acceptance: 148, with
  // the adoption decision and the credential digest).
  const passed = run('NotificationPlanFixtures', 'notification plan fixtures');
  assert.ok(passed >= 148, `only ${passed} decisions ran`);
});

test('iOS notification store: the app and the extension in every interleaving (D4b, D4c)', { skip }, () => {
  // Optimised: it runs about 26,000 schedules, including the previous
  // algorithm's, which must fail.
  const passed = run('NotificationStoreRaces', 'notification store races', ['-O']);
  assert.ok(passed >= 13, `only ${passed} race checks ran`);
});

test('iOS notification extension: reads stop at their byte limit (D5)', { skip }, () => {
  // A local HTTP server on the loopback interface; nothing leaves the Mac.
  const passed = run('BoundedReadFixtures', 'bounded read fixtures');
  assert.ok(passed >= 16, `only ${passed} bounded-read checks ran`);
});
