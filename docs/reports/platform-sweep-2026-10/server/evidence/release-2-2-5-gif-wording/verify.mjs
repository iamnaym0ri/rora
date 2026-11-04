// Offline verification: real policy readers, in-memory JSX transform, inert date/router edges.
// This does not build the app, accept a policy, activate v2 or contact any service.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { assertLegalArtifactIntegrity } from '../../../../../../shared/legal/releaseGuard.mjs';

const root = new URL('../../../../../../', import.meta.url);
const base = 'ea4014ff76c9ecaac2fbab02505f22626470573a';
const read = path => readFileSync(new URL(path, root), 'utf8');
const prior = path => execFileSync('git', ['show', `${base}:${path}`], { cwd: fileURLToPath(root), encoding: 'utf8' });
const catalog = JSON.parse(read('shared/legal/catalog.json'));
const before = JSON.parse(prior('shared/legal/catalog.json'));
const request = JSON.parse(read('docs/reports/platform-sweep-2026-10/server/contracts/provider-gif-copy-request.json'));
const require = createRequire(new URL('rora-frontend/package.json', root));
const { transformSync } = require('esbuild');
const { renderToStaticMarkup } = require('react-dom/server');
let checks = 0;
function check(label, fn) { fn(); checks++; process.stdout.write(`PASS ${label}\n`); }

function render(input, kind, upcoming = false) {
  const snapshot = JSON.stringify(input);
  const documents = selection => Object.fromEntries(['terms', 'privacy'].map(key => [key, input.documents[selection[key]]]));
  const imports = {
    'react-router': { useLocation: () => ({ search: `?document=${encodeURIComponent(input.upcoming[kind])}` }) },
    './LegalDocument.jsx': { default: 'legal-document-fixture' }, './InfoLink.jsx': { default: () => null },
    './currentLegal.js': { currentLegal: documents(input.current) },
    '../../../../shared/legal/catalog.json': { default: input },
    './upcomingLegal.js': { upcomingLegal: documents(input.upcoming), useUpcomingNotice: () => null, describeUpcoming: () => null },
  };
  const code = transformSync(read(`rora-frontend/src/pages/legal/${upcoming ? 'Upcoming' : 'Current'}Policy.jsx`),
    { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(name => {
    if (Object.hasOwn(imports, name)) return { __esModule: true, ...imports[name] };
    assert.ok(['react', 'react/jsx-runtime'].includes(name), `unexpected import: ${name}`);
    return require(name);
  }, module, module.exports);
  const element = module.exports.default({ kind });
  assert.equal(JSON.stringify(input), snapshot, 'render cannot mutate legal selection/documents');
  assert.equal(element.props.policyKey, upcoming ? undefined : kind, 'acceptance semantics unchanged');
  return element.props.sections;
}

check('only two correction notices added; all documents, metadata and previous notices unchanged', () => {
  const restored = structuredClone(catalog);
  delete restored.interimNotices['provider-gifs-privacy'];
  delete restored.interimNotices['provider-gifs-terms'];
  assert.deepEqual(restored, before);
  assert.equal(read('shared/legal/release.json'), prior('shared/legal/release.json'));
});
for (const [kind, upcoming, expected] of [['privacy', false, true], ['terms', false, false], ['privacy', true, true], ['terms', true, true]]) {
  check(`${upcoming ? 'upcoming' : 'current'} ${kind}: correct notice scope, once only, ordinary upload/mixed Hub caveats rendered`, () => {
    const sections = render(catalog, kind, upcoming);
    const matched = sections.filter(section => section.id === `provider-gifs-${kind}`);
    assert.equal(matched.length, expected ? 1 : 0);
    if (expected) {
      const html = renderToStaticMarkup(matched[0].body);
      assert.match(html, /Arachnid Shield/);
      assert.match(html, /not sent to Google Cloud Vision/);
      assert.match(html, /ordinary uploaded attachment, all its media follow the ordinary screening process/);
      assert.match(html, /Text sent with a GIF still goes through the text checks/);
      assert.match(html, /2 December 2026/);
    }
    assert.ok(!sections.some(section => section.id === `provider-gifs-${kind === 'privacy' ? 'terms' : 'privacy'}`));
  });
}
check('corrections persist for both v2 documents when selected current in memory', () => {
  const later = structuredClone(catalog);
  later.current = { ...later.current, ...later.upcoming };
  for (const kind of ['privacy', 'terms']) assert.equal(render(later, kind).filter(s => s.id === `provider-gifs-${kind}`).length, 1);
});
check('wrong document or kind never injects the correction (current and upcoming readers)', () => {
  for (const upcoming of [false, true]) for (const kind of ['privacy', 'terms']) {
    const altered = structuredClone(catalog);
    altered.interimNotices[`provider-gifs-${kind}`].appliesTo = ['retired-document'];
    assert.ok(!render(altered, kind, upcoming).some(s => s.id === `provider-gifs-${kind}`));
  }
});
check('legal source integrity passes and activation stays false', () => {
  const release = assertLegalArtifactIntegrity({ verifySources: true });
  assert.equal(release.activationAllowed, false);
  process.stdout.write(`Source bindings verified: ${Object.keys(release.sourceBindings).length}\n`);
});
check('client copy request targets exactly one existing paragraph (implementation pending with Android)', () => {
  const source = read(request.path);
  assert.equal(source.split(request.exactOldParagraph).length - 1, 1);
  assert.notEqual(request.exactOldParagraph, request.replacementParagraph);
  assert.match(request.replacementParagraph, /mixed Channel Hub message keeps the ordinary checks for all its media/);
});
process.stdout.write(`${checks}/${checks} offline checks PASS. No app build, activation, acceptance, installed or live claim.\n`);
