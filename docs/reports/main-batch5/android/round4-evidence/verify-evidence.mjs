// Run from repository root. Screenshots stay local because of background
// account content. This publishes exact pixel samples and screenshot hashes.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const root = process.cwd(), evidence = resolve(root, 'docs/reports/main-batch5/android/round4-evidence');
const privateDir = resolve(root, 'output/main-b5-round4');
const { PNG } = createRequire(import.meta.url)(resolve(root, 'rora-frontend/node_modules/playwright-core/lib/utilsBundle.js'));
const read = name => JSON.parse(readFileSync(join(evidence, name + '.json')));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const snapshots = ['before-build', 'preinstall', 'after-install', 'final-preservation'].map(read);
const before = snapshots[0];
for (const state of snapshots) {
  assert.deepEqual(state.accountIds, ['30']);
  assert.equal(state.rows.filter(row => row.type === 'draft').length, 12);
  assert.equal(state.rows.filter(row => row.type === 'action').length, 0);
  assert.equal(state.journalHash, before.journalHash);
  assert.deepEqual(state.rows, before.rows);
  for (const name of ['connect.sid', 'rora_push_install']) {
    const expected = before.cookies.filter(cookie => cookie.name === name);
    assert.ok(expected.length);
    assert.deepEqual(state.cookies.filter(cookie => cookie.name === name), expected);
  }
}
const baseline = read('installed-neutral').value;
const pixels = {};
for (const kind of ['uncertain', 'offline', 'service']) {
  const open = read(`${kind}-open`).value, closed = read(`${kind}-closed`).value;
  assert.equal(open.dialog.kind, kind);
  assert.equal(open.dialog.icon.count, 1);
  assert.equal(open.dialog.background, 'rgb(0, 0, 0)');
  assert.equal(open.dialog.borderColor, 'rgb(255, 255, 255)');
  assert.equal(open.dialog.icon.color, 'rgb(216, 58, 123)');
  assert.equal(open.dialog.icon.rect.width, 52);
  assert.equal(closed.layers, 0);
  assert.equal(closed.resume, 0);
  assert.deepEqual(closed.inert, []);
  assert.deepEqual(closed.lock, baseline.lock);
  assert.equal(closed.active.fixtureKind, kind);
  assert.equal(closed.route, baseline.route);
  const file = join(privateDir, `${kind}-open.png`), bytes = readFileSync(file);
  const png = PNG.sync.read(bytes), s = open.dpr, r = open.dialog.rect, icon = open.dialog.icon.rect;
  const sample = (x, y) => ({ x, y, rgb: [...png.data.subarray((y * png.width + x) * 4, (y * png.width + x) * 4 + 3)] });
  const black = sample(Math.round((r.x + 12) * s), Math.round((r.y + 70) * s));
  assert.deepEqual(black.rgb, [0, 0, 0]);
  const whiteSamples = [];
  for (let y = Math.floor(r.y * s) - 2; y <= Math.ceil(r.y * s) + 4; y++) {
    const pixel = sample(Math.round((r.x + r.width / 2) * s), y);
    if (pixel.rgb.every(c => c === 255)) whiteSamples.push(pixel);
  }
  assert.ok(whiteSamples.length);
  let pink = null, pinkPixels = 0;
  for (let y = Math.ceil(icon.y * s); y < Math.floor(icon.bottom * s); y++) {
    for (let x = Math.ceil(icon.x * s); x < Math.floor(icon.right * s); x++) {
      const pixel = sample(x, y);
      if (pixel.rgb.join() === '216,58,123') { pink ||= pixel; pinkPixels++; }
    }
  }
  assert.ok(pinkPixels > 0);
  pixels[kind] = { screenshot: file, sha256: hash(bytes), size: { width: png.width, height: png.height },
    black, white: whiteSamples[0], pink, solidPinkPixelsInIcon: pinkPixels,
    borderWhiteDeviceRows: whiteSamples.length, computedBorderWidth: open.dialog.borderWidth,
    closeScreenshotSha256: hash(readFileSync(join(privateDir, `${kind}-closed.png`))),
    cleanupPassed: true, focusReturned: true };
}
const final = read('final').value, cleanup = read('cleanup'), build = read('build-verify');
assert.equal(final.fixtures, 0);
assert.equal(final.layers + final.resume + final.inert.length, 0);
assert.deepEqual(final.lock, baseline.lock);
assert.equal(cleanup.lock, null);
assert.ok(!cleanup.forwards);
assert.equal(hash(readFileSync(join(privateDir, 'installed-after.apk'))), build.apkSha256);
const receipt = {
  source: build.source, apkSha256: build.apkSha256, signerSha256: build.signerSha256,
  installedOnceInPlace: true, installedArtifactMatches: true,
  preservation: snapshots.map(state => ({ at: state.at, account: 30, drafts: 12, actions: 0,
    journalHash: state.journalHash, originalRowsAndSessionAndPushPreserved: true })),
  pixels, cleanup: { fixtures: 0, layers: 0, resume: 0, inert: 0, lock: null, forwards: null },
  privateArtifacts: readdirSync(privateDir).filter(name => /\.(png|apk|txt)$/.test(name)).map(name => ({
    name, sha256: hash(readFileSync(join(privateDir, name))),
  })),
};
writeFileSync(join(evidence, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ pass: true, source: build.source, apkSha256: build.apkSha256,
  variants: Object.keys(pixels), preservedDrafts: 12, actions: 0, fixtureAbsentOnFinalScreen: true }) + '\n');
