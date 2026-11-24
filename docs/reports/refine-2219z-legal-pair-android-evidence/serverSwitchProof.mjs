// REFINEMENT 2.2.19z (#2700): the client's legal selection against the server's REAL switch code.
// Usage (from the repo root): node docs/reports/refine-2219z-legal-pair-android-evidence/serverSwitchProof.mjs [serverRef] [out.json]
// - Extracts, from serverRef (default 13d138782 = origin/server/refine for #2698), the server files the switch runs:
//   shared/legal/{catalog.json,release.json,releaseGuard.mjs}, backend-logic/roraArch/contracts/legalCatalog.js,
//   backend-logic/middlewares/legalReleaseBoundary.js. release.json is ARMED in the copy (activationAllowed and all 14
//   requirements true), as the arming release will be; nothing else is changed.
// - The server's GET /legal/catalog answer is built as legalConsentService.getPublicLegalCatalog builds it, with the
//   real servedLegalPair / scheduledLegalPair. Acceptance = the real validateShownLegal + accept_legal_documents_v2's
//   rule (the shown pair is the database pair). The birthday header = the real legalReleaseBoundary.
// - The client is this tree's rora-frontend/src/pages/legal/currentLegal.js, loaded with esbuild, its catalog request
//   answered by that server. Three bundles: the 2.2.19z one, one carrying r11/r18 as current, one without r11/r18.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const repo = process.cwd();
const ref = process.argv[2] || '13d138782';
const out = process.argv[3] || join(repo, 'docs/reports/refine-2219z-legal-pair-android-evidence/serverSwitchProof.json');
const require = createRequire(join(repo, 'rora-frontend/package.json'));
const { transformSync } = require('esbuild');

const root = mkdtempSync(join(tmpdir(), 'legal-switch-'));
const files = ['shared/legal/catalog.json', 'shared/legal/release.json', 'shared/legal/releaseGuard.mjs',
  'backend-logic/roraArch/contracts/legalCatalog.js', 'backend-logic/middlewares/legalReleaseBoundary.js'];
const serverSha = execFileSync('git', ['rev-parse', ref], { cwd: repo, encoding: 'utf8' }).trim();
for (const file of files) {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), execFileSync('git', ['show', `${serverSha}:${file}`], { cwd: repo, maxBuffer: 64 << 20 }));
}
writeFileSync(join(root, 'backend-logic/package.json'), '{"type":"module"}');
const release = JSON.parse(readFileSync(join(root, 'shared/legal/release.json'), 'utf8'));
const armed = { ...release, activationAllowed: true, requirements: Object.fromEntries(Object.keys(release.requirements).map(key => [key, true])) };
writeFileSync(join(root, 'shared/legal/release.json'), JSON.stringify(armed, null, 2));

const contract = await import(pathToFileURL(join(root, 'backend-logic/roraArch/contracts/legalCatalog.js')));
const { createLegalReleaseBoundary } = await import(pathToFileURL(join(root, 'backend-logic/middlewares/legalReleaseBoundary.js')));
const { legalCatalog, servedLegalPair, scheduledLegalPair, validateShownLegal } = contract;
const OLD = { terms: legalCatalog.current.terms, privacy: legalCatalog.current.privacy };
const NEW = { terms: legalCatalog.upcoming.terms, privacy: legalCatalog.upcoming.privacy };
const NOTICE = { terms_id: NEW.terms, privacy_id: NEW.privacy, notice_path: '/legal/upcoming', notice_interval_days: 31,
  published_at: '2026-10-31T15:47:40Z', notified_at: '2026-10-31T15:49:18Z', effective_date: '2026-12-02' };
const BEFORE = new Date('2026-12-01T23:59:35Z'), AFTER = new Date('2026-12-02T00:00:36Z'); // the dry run's job clocks

function serverAt(now, db) {
  // legalConsentService.getPublicLegalCatalog (6a99de077), with the database row and the clock given.
  const catalogAnswer = () => {
    const current = servedLegalPair({ terms_id: db.terms, privacy_id: db.privacy }, { now })
      || scheduledLegalPair({ now }) || { terms: legalCatalog.current.terms, privacy: legalCatalog.current.privacy };
    const upcoming = legalCatalog.documents[NOTICE.terms_id] && legalCatalog.documents[NOTICE.privacy_id]
      && (NOTICE.terms_id !== current.terms || NOTICE.privacy_id !== current.privacy)
      ? { terms: NOTICE.terms_id, privacy: NOTICE.privacy_id, path: NOTICE.notice_path, noticeIntervalDays: NOTICE.notice_interval_days,
        publishedAt: NOTICE.published_at, notifiedAt: NOTICE.notified_at, effectiveDate: NOTICE.effective_date }
      : null;
    return structuredClone({ ...legalCatalog, current, interimNotices: legalCatalog.interimNotices, upcoming });
  };
  const accept = shownLegal => {
    try { validateShownLegal({ shownLegal }, { now }); } catch (error) { return { status: error.status, code: error.code, at: 'validateShownLegal' }; }
    const recorded = ['terms', 'privacy'].every(kind => shownLegal[kind].id === db[kind]);
    return recorded ? { status: 200 } : { status: 409, code: 'legal_version_stale', at: 'accept_legal_documents_v2' };
  };
  const boundary = createLegalReleaseBoundary(undefined, () => scheduledLegalPair({ now }));
  const birthday = header => {
    let result = { status: 'next' };
    const req = { method: 'POST', path: '/rora/main/auth/complete-birthday', get: name => (name === 'X-Rora-Privacy-Document' ? header : undefined) };
    const res = { status(code) { result = { status: code }; return this; }, set() { return this; }, json(body) { result.code = body.code; return this; } };
    boundary(req, res, () => {});
    return result;
  };
  return { catalogAnswer, accept, birthday };
}

function clientWith(bundle, api) {
  const source = readFileSync(join(repo, 'rora-frontend/src/pages/legal/currentLegal.js'), 'utf8');
  const code = transformSync(source, { loader: 'js', format: 'cjs' }).code;
  const module = { exports: {} };
  const react = { useSyncExternalStore: (subscribe, snapshot) => snapshot(), useEffect: () => {} };
  const axios = { get: async () => ({ data: api.catalogAnswer() }) };
  new Function('require', 'module', 'exports', code)(name => ({ react, axios: { __esModule: true, default: axios },
    '../../../../shared/legal/catalog.json': { __esModule: true, default: bundle } })[name], module, module.exports);
  return module.exports;
}
const bundled = JSON.parse(readFileSync(join(repo, 'shared/legal/catalog.json'), 'utf8'));
const bundles = {
  'bundle-2219z (old current, r11/r18 upcoming)': bundled,
  'bundle carrying r11/r18 as current': { ...structuredClone(bundled), current: { ...NEW }, upcoming: null },
  'bundle without r11/r18': (() => { const c = structuredClone(bundled); delete c.documents[NEW.terms]; delete c.documents[NEW.privacy]; c.upcoming = null; return c; })(),
};
const short = id => id.split(':').slice(0, 2).join(':');
const rows = [];
for (const [name, bundle] of Object.entries(bundles)) {
  for (const [side, now, db] of [['before', BEFORE, OLD], ['after', AFTER, NEW]]) {
    const api = serverAt(now, db), legal = clientWith(bundle, api);
    const served = api.catalogAnswer();
    const selection = await legal.loadLegalSelection();
    const shownLegal = await legal.readShownLegal('1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed');
    const attempts = [];
    for (let i = 0; i < 3; i += 1) {
      const result = api.accept(await legal.readShownLegal('1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed'));
      attempts.push(result.status);
      if (result.status === 200) break;
      if (result.code === 'legal_version_stale') await legal.loadLegalSelection({ refresh: true });
    }
    const oldBehaviour = bundle.documents[bundle.current.terms] ? api.accept(legal.shownLegalSubmission('1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed', legal.bundledLegal)) : null;
    rows.push({ bundle: name, side, jobClock: now.toISOString(), database: { terms: short(db.terms), privacy: short(db.privacy) },
      catalog: { current: { terms: short(served.current.terms), privacy: short(served.current.privacy) }, upcoming: served.upcoming ? `${short(served.upcoming.terms)} + ${short(served.upcoming.privacy)} (${served.upcoming.effectiveDate})` : null },
      client: { current: { terms: short(selection.current.terms.id), privacy: short(selection.current.privacy.id) },
        upcoming: selection.upcoming ? `${short(selection.upcoming.terms.id)} + ${short(selection.upcoming.privacy.id)}` : null,
        verifiedFromServer: Object.keys(selection.documents).map(short) },
      shownLegal: { terms: short(shownLegal.terms.id), privacy: short(shownLegal.privacy.id) },
      acceptAttempts: attempts, birthdayHeader: api.birthday(await legal.currentPrivacyDocumentId()).status,
      oldBundledSubmission: oldBehaviour && `${oldBehaviour.status}${oldBehaviour.code ? ` ${oldBehaviour.code}` : ''}` });
  }
}
rmSync(root, { recursive: true, force: true });
const pass = rows.every(row => row.acceptAttempts.length === 1 && row.acceptAttempts[0] === 200 && row.birthdayHeader === 'next'
  && row.client.current.terms === row.database.terms && row.client.current.privacy === row.database.privacy);
writeFileSync(out, JSON.stringify({ serverRef: serverSha, armedCopy: true, pass, rows }, null, 2) + '\n');
for (const row of rows) console.log(`${row.side.padEnd(6)} ${row.bundle.padEnd(46)} db=${row.database.terms}+${row.database.privacy} client=${row.client.current.terms}+${row.client.current.privacy} upcoming=${row.client.upcoming} accept=${row.acceptAttempts.join(',')} birthday=${row.birthdayHeader} old-bundled=${row.oldBundledSubmission}`);
console.log(pass ? 'PASS' : 'FAIL');
process.exitCode = pass ? 0 : 1;
