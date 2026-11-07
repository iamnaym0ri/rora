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
function harness(catalog, kind = 'privacy') {
  const currentLegal = Object.fromEntries(Object.entries(catalog.current).map(([key,id])=>[key,catalog.documents[id]]));
  const Current = load('./CurrentPolicy.jsx', {
    './LegalDocument.jsx':{default:'legal-document-fixture'}, './InfoLink.jsx':{default:()=>null},
    './currentLegal.js':{currentLegal}, '../../../../shared/legal/catalog.json':{default:catalog},
    './upcomingLegal.js':{describeUpcoming:()=>null,upcomingLegal:null,useUpcomingNotice:()=>null},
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
