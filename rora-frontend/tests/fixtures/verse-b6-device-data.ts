// Generates synthetic API snapshots from the same Reader handlers as the browser
// regressions. Run through esbuild on Node; never part of the product graph.
import { writeFileSync, readFileSync } from 'node:fs';
import { mockReaderApi, work, VERSE_ID } from '../visual/reader-stabilization.fixture';
import { mockAuthenticatedApi } from '../visual/helpers';
import { READER_PRESETS, resolveReaderPresentation } from '../../src/designStudio/core/recipes/reader/readerPresetCatalog.mjs';
import { READER_PRESETS_V2, resolveReaderPresentationV2 } from '../../src/designStudio/core/recipes/reader/readerPresetCatalogV2.mjs';

import { READER_DESIGN_STUDIO_BINDING, READER_DESIGN_STUDIO_BINDING_V2 } from '../../src/main/utils/channelHubDesignAuthority.js';
import { makeReaderContractSnapshot } from '../../src/designStudio/core/recipes/reader/readerShapeContract.mjs';
import { makeReaderV2ContractSnapshot } from '../../src/designStudio/core/recipes/reader/readerShapeContractV2.mjs';
import { createEmptyPresentationOverrides } from '../../src/designStudio/core/logic/presentationOverridesSchema.mjs';
const prose = Array.from({ length: 30 }, (_, i) => `Paragraph ${i + 1}. A library holds the questions of the people who read it. The margins give each thought room to grow. Each return offers a different way to see what came before.`).join('\n\n');
const works = Array.from({ length: 18 }, (_, i) => work(9001 + i, i ? `A place for thought ${i + 1}` : 'The shape of a quiet morning', 'Essays', { body: prose, featured: i === 0, discussionEnabled: true }));
const variants: any[] = [{ slug: 'night-margins', name: 'Night Margins', archive: 'The working archive', preset: 1 }, { slug: 'daylight-letters', name: 'Daylight Letters', archive: 'Letters from the coast', preset: 0 }, { slug: 'field-notebook', name: 'Field Notebook', archive: 'Collected observations', preset: 3 }];
for (const layout of ['reading_room', 'broadsheet']) for (const preset of [0, 1]) variants.push({
  slug: `${layout.replace('_', '-')}-${preset}`, name: `${preset ? 'Night' : 'Daylight'} ${layout === 'reading_room' ? 'Rooms' : 'Edition'}`,
  archive: preset ? 'The working archive' : 'Letters from the coast', preset, layoutKey: `reader.layout.${layout}.v1`,
});
for(const version of ['V1','unbound']) for(const preset of [0,1]) variants.push({slug:`studio-${version.toLowerCase()}-${preset}`,name:`${preset?'Night':'Daylight'} ${version}`,archive:'Design study archive',preset,version});
const out: any = { variants: [], common: {} };
for (const [index, variant] of variants.entries()) {
  const routes: any[] = [];
  const page: any = { route: async (pattern, handler) => routes.push({ pattern, handler }) };
  await mockAuthenticatedApi(page);
  await mockReaderApi(page, 'owner', { layoutKey: variant.layoutKey, worksOverride: works, verseTitle: variant.name, archiveDisplayName: variant.archive, curatorDisplayName: index ? 'Mara Ellis' : 'E. Marchetti', presentationSurfaces: variant.version === 'V1' ? resolveReaderPresentation(READER_PRESETS[variant.preset]) : resolveReaderPresentationV2(READER_PRESETS_V2[variant.preset]),
    setupProgress: [{ key: 'feature-work', done: null, commandId: 'reader:feature-work' }] });
  async function read(path: string) {
    let answer: any;
    const request = { url: () => `https://fixture.invalid${path}`, method: () => 'GET', postDataJSON: () => ({}) };
    const walk = async (start) => {
      for (let i = start; i >= 0; i--) {
        const regex = new RegExp('^' + routes[i].pattern.split('**').map(x => x.split('*').map(y => y.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*') + '$');
        if (!regex.test(request.url())) continue;
        await routes[i].handler({ request: () => request, fulfill: async x => { answer = { status: x.status || 200, data: x.json ?? JSON.parse(x.body || '{}') }; }, fallback: () => walk(i - 1) });
        return;
      }
    };
    await walk(routes.length - 1);
    return answer || { status: 503, data: { error: 'Unmapped isolated fixture request' } };
  }
  const helper = readFileSync('tests/visual/helpers.ts', 'utf8');
  for (const [, path] of helper.matchAll(/path\.endsWith\("([^"?]+)"\)/g)) out.common[path] = await read(path);
  const paths = [`/verses/resolve/reader-stabilization`, '/verses/enter/reader-stabilization', `/verses/${VERSE_ID}/recipeState`, `/verses/${VERSE_ID}/reader/runtime`, `/verses/${VERSE_ID}/reader/works`, `/verses/${VERSE_ID}/reader/saved`, `/verses/${VERSE_ID}/resources`, `/verses/${VERSE_ID}/reader/curator/me`, `/verses/${VERSE_ID}/reader/profiles/9001`, ...works.flatMap(w => [`/verses/${VERSE_ID}/reader/works/${w.id}`, `/verses/${VERSE_ID}/reader/works/${w.id}/discussion`])];
  const responses = {};
  for (const path of paths) {
    responses[path] = await read(path);
    if (path.endsWith('/discussion')) responses[path].data.capabilities = { canComment: true, canReply: true };
  }
  responses[`/verses/${VERSE_ID}/reader/runtime`].data.runtime.capabilities.canComment = true;
  if(variant.version !== 'unbound') {
    const binding = variant.version === 'V1' ? READER_DESIGN_STUDIO_BINDING : READER_DESIGN_STUDIO_BINDING_V2;
    const contract = variant.version === 'V1' ? makeReaderContractSnapshot() : makeReaderV2ContractSnapshot();
    const descriptor = {status:'available',owner:'design_studio',intent:{type:'OPEN_DESIGN_STUDIO',verseId:VERSE_ID},binding};
    responses[`/verses/${VERSE_ID}/recipeState`].data.recipe_state.design_studio = descriptor;
    responses[`/verses/${VERSE_ID}/design-studio/bootstrap`] = {status:200,data:{
      version:'design_studio_bootstrap_v1',status:'available',verseId:VERSE_ID,recipeInstanceId:'phone-studio-fixture',configRevision:2,
      binding,contract,overrideDocument:createEmptyPresentationOverrides(contract),command:descriptor,
      registryCompatibility:{controlRegistryVersion:'1',previewRegistryVersion:'1'},
      targetAuthority:{version:'presentation_target_authority_v1',pageLimit:50},
      resourceAuthority:{controlKey:'resource.image.v1',descriptor:'stable_resource_id_only',listPath:`/verses/${VERSE_ID}/resources`}
    }};
    responses[`/verses/${VERSE_ID}/design-studio/targets`] = {status:200,data:{version:'presentation_target_page_v1',items:[],nextCursor:null}};
  }
  out.variants.push({ ...variant, id: VERSE_ID + index, responses: JSON.parse(JSON.stringify(responses).replaceAll(String(VERSE_ID), String(VERSE_ID + index)).replaceAll('reader-stabilization', variant.slug)) });
}
writeFileSync('tests/fixtures/verse-b6-device-data.json', JSON.stringify(out));
