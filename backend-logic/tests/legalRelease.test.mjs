import { expect, onTestFinished, test, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { inspectLegalRelease, inspectLegalServing, readLegalRelease, assertLegalReleaseReady, assertLegalServingReady } from '../../shared/legal/releaseGuard.mjs';
import { legalReleaseBoundary, createLegalReleaseBoundary } from '../middlewares/legalReleaseBoundary.js';
import { appendCaseSnapshot, intakeCase, readCaseSnapshots } from '../shared/legalCaseWorkflow.js';
// The catalog the recorded selection would activate: the real catalog with `current` moved to the
// release's intendedSelection. Derived rather than a frozen fixture, so the simulation follows the selection.
const proposed = (() => { const { catalog, release } = readLegalRelease(); return { ...structuredClone(catalog), current: { ...catalog.current, ...release.intendedSelection } }; })();
function simulatedReady() {
  const catalog = structuredClone(proposed), release = structuredClone(readLegalRelease().release);
  release.activationAllowed = true; release.effectiveDate = '2026-09-01';
  release.requirements = Object.fromEntries(Object.keys(release.requirements).map(key => [key, true]));
  for (const id of Object.values(catalog.current)) catalog.documents[id].effectiveDate = release.effectiveDate;
  return { catalog, release };
}
test('ordinary selected documents block the intended processing; the armed release passes only on its own selection', () => {
  const { catalog, release } = readLegalRelease();
  // Armed since 2.2.19z.6 (#2807): the bundled selection still differs, so nothing is processed under the new pair until
  // the job moves the selection at 00:00 UTC on 2 December.
  expect(inspectLegalRelease(catalog, release)).toEqual(['terms_selection_mismatch', 'privacy_selection_mismatch']);
  expect(() => assertLegalReleaseReady()).toThrow(/not ready/);
  expect(inspectLegalRelease(proposed, release)).toEqual([]);
  // Unarmed, the switch blocks; unfinished evidence is still refused (the two tests below).
  expect(inspectLegalRelease(proposed, { ...release, activationAllowed: false })).toEqual(['release_prerequisites_unresolved']);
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

// ─── The deployed transition state ───────────────────────────────────────────
// Serving the documents a user is shown and activating a later pair are
// different questions. These tests hold the line between them: the application
// works today under the selection it actually presents, while the intended
// September pair stays unactivated until its prerequisites and notice period
// are real.

function boundaryApp(boundary) {
  const app = express();
  const reached = [];
  app.use(boundary);
  app.use(express.json());
  const record = (label) => (_req, res) => { reached.push(label); res.json({ ok: true }); };
  app.get('/health', record('health'));
  app.get('/rora/main/csrf', record('csrf'));
  app.get('/rora/main/legal/catalog', record('catalog'));
  app.get('/rora/main/legal/consent-status', record('consent-status'));
  app.post('/rora/main/legal/accept', record('accept'));
  app.post('/rora/main/login', record('login'));
  app.post('/rora/main/logout', record('logout'));
  app.post('/rora/main/auth/password/forgot', record('forgot'));
  app.post('/rora/main/auth/password/reset', record('reset'));
  app.get('/rora/main/account/deletion', record('deletion-status'));
  app.post('/rora/main/account/deletion', record('deletion-request'));
  app.delete('/rora/main/account/deletion', record('deletion-cancel'));
  app.post('/rora/main/moderation/bug-report', record('bug-report'));
  app.post('/rora/main/auth/signup/eligibility', record('eligibility'));
  app.post('/rora/main/auth/complete-birthday', record('birthday'));
  app.post('/rora/main/auth/signup/complete-profile', record('signup'));
  app.get('/rora/main/feed', record('feed'));
  return { app, reached };
}

test('the shown documents are attestable today while the later pair stays unactivated', () => {
  const { catalog } = readLegalRelease();
  expect(inspectLegalServing(catalog)).toEqual([]);
  expect(assertLegalServingReady().shown).toEqual(catalog.current);
  // The same repository state must still refuse activation.
  expect(() => assertLegalReleaseReady()).toThrow(/not ready/);
});

test('a working account release does not wait for a policy that is not effective yet', async () => {
  const { app, reached } = boundaryApp(legalReleaseBoundary);
  for (const path of ['/health', '/rora/main/csrf', '/rora/main/legal/catalog', '/rora/main/legal/consent-status', '/rora/main/account/deletion', '/rora/main/feed']) {
    await request(app).get(path).expect(200);
  }
  for (const path of ['/rora/main/login', '/rora/main/logout', '/rora/main/auth/password/forgot', '/rora/main/auth/password/reset', '/rora/main/legal/accept', '/rora/main/account/deletion', '/rora/main/moderation/bug-report', '/rora/main/auth/signup/complete-profile']) {
    await request(app).post(path).send({}).expect(200);
  }
  await request(app).delete('/rora/main/account/deletion').expect(200);
  expect(reached).toContain('signup');
  expect(reached).toContain('login');
  expect(reached).toContain('reset');
});

test('birthday collection is pinned to the document actually shown, never to a later one', async () => {
  const { catalog, release } = readLegalRelease();
  // #2956: the day before the later pair takes effect, so it is still "not yet effective" (it failed by the clock
  // from 2 Dec 2026, the recorded effective date).
  vi.useFakeTimers({ now: new Date(Date.parse(`${release.effectiveDate}T12:00:00Z`) - 86_400_000), toFake: ['Date'] });
  onTestFinished(() => vi.useRealTimers());
  const { app, reached } = boundaryApp(legalReleaseBoundary);
  for (const path of ['/rora/main/auth/signup/eligibility', '/rora/main/auth/complete-birthday']) {
    // No notice, a stranger's notice, and the not-yet-effective later notice
    // are all refused before the body is parsed.
    await request(app).post(path).set('Content-Type', 'application/json').send('{invalid').expect(409);
    await request(app).post(path).set('X-Rora-Privacy-Document', 'old-notice').send({ birthDate: '2000-01-01' }).expect(409);
    await request(app).post(path).set('X-Rora-Privacy-Document', release.intendedSelection.privacy).send({ birthDate: '2000-01-01' }).expect(409);
    await request(app).post(path).set('X-Rora-Privacy-Document', catalog.current.privacy).send({ birthDate: '2000-01-01' }).expect(200);
  }
  expect(reached.filter((entry) => entry === 'eligibility' || entry === 'birthday')).toHaveLength(2);
});

test('the privacy document being shown discloses the birthday collection the app performs', () => {
  const { catalog } = readLegalRelease();
  const shownPrivacy = catalog.documents[catalog.current.privacy];
  const prose = shownPrivacy.content.sections.flatMap((section) => section.paragraphs || []).join(' ').toLowerCase();
  // Collection must be disclosed before it happens, and the boundary above only
  // pins WHICH document was shown — this is what makes that document adequate.
  expect(prose).toMatch(/date of birth|birthday/);
  expect(prose).toMatch(/minimum age/);
  expect(prose).toContain('rora-contact@rorasocial.com');
});

test('an unattestable document closes collection but never reading, help, rights or exit', async () => {
  const closed = createLegalReleaseBoundary(() => { throw Object.assign(new Error('no'), { code: 'legal_documents_unattestable' }); });
  const { app, reached } = boundaryApp(closed);
  for (const path of ['/health', '/rora/main/csrf', '/rora/main/legal/catalog', '/rora/main/legal/consent-status', '/rora/main/account/deletion']) {
    await request(app).get(path).expect(200);
  }
  for (const path of ['/rora/main/login', '/rora/main/logout', '/rora/main/auth/password/forgot', '/rora/main/auth/password/reset', '/rora/main/account/deletion', '/rora/main/moderation/bug-report']) {
    await request(app).post(path).send({}).expect(200);
  }
  await request(app).delete('/rora/main/account/deletion').expect(200);
  // Collection, agreement and ordinary application traffic stop, and the
  // rejection happens before an unparsed body is read.
  await request(app).post('/rora/main/auth/signup/eligibility').set('Content-Type', 'application/json').send('{ invalid body').expect(503);
  await request(app).post('/rora/main/auth/signup/complete-profile').send({}).expect(503);
  await request(app).post('/rora/main/legal/accept').send({}).expect(503);
  await request(app).get('/rora/main/feed').expect(503);
  await request(app).get('/rora/main/legal/catalog/anything').expect(503);
  expect(reached).not.toContain('signup');
  expect(reached).not.toContain('accept');
  expect(reached).not.toContain('eligibility');
});

test('a document is never presented as current before its own effective date', () => {
  const { catalog } = readLegalRelease();
  const dated = structuredClone(catalog);
  dated.documents[dated.current.privacy].effectiveDate = '2026-10-09';
  expect(inspectLegalServing(dated, { now: new Date('2026-10-08T23:59:59Z') })).toContain('privacy_not_effective');
  // A UTC calendar date starts at 00:00 UTC and not a moment earlier.
  expect(inspectLegalServing(dated, { now: new Date('2026-10-09T00:00:00Z') })).toEqual([]);
});

test('a swapped body cannot keep its published name', () => {
  const { catalog } = readLegalRelease();
  for (const kind of ['terms', 'privacy']) {
    const tampered = structuredClone(catalog);
    const doc = tampered.documents[tampered.current[kind]];
    doc.content.sections[0].paragraphs[0] = 'unhashed change';
    expect(inspectLegalServing(tampered)).toContain(`${kind}_content_mismatch`);
    const renamed = structuredClone(catalog);
    renamed.current[kind] = 'privacy:2026-09-05:0000000000000000';
    expect(inspectLegalServing(renamed)).toContain(`${kind}_selection_missing`);
  }
});
