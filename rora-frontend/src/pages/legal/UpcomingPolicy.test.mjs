import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { renderToStaticMarkup } from 'react-dom/server';
import { transformSync } from 'esbuild';

const require = createRequire(import.meta.url);
const original = JSON.parse(readFileSync(new URL('../../../../shared/legal/catalog.json', import.meta.url), 'utf8'));
// Transform the real component in memory; no app build, network or
// mutation of the bundled catalog. The date hook is inert for this unit test.
function load(file, imports = {}) {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8');
  const code = transformSync(source, { loader:'jsx', format:'cjs', jsx:'automatic' }).code;
  const module = { exports:{} };
  new Function('require', 'module', 'exports', code)(name => {
    if (Object.hasOwn(imports, name)) return {__esModule:true,...imports[name]};
    if (['react', 'react/jsx-runtime', 'react-router', 'lucide-react'].includes(name)) return require(name);
    throw Error(`Unexpected component import ${name}`);
  }, module, module.exports);
  return module.exports.default;
}
function harness(kind = 'privacy', notices, served = []) {
  const catalog = structuredClone(original);
  const upcomingLegal = Object.fromEntries(['privacy', 'terms'].map(kind => [kind, catalog.documents[catalog.upcoming[kind]]]));
  if (notices) catalog.interimNotices = notices;
  const doc = upcomingLegal[kind], before = JSON.stringify(catalog);
  const Upcoming = load('./UpcomingPolicy.jsx', {
    'react-router': { useLocation: () => ({ search: `?document=${encodeURIComponent(doc.id)}` }) },
    './LegalDocument.jsx': { default: 'legal-document-fixture' }, './InfoLink.jsx': { default: () => null },
    // REFINEMENT 2.2.19z (#2700): the upcoming pair comes from currentLegal.js's selection.
    './currentLegal.js': { legalSelectionPending: () => false,
      useLegalSelection: () => ({ current: {}, upcoming: upcomingLegal, notice: null, documents: {}, served: false, settled: true }) },
    '../../../../shared/legal/catalog.json': { default: catalog }, './InfoPageFrame.jsx': { default: 'info-frame-fixture' },
    './upcomingLegal.js': { describeUpcoming: () => 'Pending' },
    // Release 2.2.14: the API-served notices this build lacks (CurrentPolicy.jsx); none unless a test passes them.
    './CurrentPolicy.jsx': { useServedInterimNotices: () => served },
  });
  const element = Upcoming();
  assert.equal(JSON.stringify(catalog), before);
  assert.equal(element.props.policyKey, undefined, 'reading never accepts upcoming terms');
  return { sections: element.props.sections, html: element.props.sections.map(section => renderToStaticMarkup(section.body)).join('') };
}
test('upcoming privacy carries applicable interim corrections after Overview without changing its document', () => {
  const { sections, html } = harness();
  const overview = sections.findIndex(section => section.id === 'overview');
  assert.equal(sections[overview + 1].id, 'backups-interim');
  assert.match(html, /Cloudflare R2/); assert.match(html, /7 days/); assert.doesNotMatch(html, /30 days off/);
});
test('wrong kind and wrong version notices do not enter the upcoming reader', () => {
  const { sections } = harness('terms'); assert.ok(sections.every(section => section.id !== 'backups-interim'));
  const ignored = { other: { id: 'other', kind: 'privacy', appliesTo: ['retired'], title: 'Ignored', paragraphs: ['Not here'] } };
  assert.ok(harness('privacy', ignored).sections.every(section => section.id !== 'other'));
});

test('round 2.2.6 upcoming reader shows the edge notice and retires the old deletion correction', () => {
  const { sections } = harness('privacy');
  // REFINEMENT List 02 S5: follow the catalog instead of pinning a revision (this pinned r13 while r17 was served).
  // The upcoming privacy policy is the document shared/legal/catalog.json names, a privacy revision, and the reader
  // is reading exactly it.
  const upcoming = original.documents[original.upcoming.privacy];
  assert.ok(upcoming, 'the catalog carries the upcoming privacy document it names');
  assert.equal(upcoming.id, original.upcoming.privacy);
  assert.equal(upcoming.kind, 'privacy');
  assert.match(original.upcoming.privacy, new RegExp(`^privacy:${upcoming.version.replace(/\./g, '\\.')}:[0-9a-f]{16}$`));
  assert.match(upcoming.version, /^\d{4}-\d{2}-\d{2}\.r\d+$/);
  assert.equal(sections.filter(section => section.id === 'cloudflare-edge-check').length, 1);
  assert.equal(sections.filter(section => section.id === 'deletion-interim').length, 0);
});

test('2.2.14: the r11 reader shows an API-served notice that applies to r11, after the bundled corrections', () => {
  const PHOTODNA = 'Rora uses PhotoDNA technology licensed by Microsoft at no cost. When an image is uploaded, only a non-reversible hash of it, never the image, is sent to Microsoft to check it against lists of known child sexual abuse material.';
  const notice = { id: 'photodna-hash-check', kind: 'privacy', appliesTo: [original.current.privacy, original.upcoming.privacy], title: 'PhotoDNA', paragraphs: [PHOTODNA] };
  const { sections, html } = harness('privacy', undefined, [notice]);
  const overview = sections.findIndex(section => section.id === 'overview');
  const bundled = Object.values(original.interimNotices).filter(n => n.kind === 'privacy' && n.appliesTo.includes(original.upcoming.privacy)).map(n => n.id);
  assert.deepEqual(sections.slice(overview + 1, overview + 2 + bundled.length).map(s => s.id), [...bundled, 'photodna-hash-check']);
  assert.match(html, /only a non-reversible hash of it, never the image, is sent to Microsoft/);
  assert.ok(harness('terms', undefined, [notice]).sections.every(section => section.id !== 'photodna-hash-check'));
  assert.ok(harness('privacy', undefined, [{ ...notice, appliesTo: ['retired'] }]).sections.every(section => section.id !== 'photodna-hash-check'));
});
