import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { createComposerStages, composerStageKey } from '../../src/platform/composerStages.js';
import { createSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { createRecoveryStore } from '../../src/platform/recoveryStore.js';
const base = '701c2366ca61bedc8a1c95f558b8d3db810b194d';
const file = path.resolve('src/platform/composerStages.js');
const old = execFileSync('git', ['show', `${base}:rora-frontend/src/platform/composerStages.js`], { encoding: 'utf8' })
  .replace(/from\s+(['"])(\.[^'"]+)\1/g, (_, quote, specifier) => `from ${quote}${pathToFileURL(path.resolve(path.dirname(file), specifier)).href}${quote}`);
const parent = (await import(`data:text/javascript;base64,${Buffer.from(old).toString('base64')}`)).createComposerStages;
const results = [];
for (const scenario of ['canonical-consumer-after-lost-response', 'expired-dispatched-request']) {
  const outcomes = [];
  for (const factory of [parent, createComposerStages]) {
    let disk;
    const boundary = createSessionBoundary(); boundary.reset(30);
    const store = createRecoveryStore({ storage: { getItem: () => disk, setItem: (_, v) => { disk = v; }, flush: async () => true } });
    const target = { kind: 'verse_post', verseType: 'aesthetics', verseId: 1 };
    const item = { slot: 0, source: { name: 'shape.png', type: 'image/png', size: 1, sha256: 'a'.repeat(64) } };
    store.put(30, composerStageKey('draft'), { id: '00000000-0000-4000-8000-000000000492', target,
      submitted: true, slots: [item], submittedItems: [item] }, 'action');
    const engine = factory({ store, boundary, http: { post: async () => {
      if (scenario === 'expired-dispatched-request') throw Object.assign(Error(), { response: { status: 410, data: { code: 'media_upload_expired' } } });
      return { data: { contract: 'composer-stage-2026-11-01.3', state: 'stored', media: item,
        expiresAt: new Date(Date.now() + 60_000).toISOString(), consumer: { state: 'post', post: { id: '492', state: 'posted' } } } };
    } } });
    const result = await engine.reconcile(30, 'draft', target);
    outcomes.push(scenario === 'canonical-consumer-after-lost-response' ? result.receipt?.data.postId === '492' : result.state === 'unknown');
  }
  results.push({ scenario, parent: base, parentPass: outcomes[0], currentPass: outcomes[1], expectedRegression: !outcomes[0] && outcomes[1] });
}
writeFileSync(process.argv[2], JSON.stringify(results, null, 2) + '\n');
process.stdout.write(JSON.stringify(results, null, 2) + '\n');
process.exitCode = results.every(row => row.expectedRegression) ? 0 : 1;
