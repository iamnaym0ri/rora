import { expect, test } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { inspectLegalRelease, readLegalRelease, assertLegalReleaseReady } from '../../shared/legal/releaseGuard.mjs';
import { legalReleaseBoundary, createLegalReleaseBoundary } from '../middlewares/legalReleaseBoundary.js';
import { appendCaseSnapshot, intakeCase, readCaseSnapshots } from '../shared/legalCaseWorkflow.js';
const proposed = JSON.parse(fs.readFileSync(new URL('../../docs/reports/legal-completion-2026-09-06/refinement/release/catalog.next.json', import.meta.url)));
function simulatedReady() {
  const catalog = structuredClone(proposed), release = structuredClone(readLegalRelease().release);
  release.activationAllowed = true; release.effectiveDate = '2026-09-01';
  release.requirements = Object.fromEntries(Object.keys(release.requirements).map(key => [key, true]));
  for (const id of Object.values(catalog.current)) catalog.documents[id].effectiveDate = release.effectiveDate;
  return { catalog, release };
}
test('ordinary selected documents and unfinished evidence block the intended processing', () => {
  const { catalog, release } = readLegalRelease();
  expect(inspectLegalRelease(catalog, release)).toEqual(expect.arrayContaining(['terms_selection_mismatch', 'privacy_selection_mismatch', 'release_prerequisites_unresolved']));
  expect(() => assertLegalReleaseReady()).toThrow(/not ready/);
  expect(inspectLegalRelease(proposed, release)).toContain('release_evidence_incomplete');
});
test('only a matching final pair and complete prerequisites pass a simulated release', () => {
  const { catalog, release } = simulatedReady();
  expect(inspectLegalRelease(catalog, release, { forCollection: true })).toEqual([]);
  release.requirements.advance_notice = false;
  expect(inspectLegalRelease(catalog, release)).toContain('release_evidence_incomplete');
  release.requirements = {};
  expect(inspectLegalRelease(catalog, release)).toContain('release_evidence_incomplete');
});
test('the admin data review cannot be omitted from an otherwise ready release', () => {
  const { catalog, release } = simulatedReady();
  delete release.requirements.admin_data_handling;
  expect(inspectLegalRelease(catalog, release)).toContain('release_evidence_incomplete');
});
test('notice body drift, stale selection, missing dates and early collection are rejected', () => {
  const { catalog, release } = simulatedReady();
  const doc = catalog.documents[catalog.current.privacy];
  doc.content.sections[0].paragraphs[0] = 'unhashed change';
  expect(inspectLegalRelease(catalog, release)).toContain('privacy_content_mismatch');
  doc.contentText = 'malformed';
  expect(inspectLegalRelease(catalog, release)).toContain('privacy_content_mismatch');
  doc.effectiveDate = '2099-01-01'; release.effectiveDate = doc.effectiveDate;
  expect(inspectLegalRelease(catalog, release, { forCollection: true })).toContain('privacy_not_effective');
  catalog.current.privacy = 'unknown';
  expect(inspectLegalRelease(catalog, release)).toContain('privacy_selection_mismatch');
});
test('blocked backend rejects signup data before parsing and preserves exact legal/logout routes', async () => {
  const app = express(); let collected = 0;
  app.use(legalReleaseBoundary); app.use(express.json());
  app.post('/rora/main/auth/signup/eligibility', (_req, res) => { collected++; res.json({ eligible: true }); });
  app.get('/rora/main/legal/catalog', (_req, res) => res.json({ public: true }));
  app.post('/rora/main/logout', (_req, res) => res.json({ loggedOut: true }));
  await request(app).post('/rora/main/auth/signup/eligibility').set('Content-Type', 'application/json').send('{ invalid body').expect(503);
  await request(app).post('/rora/main/auth/signup/eligibility').send({ birthDate: '2000-01-01' }).expect(503);
  expect(collected).toBe(0);
  await request(app).get('/rora/main/legal/catalog').expect(200);
  await request(app).post('/rora/main/logout').expect(200);
  await request(app).post('/rora/main/legal/catalog').expect(503);
  await request(app).get('/rora/main/legal/catalog/anything').expect(503);
});
test('private existing-rights intake works before future Terms while account collection remains blocked', async () => {
  expect(() => assertLegalReleaseReady()).toThrow(/not ready/);
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'rora-existing-rights-'));
  try {
    const item=intakeCase({category:'privacy',receivedAt:'2026-09-08T00:00:00Z',messageRef:'synthetic:request',contactRef:'synthetic:contact'});
    await appendCaseSnapshot(directory,item);
    expect(await readCaseSnapshots(directory)).toEqual([item]);
    await expect(appendCaseSnapshot(directory,{reference:'unreviewed'})).rejects.toThrow('valid_operator_case_snapshot_required');
    await expect(appendCaseSnapshot(path.resolve('private-case-must-not-enter-repo'),item)).rejects.toThrow('keep_private_cases_outside_repository');
    expect(fs.statSync(path.join(directory,'cases.jsonl')).mode&0o077).toBe(0);
    expect(() => assertLegalReleaseReady()).toThrow(/not ready/);
  } finally { fs.rmSync(directory,{recursive:true,force:true}); }
});
test('stale birthday notice is rejected before body parsing even in an otherwise ready release', async () => {
  const { release } = simulatedReady();
  const app = express(); let collected = 0;
  app.use(createLegalReleaseBoundary(() => release)); app.use(express.json());
  for (const path of ['/rora/main/auth/signup/eligibility', '/rora/main/auth/complete-birthday']) {
    app.post(path, (_req, res) => { collected++; res.json({ ok: true }); });
    await request(app).post(path).set('Content-Type', 'application/json').send('{invalid').expect(409);
    await request(app).post(path).set('X-Rora-Privacy-Document', 'old-notice').send({ birthDate: '2000-01-01' }).expect(409);
    await request(app).post(path).set('X-Rora-Privacy-Document', release.intendedSelection.privacy).send({ birthDate: '2000-01-01' }).expect(200);
  }
  expect(collected).toBe(2);
});
