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
function harness(kind = 'privacy', notices) {
  const catalog = structuredClone(original);
  const upcomingLegal = Object.fromEntries(['privacy', 'terms'].map(kind => [kind, catalog.documents[catalog.upcoming[kind]]]));
  if (notices) catalog.interimNotices = notices;
  const doc = upcomingLegal[kind], before = JSON.stringify(catalog);
  const Upcoming = load('./UpcomingPolicy.jsx', {
    'react-router': { useLocation: () => ({ search: `?document=${encodeURIComponent(doc.id)}` }) },
    './LegalDocument.jsx': { default: 'legal-document-fixture' }, './InfoLink.jsx': { default: () => null },
    './currentLegal.js': { currentLegal: {} }, '../../../../shared/legal/catalog.json': { default: catalog },
    './upcomingLegal.js': { describeUpcoming: () => 'Pending', upcomingLegal, useUpcomingNotice: () => null },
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
  assert.match(original.upcoming.privacy, /2026-11-07\.r10/);
  assert.equal(sections.filter(section => section.id === 'cloudflare-edge-check').length, 1);
  assert.equal(sections.filter(section => section.id === 'deletion-interim').length, 0);
});
