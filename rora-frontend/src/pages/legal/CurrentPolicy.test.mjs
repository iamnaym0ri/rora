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
// Release 2.2.14: the page also asks the API for the notices this build lacks. The component is called as a
// plain function here, so its hooks get inert stand-ins (no request is made) unless a test passes its own.
const inertReact = { useState: init => [typeof init === 'function' ? init() : init, () => {}], useEffect: () => {} };
const noAnswer = { default: { get: () => new Promise(() => {}) } };
// REFINEMENT 2.2.19z (#2700): the page reads the version in force from currentLegal.js's selection; here it is settled
// on the given pair (the switch itself is proven in currentLegal2219z.test.mjs).
const selectionOf = current => ({ legalSelectionPending: () => false,
  useLegalSelection: () => ({ current, upcoming: null, notice: null, documents: {}, served: false, settled: true }) });
function harness(catalog, kind = 'privacy', { react = inertReact, axios = noAnswer } = {}) {
  const currentLegal = Object.fromEntries(Object.entries(catalog.current).map(([key,id])=>[key,catalog.documents[id]]));
  const Current = load('./CurrentPolicy.jsx', {
    './LegalDocument.jsx':{default:'legal-document-fixture'}, './InfoLink.jsx':{default:()=>null},
    './currentLegal.js':selectionOf(currentLegal), '../../../../shared/legal/catalog.json':{default:catalog},
    './upcomingLegal.js':{describeUpcoming:()=>null}, './InfoPageFrame.jsx':{default:'info-frame-fixture'},
    react, axios,
  });
  const element = Current({kind});
  const html = element.props.sections.map(section=>renderToStaticMarkup(section.body)).join('');
  return { sections:element.props.sections, html };
}
function fixture() {
  const catalog = structuredClone(original);
  catalog.interimNotices = {
    'safety-checks-interim': {id:'safety-checks-interim',kind:'privacy',appliesTo:[catalog.current.privacy],
      title:'Safety checks on images and videos',paragraphs:['First unchanged paragraph.', 'Literal <markup> & text.'],acceptance:'none'},
    other: {id:'other',kind:'terms',appliesTo:[catalog.current.privacy],title:'Wrong kind',paragraphs:['Do not render']},
    expired: {id:'expired',kind:'privacy',appliesTo:['retired-document'],title:'Expired',paragraphs:['Do not render']},
  };
  return catalog;
}

test('round 2.2.6 catalog shows the current deletion and public-edge notices without activation', () => {
  const { sections } = harness(original);
  for (const id of ['deletion-interim', 'cloudflare-edge-check']) {
    assert.equal(sections.filter(section => section.id === id).length, 1);
    assert.equal(sections.find(section => section.id === id).title, original.interimNotices[id].title);
  }
});
test('applicable notice follows Overview as one normal section for contents and anchor rendering', () => {
  const catalog=fixture(), before=JSON.stringify(catalog), {sections,html}=harness(catalog);
  assert.deepEqual(sections.slice(0,3).map(s=>s.id),['overview','safety-checks-interim','information-we-collect']);
  assert.equal(sections.filter(section=>section.id==='safety-checks-interim').length,1);
  assert.equal(sections[1].title,'Safety checks on images and videos');
  assert.match(html, /<p>First unchanged paragraph\.<\/p><p>Literal &lt;markup&gt; &amp; text\.<\/p>/);
  assert.doesNotMatch(html,/Wrong kind|Expired|Do not render/);
  assert.equal(JSON.stringify(catalog),before,'documents, ids, hashes and acceptance metadata remain untouched');
});
test('absent notices and the Terms reader retain their original sections', () => {
  const catalog=fixture();
  assert.equal(harness(catalog,'terms').sections.length,catalog.documents[catalog.current.terms].content.sections.length);
  delete catalog.interimNotices;
  assert.equal(harness(catalog).sections.length,catalog.documents[catalog.current.privacy].content.sections.length);
});
test('switching current privacy retires the interim notice without editing or activating a document', () => {
  const catalog=fixture();
  const newer=structuredClone(catalog.documents[catalog.current.privacy]); newer.id='privacy:fixture-next';
  catalog.documents[newer.id]=newer; catalog.current.privacy=newer.id;
  assert.doesNotMatch(harness(catalog).html,/safety-checks-interim|First unchanged paragraph/);
});
test('multiple applicable notices preserve order; missing applicability is excluded', () => {
  const catalog=fixture();
  catalog.interimNotices.next={...catalog.interimNotices['safety-checks-interim'],id:'second-notice'};
  catalog.interimNotices.incomplete={id:'incomplete',kind:'privacy'};
  assert.deepEqual(harness(catalog).sections.slice(0,4).map(s=>s.id),['overview','safety-checks-interim','second-notice','information-we-collect']);
});

// ---------------------------------------------------------------------------------------------------------------
// Release 2.2.14 (owner, 11 Nov 2026): interim notices the API serves that the bundle lacks, e.g. the PhotoDNA
// notice, which the API serves only while PhotoDNA is configured.
const PHOTODNA = 'Rora uses PhotoDNA technology licensed by Microsoft at no cost. When an image is uploaded, only a non-reversible hash of it, never the image, is sent to Microsoft to check it against lists of known child sexual abuse material.';
const servedNotice = (over = {}) => ({ id:'photodna-hash-check', kind:'privacy', appliesTo:[original.current.privacy, original.upcoming.privacy],
  title:'PhotoDNA', paragraphs:[PHOTODNA], sha256:'fixture', acceptance:'none', ...over });
function loadModule(catalog) {
  const source = readFileSync(new URL('./CurrentPolicy.jsx', import.meta.url), 'utf8');
  const code = transformSync(source, { loader:'jsx', format:'cjs', jsx:'automatic' }).code;
  const module = { exports:{} };
  const imports = { './LegalDocument.jsx':{default:'x'}, './InfoLink.jsx':{default:()=>null}, './currentLegal.js':{}, './InfoPageFrame.jsx':{default:'x'},
    '../../../../shared/legal/catalog.json':{default:catalog}, './upcomingLegal.js':{}, react:inertReact, axios:noAnswer };
  new Function('require', 'module', 'exports', code)(name => (Object.hasOwn(imports, name) ? {__esModule:true,...imports[name]} : require(name)), module, module.exports);
  return module.exports;
}
/** A minimal stand-in for React's hooks: state survives re-renders, effects run when the test says so. */
function liveReact() {
  const effects = [];
  return { effects, react: { useState: init => [typeof init === 'function' ? init() : init, () => {}], useEffect: fn => { effects.push(fn); } } };
}
const answer = data => ({ default: { calls: [], get(url) { this.calls.push(url); return Promise.resolve({ data }); } } });

test('2.2.14: an API-served notice the bundle lacks follows the bundled notices, after one request', async () => {
  const live = liveReact(), api = answer({ ...original, interimNotices:{ ...original.interimNotices, 'photodna-hash-check':servedNotice() } });
  const currentLegal = Object.fromEntries(Object.entries(original.current).map(([key,id])=>[key,original.documents[id]]));
  const Current = load('./CurrentPolicy.jsx', {
    './LegalDocument.jsx':{default:'legal-document-fixture'}, './InfoLink.jsx':{default:()=>null},
    './currentLegal.js':selectionOf(currentLegal), '../../../../shared/legal/catalog.json':{default:original},
    './upcomingLegal.js':{describeUpcoming:()=>null}, './InfoPageFrame.jsx':{default:'info-frame-fixture'}, react:live.react, axios:api,
  });
  const before = Current({ kind:'privacy' }).props.sections.map(s => s.id);
  assert.ok(!before.includes('photodna-hash-check'), 'nothing before the API has answered');
  for (const effect of live.effects.splice(0)) effect();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(api.default.calls, ['/rora/main/legal/catalog']);
  const element = Current({ kind:'privacy' });
  const ids = element.props.sections.map(s => s.id);
  const bundled = Object.values(original.interimNotices).filter(n => n.kind === 'privacy' && n.appliesTo.includes(original.current.privacy)).map(n => n.id);
  assert.deepEqual(ids.slice(0, bundled.length + 2), ['overview', ...bundled, 'photodna-hash-check']);
  const section = element.props.sections.find(s => s.id === 'photodna-hash-check');
  assert.equal(section.title, 'PhotoDNA');
  assert.equal(renderToStaticMarkup(section.body), `<p>${PHOTODNA}</p>`);
  // The same page load asks once: a later reader (here the Terms) reuses the answer, and the notice is privacy-only.
  for (const effect of live.effects.splice(0)) effect();
  const terms = Current({ kind:'terms' }).props.sections.map(s => s.id);
  assert.ok(!terms.includes('photodna-hash-check'));
  assert.equal(api.default.calls.length, 1);
});

test('2.2.14: PhotoDNA off (no such notice served) or no answer at all adds nothing', async () => {
  for (const axios of [answer({ ...original }), { default: { get: () => Promise.reject(new Error('offline')) } }]) {
    const live = liveReact(), currentLegal = Object.fromEntries(Object.entries(original.current).map(([key,id])=>[key,original.documents[id]]));
    const Current = load('./CurrentPolicy.jsx', {
      './LegalDocument.jsx':{default:'legal-document-fixture'}, './InfoLink.jsx':{default:()=>null},
      './currentLegal.js':selectionOf(currentLegal), '../../../../shared/legal/catalog.json':{default:original},
      './upcomingLegal.js':{describeUpcoming:()=>null}, './InfoPageFrame.jsx':{default:'info-frame-fixture'}, react:live.react, axios,
    });
    const first = Current({ kind:'privacy' }).props.sections.map(s => s.id);
    for (const effect of live.effects.splice(0)) effect();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(Current({ kind:'privacy' }).props.sections.map(s => s.id), first);
  }
});

test('2.2.14: a served notice never replaces a bundled one; malformed, oversized and stray entries are dropped', () => {
  const { servedInterimNotices } = loadModule(original);
  const bundledId = Object.keys(original.interimNotices)[0];
  const served = {
    good: servedNotice(),
    replaces: servedNotice({ id: bundledId, title: 'Replaced' }),
    badId: servedNotice({ id: '../x' }), badKind: servedNotice({ id: 'k', kind: 'cookies' }),
    noApplies: servedNotice({ id: 'a', appliesTo: 'privacy' }), noTitle: servedNotice({ id: 't', title: '' }),
    noText: servedNotice({ id: 'p', paragraphs: [] }), badText: servedNotice({ id: 'q', paragraphs: [{ html: '<b>x</b>' }] }),
    huge: servedNotice({ id: 'h', paragraphs: ['x'.repeat(4001)] }), nothing: null,
  };
  assert.deepEqual(servedInterimNotices(served).map(n => n.id), ['photodna-hash-check']);
  assert.deepEqual(Object.keys(servedInterimNotices(served)[0]).sort(), ['appliesTo', 'id', 'kind', 'paragraphs', 'title']);
  for (const bad of [null, undefined, [], 'x', 7]) assert.deepEqual(servedInterimNotices(bad), []);
  const many = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`n${i}`, servedNotice({ id: `n${i}` })]));
  assert.equal(servedInterimNotices(many).length, 10);
});
