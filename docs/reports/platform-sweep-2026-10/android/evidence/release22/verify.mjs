import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../../../../../../', import.meta.url);
const cwd = fileURLToPath(root);
const local = path => readFileSync(new URL(path, root), 'utf8').replaceAll('\r\n', '\n');
const sha = data => createHash('sha256').update(data).digest('hex');
const manifest = JSON.parse(readFileSync(new URL('./source-hashes.json', import.meta.url)));
const source = path => execFileSync('git', ['show', `${manifest.source}:${path}`], { cwd });
for (const row of manifest.files) {
  assert.equal(sha(source(row.path)), row.sha256, row.path);
  if (row.fixture) assert.equal(sha(readFileSync(new URL(row.fixture, import.meta.url))), row.sha256, row.fixture);
  // The 2.1 server-only fixes did not supply any of the missing client contracts.
  assert.equal(sha(execFileSync('git', ['show', `37f15ac04699ea33df04853db99265b97496b17b:${row.path}`], { cwd })), row.sha256, `2.1 unchanged: ${row.path}`);
}
const audiencePath = 'rora-frontend/src/blocks/features/commandPanelAudienceSections.jsx';
const hookPath = 'rora-frontend/src/commands/pages/useVerseLeave.js';
const previous = source(audiencePath).toString().replaceAll('\r\n', '\n');
const before = previous.slice(previous.indexOf('export function useVerseLeave('), previous.indexOf('\nfunction userIdOf')).trim();
const hook = local(hookPath);
const after = hook.slice(hook.indexOf('export default function useVerseLeave(')).trim().replace('export default function', 'export function');
assert.equal(after, before, 'Leave hook body unchanged');
assert.ok(local(audiencePath).includes('import useVerseLeave from "../../commands/pages/useVerseLeave.js"'));
assert.ok(local('rora-frontend/src/commands/pages/CommandMemberSettingsPage.jsx').includes("import useVerseLeave from './useVerseLeave.js'"));
assert.ok(hook.includes('axios.post("/rora/main/verses/leave"'));
assert.ok(hook.includes('await confirmDestructive(VERSE_LIFECYCLE_ACTION.VERSE_LEAVE'));
assert.ok(local('rora-frontend/src/blocks/features/commandPanelBlock.jsx').includes('if (!panelEnabled && panelTier === PANEL_TIER.OPERATOR)'));

const evidence = path => JSON.parse(local(`docs/reports/platform-sweep-2026-10/android/evidence/release2/${path}`));
const pick = evidence('pick-receipt.json'), send = evidence('send-receipt.json');
const stage = send.requests.find(row => row.method === 'POST' && /\/uploads\/[^/]+\/0$/.test(row.path));
const commit = send.requests.find(row => row.path.endsWith('/send-staged'));
const loaded = pick.samples.find(row => row.preview.some(item => item.loaded));
const installed = evidence('verification.json');
assert.equal(installed.release, manifest.source);
assert.ok(installed.account30Preserved && installed.absentAfterReopen && installed.fixtureRemoved);
assert.equal(pick.requests.filter(row => row.method !== 'GET').length, 0);
assert.ok(stage && commit && loaded);
const result = {
  source: manifest.source, hashedSources: manifest.files.length, exactFixtures: manifest.files.filter(row => row.fixture).length,
  server21InputsUnchanged: true, leaveHookBodyUnchanged: true,
  carriedMeasurement: {
    provenance: 'release2 pick-receipt/send-receipt/verification from b10b4944241771d91e9a3374f3826da132d303b0; no device action this turn',
    account: 30, message: 342, sample: 'generated PNG, already removed',
    pickReceiptToLoadedPreviewMs: loaded.at - pick.actionFinishedAt,
    attachOnlyObservedMs: pick.finishedAt - pick.actionFinishedAt,
    attachOnlyMutationCount: 0,
    pickReceiptToCommitAckMs: commit.responseAt - pick.actionFinishedAt,
    nativeSendReceiptToCommitAckMs: commit.responseAt - send.actionFinishedAt,
    uploadRequestToStorageAckMs: stage.responseAt - stage.at,
    commitRequestToAckMs: commit.responseAt - commit.at,
    serverCreationToReleaseMs: Date.parse(installed.releasedAt) - Date.parse(commit.response.payload.createdAt),
    recipientVisibleMs: null,
    limitations: 'Single historical sample. Compose dwell and orchestration included. Server intervals use server timestamps only. No receiver observation or current-device preservation claim.'
  }
};
writeFileSync(new URL('./verification.json', import.meta.url), `${JSON.stringify(result, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(result)}\n`);
