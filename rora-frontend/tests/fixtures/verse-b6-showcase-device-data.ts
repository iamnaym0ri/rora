// Reproducible installed-fixture data. No ordinary entrypoint imports this file.
import { readFileSync, writeFileSync } from 'node:fs';
import { mockShowcaseApi, mockFixtureArt, SHOWCASE_VERSE_ID as oldId, SHOWCASE_SLUG as oldSlug, WORKS } from '../visual/showcase-polish.fixture';
import { SHOWCASE_PRESETS } from '../../src/designStudio/core/recipes/showcase/showcasePresetCatalog.mjs';
import { makeShowcaseContractSnapshot } from '../../src/designStudio/core/recipes/showcase/showcaseShapeContract.mjs';
import { makeShowcaseContractV2Snapshot } from '../../src/designStudio/core/recipes/showcase/showcaseShapeContractV2.mjs';
import { createEmptyPresentationOverrides, applyPresentationOverrideOperations } from '../../src/designStudio/core/logic/presentationOverridesSchema.mjs';
import { EDITABLE_FIELD } from '../../src/blocks/features/channel-hub/profile/profileContract.js';
const out = JSON.parse(readFileSync(process.argv[2] || 'tests/fixtures/verse-b6-device-data.json','utf8'));
out.variants = out.variants.filter(v => !v.showcase);
out.assets = {};
for (const v of out.variants.filter(v=>v.channelHub)) for(const sub of [9001,9002,9003,41001]) {
  v.responses[`/verses/${v.id}/channel-hub/profile/${sub}`]={status:200,data:{profile:{
    kind:'channel_hub.member_profile',version:1,verseId:v.id,subaccountId:sub,
    identity:{displayName:'Fixture Curator',avatarAvailability:'absent',bannerAvailability:'absent'},
    content:{bio:'A careful observer.',music:{note:'Quiet tunes',favoriteArtists:['Artist'],favoriteGenres:['Jazz']}},
    membership:{membershipState:'active',displayRole:'owner'},appearance:{appearanceSource:'recipe_default'},
    viewer:{relationship:'self',editableFields:Object.values(EDITABLE_FIELD),availableActions:[{id:'profile.edit',label:'Edit profile',severity:'neutral',confirm:false}]},
    freshness:{generatedAt:'2026-10-21T00:00:00Z',profileRevision:1},
  }}};
}
const variants=[];
for(const layout of ['homeRail','promenade','cabinet'])for(const palette of ['whiteCube','mossAtelier'])variants.push({layout,palette,role:'owner',version:'V2'});
for(const version of ['V1','unbound'])for(const palette of ['whiteCube','mossAtelier'])variants.push({layout:'homeRail',palette,role:'owner',version});
for(const role of ['member','visitor'])variants.push({layout:'homeRail',palette:'whiteCube',role,version:'V2'});
for(const [index,v]of variants.entries()){
  const id=9700+index,slug=`gallery-${v.layout.toLowerCase()}-${v.palette.toLowerCase()}-${v.role}-${v.version.toLowerCase()}`;
  const name=`${v.palette==='whiteCube'?'White Cube':'Moss Atelier'} ${v.layout} ${v.role==='owner'?v.version:v.role}`;
  const routes=[],page={route:async(pattern,handler)=>routes.push({pattern,handler})},surfaces={};
  const preset=SHOWCASE_PRESETS.find(p=>p.presetKey.includes(`.${v.palette}.`));
  for(const e of preset.entries)(surfaces[e.surfaceKey]||={})[e.propertyKey]=e.value;
  await mockFixtureArt(page);
  await mockShowcaseApi(page,{role:v.role,onboarding:false,verseTitle:name,layoutKey:`showcase.layout.${v.layout}.v1`,presentationSurfaces:v.version==='unbound'?null:surfaces,
    discussion:[{id:'721',parentId:null,text:'A careful look at this work.',createdAt:'2026-10-21T12:00:00Z',canManage:true,author:{subaccountId:'9601',displayName:'Mara Vale',avatar:null,isOwner:true}},
      {id:'722',parentId:null,text:'Another perspective.',createdAt:'2026-10-21T12:01:00Z',author:{subaccountId:'9602',displayName:'Gallery member',avatar:null,isOwner:false}}]});
  async function read(path){
    let answer;const request={url:()=>`https://fixture.invalid${path}`,method:()=> 'GET',postDataJSON:()=>({})};
    const walk=async start=>{for(let i=start;i>=0;i--){
      const regex=new RegExp('^'+routes[i].pattern.split('**').map(x=>x.split('*').map(y=>y.replace(/[.+?^${}()|[\]\\]/g,'\\$&')).join('[^/]*')).join('.*')+'$');
      if(!regex.test(request.url()))continue;
      await routes[i].handler({request:()=>request,fulfill:async x=>{answer=x.contentType==='image/svg+xml'?{asset:x.body}:{status:x.status||200,data:x.json??JSON.parse(x.body||'{}')};},fallback:()=>walk(i-1)});return;
    }};await walk(routes.length-1);return answer||{status:503,data:{message:'Unavailable in isolated fixture'}};
  }
  const responses={};
  const paths=[`/verses/resolve/${oldSlug}`,`/verses/enter/${oldSlug}`,`/verses/${oldId}/recipeState`,`/verses/${oldId}/members`,`/verses/${oldId}/resources`,
    `/verses/${oldId}/showcase/runtime`,`/verses/${oldId}/showcase/works`,`/verses/showcase/public/${oldSlug}/wall`,
    ...WORKS.flatMap(w=>[`/verses/${oldId}/showcase/works/${w.id}`,`/verses/${oldId}/showcase/works/${w.id}/discussion`,...(w.image.src?[w.image.src]:[])])];
  for(const path of paths){const r=await read(path);if(r.asset)out.assets[path.replace(/^\//,'')]=r.asset;else responses[path]=r;}
  responses[`/verses/${oldId}/showcase/runtime`].data.runtime.operations={keyedCreateReplay:true};
  const state=responses[`/verses/${oldId}/recipeState`].data.recipe_state;
  if(v.version!=='unbound'){
    const contract=v.version==='V1'?makeShowcaseContractSnapshot():makeShowcaseContractV2Snapshot();
    const binding=Object.fromEntries(['archetypeKey','recipeKey','recipeVersion','contractSchemaVersion','presentationCapabilityVersion','contractHash'].map(k=>[k,contract.identity[k]]));
    const descriptor={status:'available',owner:'design_studio',intent:{type:'OPEN_DESIGN_STUDIO',verseId:oldId},binding};
    state.design_studio=descriptor;
    const overrideDocument=applyPresentationOverrideOperations(createEmptyPresentationOverrides(contract),preset.entries.map(e=>({operation:'set',scope:{kind:'verse',surfaceKey:e.surfaceKey},propertyKey:e.propertyKey,value:e.value})),contract);
    responses[`/verses/${oldId}/design-studio/bootstrap`]={status:200,data:{version:'design_studio_bootstrap_v1',status:'available',verseId:oldId,recipeInstanceId:'gallery-phone-fixture',configRevision:2,binding,contract,overrideDocument,command:descriptor,
      registryCompatibility:{controlRegistryVersion:'1',previewRegistryVersion:'1'},targetAuthority:{version:'presentation_target_authority_v1',pageLimit:50},resourceAuthority:{controlKey:'resource.image.v1',descriptor:'stable_resource_id_only',listPath:`/verses/${oldId}/resources`}}};
    responses[`/verses/${oldId}/design-studio/targets`]={status:200,data:{version:'presentation_target_page_v1',items:[],nextCursor:null}};
  }
  responses[`/verses/${oldId}/design/visuals`]={status:200,data:{showcase:{heroImageUrl:'/fixture-art/I-1600x900.svg',backgroundImageUrl:'/fixture-art/I-1600x900.svg'},pending:{hero:{status:'in_review'}}}};
  out.variants.push({...v,id,slug,name,preset:v.palette==='mossAtelier'?1:0,showcase:true,responses:JSON.parse(JSON.stringify(responses).replaceAll(String(oldId),String(id)).replaceAll(oldSlug,slug))});
}
writeFileSync('tests/fixtures/verse-b6-de-data.json',JSON.stringify(out));
process.stdout.write(JSON.stringify({variants:out.variants.length,showcase:variants.length,assets:Object.keys(out.assets).length}));
