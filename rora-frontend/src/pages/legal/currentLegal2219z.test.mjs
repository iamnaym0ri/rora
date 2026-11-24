// REFINEMENT 2.2.19z (#2700): the client follows the server's legal pair (GET /rora/main/legal/catalog `current`),
// not the bundled one, so the 2 Dec 00:00 UTC switch (server #2698) never loops at the legal gate (409).
// The server's answers are built exactly as legalConsentService.getPublicLegalCatalog builds them (server/refine
// 6a99de077): `{ ...catalog, current: <database pair>, interimNotices, upcoming: <notice row, or null once selected> }`.
// The server's acceptance rule is accept_legal_documents_v2's: the shown pair must be the database pair.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { renderToStaticMarkup } from 'react-dom/server';
import { transformSync } from 'esbuild';

const require = createRequire(import.meta.url);
const original = JSON.parse(readFileSync(new URL('../../../../shared/legal/catalog.json', import.meta.url), 'utf8'));
const notices = JSON.parse(readFileSync(new URL('./archive/notices.json', import.meta.url), 'utf8'));
const OLD = { terms: original.current.terms, privacy: original.current.privacy };
const NEW = { terms: original.upcoming.terms, privacy: original.upcoming.privacy };
const NOTICE_ROW = { terms_id: NEW.terms, privacy_id: NEW.privacy, notice_path: '/legal/upcoming', notice_interval_days: 31,
  published_at: '2026-10-31T15:47:40Z', notified_at: '2026-10-31T15:49:18Z', effective_date: '2026-12-02' };
const KEY = '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed';
const BEFORE_SWITCH = Date.parse('2026-12-01T23:59:59Z'), AFTER_SWITCH = Date.parse('2026-12-02T00:00:00Z');

function load(file, imports) {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8');
  const code = transformSync(source, { loader: file.endsWith('.jsx') ? 'jsx' : 'js', format: 'cjs', jsx: 'automatic' }).code;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(name => {
    if (Object.hasOwn(imports, name)) return { __esModule: true, ...imports[name] };
    if (['react/jsx-runtime', 'lucide-react'].includes(name)) return require(name);
    throw Error(`Unexpected import ${name} in ${file}`);
  }, module, module.exports);
  return module.exports;
}
// Hooks outside React: the store is read directly, effects are inert.
const inertReact = { useSyncExternalStore: (subscribe, snapshot) => snapshot(), useEffect: () => {}, useState: init => [typeof init === 'function' ? init() : init, () => {}] };

/** The server: its own catalog, the database selection and the notice row; answers like getPublicLegalCatalog. */
function server({ catalog = original, db = OLD } = {}) {
  const api = { catalog, db, down: false, reads: 0, accepts: [] };
  api.answer = () => {
    const current = { ...api.db };
    const upcoming = catalog.documents[NOTICE_ROW.terms_id] && catalog.documents[NOTICE_ROW.privacy_id]
      && (NOTICE_ROW.terms_id !== current.terms || NOTICE_ROW.privacy_id !== current.privacy)
      ? { terms: NOTICE_ROW.terms_id, privacy: NOTICE_ROW.privacy_id, path: NOTICE_ROW.notice_path, noticeIntervalDays: 31,
        publishedAt: NOTICE_ROW.published_at, notifiedAt: NOTICE_ROW.notified_at, effectiveDate: NOTICE_ROW.effective_date }
      : null;
    return structuredClone({ ...catalog, current, interimNotices: catalog.interimNotices, upcoming });
  };
  api.axios = { default: { get: async (url, config) => {
    assert.equal(url, '/rora/main/legal/catalog');
    assert.equal(config?.roraConnectionCheck, true, 'a failed read is quiet: the bundled pair is the fallback');
    api.reads += 1;
    if (api.down) throw new Error('offline');
    return { data: api.answer() };
  } } };
  // POST /rora/main/legal/accept: validateShownLegal + accept_legal_documents_v2 hold the shown pair to the database.
  api.accept = shown => {
    const ok = ['terms', 'privacy'].every(kind => shown[kind]?.id === api.db[kind]
      && shown[kind]?.sha256 === api.catalog.documents[api.db[kind]].sha256);
    api.accepts.push(ok ? 200 : 409);
    return ok ? { status: 200 } : { status: 409, code: 'legal_version_stale' };
  };
  return api;
}
function client(bundle, api) {
  const legal = load('./currentLegal.js', { react: inertReact, axios: api.axios, '../../../../shared/legal/catalog.json': { default: bundle } });
  return legal;
}
const ids = docs => docs && { terms: docs.terms.id, privacy: docs.privacy.id };

/** Auth.jsx acceptLegalPolicies, step for step: read the pair, submit it; a stale refusal reads the pair again. */
async function acceptUntilRecorded(legal, api, limit = 5) {
  for (let attempt = 1; attempt <= limit; attempt += 1) {
    const result = api.accept(await legal.readShownLegal(KEY));
    if (result.status === 200) return attempt;
    if (result.code === 'legal_version_stale') await legal.loadLegalSelection({ refresh: true });
  }
  return Infinity;
}

// Bundles: the 2.2.19z bundle (old pair current, r11/r18 upcoming); a later one carrying r11/r18 as current; one that
// carries only the old pair (r11/r18 absent).
const bundle2219z = original;
const bundleNew = (() => { const c = structuredClone(original); c.current = { ...NEW }; c.upcoming = null; return c; })();
const bundleOldOnly = (() => { const c = structuredClone(original); delete c.documents[NEW.terms]; delete c.documents[NEW.privacy]; c.upcoming = null; return c; })();

for (const [name, bundle] of [['2.2.19z bundle (old current, r11/r18 upcoming)', bundle2219z],
  ['bundle carrying r11/r18 as current', bundleNew], ['bundle without r11/r18', bundleOldOnly]]) {
  for (const [side, db] of [['before the switch', OLD], ['after the switch', NEW]]) {
    test(`${name}, ${side}: shows, submits and records the server's pair at the first Accept`, async () => {
      const api = server({ db }), legal = client(bundle, api);
      const selection = await legal.loadLegalSelection();
      assert.deepEqual(ids(selection.current), db);
      assert.equal(selection.served, true);
      const shown = await legal.readShownLegal(KEY);
      assert.deepEqual(Object.keys(shown), ['idempotencyKey', 'terms', 'privacy']);
      assert.deepEqual(shown, { idempotencyKey: KEY,
        terms: { id: db.terms, sha256: original.documents[db.terms].sha256 }, privacy: { id: db.privacy, sha256: original.documents[db.privacy].sha256 } });
      assert.equal(await legal.currentPrivacyDocumentId(), db.privacy, 'the birthday routes send the served Privacy Policy');
      assert.equal(await acceptUntilRecorded(legal, api), 1);
      assert.deepEqual(api.accepts, [200], 'no 409 at all');
      // Upcoming follows the server: r11/r18 with the recorded date before; nothing pending after.
      const upcoming = load('./upcomingLegal.js', {});
      if (db === OLD) {
        assert.deepEqual(ids(selection.upcoming), NEW);
        assert.equal(upcoming.describeUpcoming(selection), 'An updated Terms of Service and Privacy Policy take effect on 2026-12-02.');
      } else {
        assert.equal(selection.upcoming, null);
        assert.equal(upcoming.describeUpcoming(selection), null);
      }
      // A document the bundle lacks was verified from the served catalog (content address), never trusted blindly.
      assert.deepEqual(Object.keys(selection.documents).sort(), Object.values(db).concat(db === OLD && bundle === bundleOldOnly ? Object.values(NEW) : [])
        .filter(id => !bundle.documents[id]).sort());
    });
  }
}

test('the old behaviour, for the record: a bundle that submits its own pair loops at 409 after the switch', async () => {
  const api = server({ db: NEW }), legal = client(bundle2219z, api);
  for (let i = 0; i < 3; i += 1) assert.equal(api.accept(legal.shownLegalSubmission(KEY, legal.bundledLegal)).status, 409);
  assert.deepEqual(api.accepts, [409, 409, 409]);
});

test('Rora open across 00:00 UTC: the consent status names r11/r18, the gate reads again, the first Accept is recorded', async () => {
  const api = server({ db: OLD }), legal = client(bundle2219z, api);
  await legal.loadLegalSelection();
  api.db = NEW; // the scheduled job switched the database selection
  const required = { terms: original.documents[NEW.terms].version, privacy: original.documents[NEW.privacy].version };
  const reconciled = await legal.reconcileLegalSelection(required);
  assert.deepEqual(ids(reconciled.current), NEW);
  assert.equal(await acceptUntilRecorded(legal, api), 1);
  assert.deepEqual(api.accepts, [200]);
  // Once per required pair: the same versions again read nothing more.
  const reads = api.reads;
  await legal.reconcileLegalSelection(required);
  assert.equal(api.reads, reads);
});

test('Accept pressed just as the pair switches: one 409, then the new pair is read and the next Accept is recorded', async () => {
  const api = server({ db: OLD }), legal = client(bundle2219z, api);
  await legal.loadLegalSelection();
  api.db = NEW;
  assert.equal(await acceptUntilRecorded(legal, api), 2);
  assert.deepEqual(api.accepts, [409, 200], 'never a loop');
  assert.deepEqual(ids((await legal.loadLegalSelection()).current), NEW);
});

test('the catalog unreadable: the bundled pair is the fallback, and the next read follows the server again', async () => {
  const api = server({ db: OLD }), legal = client(bundle2219z, api);
  api.down = true;
  const fallback = await legal.loadLegalSelection();
  assert.deepEqual(ids(fallback.current), OLD);
  assert.equal(fallback.served, false);
  assert.equal(fallback.settled, true);
  assert.deepEqual(await legal.readShownLegal(KEY), legal.shownLegalSubmission(KEY, legal.bundledLegal));
  api.down = false; api.db = NEW;
  assert.deepEqual(ids((await legal.loadLegalSelection()).current), NEW, 'an unanswered selection asks again');
  // One read serves concurrent callers.
  const quiet = server({ db: NEW }), shared = client(bundle2219z, quiet);
  await Promise.all([shared.loadLegalSelection(), shared.readShownLegal(KEY), shared.currentPrivacyDocumentId()]);
  assert.equal(quiet.reads, 1);
});

test('a later revision only the server carries is shown when its text hashes to its id; a tampered one is refused', async () => {
  const revise = (doc, version) => {
    const content = structuredClone(doc.content); content.sections[0].paragraphs = [...content.sections[0].paragraphs, `Revision ${version}.`];
    const contentText = JSON.stringify(content), sha256 = createHash('sha256').update(contentText).digest('hex');
    return { ...structuredClone(doc), version, content, contentText, sha256, id: `${doc.kind}:${version}:${sha256.slice(0, 16)}` };
  };
  const terms = revise(original.documents[NEW.terms], '2026-11-24.r12'), privacy = revise(original.documents[NEW.privacy], '2026-11-24.r19');
  const later = structuredClone(original);
  later.documents[terms.id] = terms; later.documents[privacy.id] = privacy;
  const api = server({ catalog: later, db: { terms: terms.id, privacy: privacy.id } }), legal = client(bundle2219z, api);
  const selection = await legal.loadLegalSelection();
  assert.deepEqual(ids(selection.current), { terms: terms.id, privacy: privacy.id });
  assert.equal(selection.current.privacy.content.sections[0].paragraphs.at(-1), 'Revision 2026-11-24.r19.');
  assert.equal(await acceptUntilRecorded(legal, api), 1);

  const tampered = structuredClone(later);
  tampered.documents[privacy.id].contentText = tampered.documents[privacy.id].contentText.replace('Revision', 'Altered');
  const refused = client(bundle2219z, server({ catalog: tampered, db: { terms: terms.id, privacy: privacy.id } }));
  const kept = await refused.loadLegalSelection();
  assert.deepEqual(ids(kept.current), OLD, 'unverifiable: the bundled pair stays');
  assert.equal(kept.served, false);
});

test('the readers hold only from the effective date until the first answer', async () => {
  const api = server({ db: NEW }), legal = client(bundle2219z, api);
  assert.equal(legal.legalSelectionPending(undefined, BEFORE_SWITCH), false, 'before 2 Dec the bundled pair is shown at once');
  assert.equal(legal.legalSelectionPending(undefined, AFTER_SWITCH), true, 'from 2 Dec it may be superseded: wait for the server');
  await legal.loadLegalSelection();
  assert.equal(legal.legalSelectionPending(undefined, AFTER_SWITCH), false);
  assert.equal(client(bundleNew, server()).legalSelectionPending(undefined, AFTER_SWITCH), false, 'nothing upcoming in the bundle: no hold');
});

// The views: /privacy (and /terms), /legal/upcoming and the history labels, rendered from the same selection.
function views(legal, { search = '' } = {}) {
  const upcoming = load('./upcomingLegal.js', {});
  const common = { './currentLegal.js': legal, './upcomingLegal.js': upcoming, './InfoLink.jsx': { default: ({ children }) => children },
    './LegalDocument.jsx': { default: 'legal-document' }, './InfoPageFrame.jsx': { default: 'info-frame' },
    '../../../../shared/legal/catalog.json': { default: original }, react: inertReact, 'react-router': { useLocation: () => ({ search }) } };
  const noAnswer = { default: { get: () => new Promise(() => {}) } };
  const CurrentPolicy = load('./CurrentPolicy.jsx', { ...common, axios: noAnswer }).default;
  const UpcomingPolicy = load('./UpcomingPolicy.jsx', { ...common, './CurrentPolicy.jsx': { useServedInterimNotices: () => [] } }).default;
  const LegalHistory = load('./LegalHistory.jsx', { ...common, './archive/notices.json': { default: notices } }).default;
  const text = element => renderToStaticMarkup(element);
  return { CurrentPolicy, UpcomingPolicy, LegalHistory, text };
}
const label = (html, id) => (html.match(new RegExp(`${original.documents[id].version.replace(/\./g, '\\.')}( \\([^)]*\\))?<`)) || [])[1] || '';

test('before the switch: /terms and /privacy show the old pair, Upcoming names r11/r18 and 2 Dec, history labels agree', async () => {
  const legal = client(bundle2219z, server({ db: OLD }));
  await legal.loadLegalSelection();
  const { CurrentPolicy, UpcomingPolicy, LegalHistory, text } = views(legal);
  for (const kind of ['terms', 'privacy']) {
    const page = CurrentPolicy({ kind });
    assert.equal(page.props.title, original.documents[OLD[kind]].content.title);
    assert.equal(page.props.updated, original.documents[OLD[kind]].version);
    assert.equal(page.props.policyKey, kind);
    assert.match(text(page.props.documentNotice), /take effect on 2026-12-02/);
  }
  assert.match(text(UpcomingPolicy().props.documentNotice), /take effect on 2026-12-02/);
  const history = text(LegalHistory().props.sections[0].body);
  assert.equal(label(history, OLD.terms), ' (current reader)'); assert.equal(label(history, OLD.privacy), ' (current reader)');
  assert.equal(label(history, NEW.terms), ' (upcoming, not in effect)'); assert.equal(label(history, NEW.privacy), ' (upcoming, not in effect)');
});

test('after the switch: /terms and /privacy show r11/r18 as in force, nothing is upcoming, history labels agree', async () => {
  const legal = client(bundle2219z, server({ db: NEW }));
  await legal.loadLegalSelection();
  const { CurrentPolicy, UpcomingPolicy, LegalHistory, text } = views(legal);
  for (const kind of ['terms', 'privacy']) {
    const page = CurrentPolicy({ kind }), doc = original.documents[NEW[kind]];
    assert.equal(page.props.title, doc.content.title);
    assert.equal(page.props.policyKey, kind, 'the reader still records acceptance of the pair in force');
    assert.equal(text(page.props.documentNotice), `<p>Version ${doc.version}. Effective 2026-12-02.</p>`);
    const own = new Set(doc.content.sections.map(section => section.id));
    assert.deepEqual(page.props.sections.map(section => section.id).filter(id => own.has(id)), [...own], 'every r11/r18 section, in order');
  }
  assert.equal(UpcomingPolicy().props.documentNotice, 'No update is pending.');
  const history = text(LegalHistory().props.sections[0].body);
  assert.equal(label(history, NEW.terms), ' (current reader)'); assert.equal(label(history, NEW.privacy), ' (current reader)');
  assert.equal(label(history, OLD.terms), ''); assert.equal(label(history, OLD.privacy), '');
});

test('from 2 Dec, before the first answer: the readers hold instead of showing a pair that may be superseded', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: AFTER_SWITCH });
  const legal = client(bundle2219z, { axios: { default: { get: () => new Promise(() => {}) } } });
  const { CurrentPolicy, UpcomingPolicy, LegalHistory, text } = views(legal);
  const page = CurrentPolicy({ kind: 'privacy' });
  assert.equal(page.type, 'info-frame');
  assert.equal(page.props.documentNotice, 'Loading the version in effect…');
  assert.equal(page.props.policyKey, undefined, 'nothing to accept while the version is unknown');
  assert.equal(UpcomingPolicy().type, 'info-frame');
  assert.doesNotMatch(text(LegalHistory().props.sections[0].body), /current reader|upcoming, not in effect/);
});
