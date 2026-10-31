import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const base = '278693dcf4da1b18b9cc85977f4f69e335235ee0';
const dir = resolve('output/platform-sweep-held-v6-negative');
mkdirSync(dir, { recursive: true });
writeFileSync(`${dir}/package.json`, '{"type":"module"}\n');
for (const file of ['heldText', 'reliableActions', 'textScreeningOutcome', 'sessionBoundary', 'recoveryStore']) {
  writeFileSync(`${dir}/${file}.js`, execFileSync('git', ['show', `${base}:rora-frontend/src/platform/${file}.js`]));
}
const run = async prefix => {
  const { createReliableActions } = await import(pathToFileURL(`${prefix}/reliableActions.js`));
  const { createSessionBoundary } = await import(pathToFileURL(`${prefix}/sessionBoundary.js`));
  const { createRecoveryStore } = await import(pathToFileURL(`${prefix}/recoveryStore.js`));
  const values = new Map(), storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  let sends = 0, reads = 0, gone = false;
  const failure = (status, data) => Object.assign(Error('Fixture'), { response: { status, data } });
  const http = { post: async () => { sends++; throw failure(500, { code: 'INTERNAL_ERROR' }); }, get: async () => {
    reads++; throw failure(gone ? 404 : 422, gone ? { code: 'operation_not_found' } : { code: 'content_refused', state: 'refused', committed: false });
  } };
  const launch = () => { const boundary = createSessionBoundary(); boundary.reset(999); return createReliableActions({ store: createRecoveryStore({ storage }), boundary, http }); };
  let actions = launch();
  await assert.rejects(actions.run(999, 'fixture', { snapshot: { text: 'zqxv-canary-hold' }, kind: 'main_message', endpoint: '/send' }));
  await assert.rejects(actions.run(999, 'fixture'));
  const decision = actions.get(999, 'fixture');
  actions = launch(); gone = true;
  await assert.rejects(actions.run(999, 'fixture'));
  return { stateAfterDecision: decision.state, operationDecided: decision.operationDecided === true, sends, reads };
};
const old = await run(dir), current = await run(resolve('rora-frontend/src/platform'));
assert.deepEqual(old, { stateAfterDecision: 'unknown', operationDecided: false, sends: 2, reads: 2 });
assert.deepEqual(current, { stateAfterDecision: 'failed', operationDecided: true, sends: 1, reads: 1 });
const result = { base, old, current, scope: 'Synthetic local HTTP and storage only; no production or database behavior claimed.' };
writeFileSync(new URL('negative-control.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify(result) + '\n');
