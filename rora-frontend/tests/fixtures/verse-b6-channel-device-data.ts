// Isolated phone snapshots from the same real-route mock as the browser cases.
import { readFileSync, writeFileSync } from 'node:fs';
import { mockB6Channel, hubLayouts } from '../visual/verse-b6-channel.fixture';
import { CHANNEL_HUB_PRESETS } from '../../src/designStudio/core/recipes/channelHub/channelHubPresetCatalog.mjs';
import { makeChannelHubContractV2Snapshot } from '../../src/designStudio/core/recipes/channelHub/channelHubShapeContractV2.mjs';
import { createEmptyPresentationOverrides, applyPresentationOverrideOperations } from '../../src/designStudio/core/logic/presentationOverridesSchema.mjs';
import { CHANNEL_HUB_CONTEXT_SCENES as scenes } from '../../src/blocks/features/channel-hub/contracts/fixtures/contextScenes.js';
const file = process.argv[2] || 'tests/fixtures/verse-b6-device-data.json';
const out = JSON.parse(readFileSync(file,'utf8'));
out.variants = out.variants.filter(v => !v.channelHub);
for (const layout of hubLayouts) for (const preset of ['foundry','porcelain']) {
  const routes=[];
  const page={route:async(pattern,handler)=>routes.push({pattern,handler})};
  const fixture=await mockB6Channel(page,layout,preset);
  const id=9600+out.variants.length;
  const slug=`${preset}-${layout.replaceAll('_','-')}`;
  async function read(path) {
    let answer;
    const request={url:()=>`https://fixture.invalid${path}`,method:()=> 'GET',postDataJSON:()=>({})};
    const walk=async(start)=>{
      for(let i=start;i>=0;i--){
        const regex=new RegExp('^'+routes[i].pattern.split('**').map(x=>x.split('*').map(y=>y.replace(/[.+?^${}()|[\]\\]/g,'\\$&')).join('[^/]*')).join('.*')+'$');
        if(!regex.test(request.url()))continue;
        await routes[i].handler({request:()=>request,fulfill:async x=>{answer={status:x.status||200,data:x.json??JSON.parse(x.body||'{}')};},fallback:()=>walk(i-1)});return;
      }
    };
    await walk(routes.length-1);
    return answer||{status:503,data:{message:'Unavailable in isolated fixture'}};
  }
  const responses={};
  for(const path of [`/verses/resolve/${fixture.slug}`,`/verses/enter/${fixture.slug}`,`/verses/${fixture.id}/recipeState`,`/verses/${fixture.id}/rooms`,`/verses/${fixture.id}/settings`,`/verses/${fixture.id}/members`,`/verses/${fixture.id}/channel-hub/wall-summary`]) responses[path]=await read(path);
  // Synthetic Menu readback only. The installed adapter still refuses writes.
  const channel = fixture.wall.rooms[0].channels[0];
  const recipe = responses[`/verses/${fixture.id}/recipeState`].data.recipe_state;
  recipe.access_requests = [{ id: 7, user_id: 424242, channel_id: channel.id, status: 'pending', member: { subaccountId: 9002, displayName: 'Lena in this Verse' } }];
  recipe.channel_grants = [{ id: 'fixture-grant', userId: 424243, channelId: channel.id, accessRequestId: 6, member: { subaccountId: 9003, displayName: 'Ari in this Verse' } }];
  const contract = makeChannelHubContractV2Snapshot();
  const binding = Object.fromEntries(['archetypeKey','recipeKey','recipeVersion','contractSchemaVersion','presentationCapabilityVersion','contractHash'].map(key => [key, contract.identity[key]]));
  const descriptor = { status: 'available', owner: 'design_studio', intent: { type: 'OPEN_DESIGN_STUDIO', verseId: fixture.id }, binding };
  recipe.design_studio = descriptor;
  const theme = CHANNEL_HUB_PRESETS.find(p => p.presetKey.includes(`.${preset}.`));
  const overrideDocument = applyPresentationOverrideOperations(createEmptyPresentationOverrides(contract), theme.entries.map(entry => ({
    operation: 'set', scope: { kind: 'verse', surfaceKey: entry.surfaceKey }, propertyKey: entry.propertyKey, value: entry.value,
  })), contract);
  responses[`/verses/${fixture.id}/design-studio/bootstrap`] = { status: 200, data: {
    version: 'design_studio_bootstrap_v1', status: 'available', verseId: fixture.id, recipeInstanceId: 'channel-phone-fixture', configRevision: 2,
    binding, contract, overrideDocument, command: descriptor,
    registryCompatibility: { controlRegistryVersion: '1', previewRegistryVersion: '1' },
    targetAuthority: { version: 'presentation_target_authority_v1', pageLimit: 50 },
    resourceAuthority: { controlKey: 'resource.image.v1', descriptor: 'stable_resource_id_only', listPath: `/verses/${fixture.id}/resources` },
  } };
  responses[`/verses/${fixture.id}/design-studio/targets`] = { status: 200, data: { version: 'presentation_target_page_v1', items: [], nextCursor: null } };
  const report = { id: 17, status: 'open', reason: 'Synthetic report', details: 'Isolated review context. No live report was created.', target_type: 'message' };
  responses[`/verses/${fixture.id}/moderation/reports`] = { status: 200, data: { available: true, reports: [report], nextCursor: null } };
  responses[`/verses/${fixture.id}/moderation/reports/17`] = { status: 200, data: { available: true, report } };
  responses[`/verses/${fixture.id}/channels/restricted`] = { status: 200, data: { available: true, channels: [{ id: channel.id, name: channel.name, read_policy: 'restricted', write_policy: 'members' }] } };
  responses[`/verses/${fixture.id}/channels/${channel.id}/analytics`] = { status: 200, data: { available: true, metrics: { messages: { state: 'ok', value: 12 } } } };
  // Production-shaped, bounded context pages; all identity remains synthetic.
  for (const room of fixture.wall.rooms) for (const channel of room.channels) {
    const remap = value => Array.isArray(value) ? value.map(remap) : value && typeof value === 'object'
      ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, key === 'verseId' ? fixture.id : key === 'roomId' ? channel.roomId : key === 'channelId' ? channel.id : remap(item)])) : value;
    for (const [pane, scene] of [['people','peoplePages'],['material','materialPages'],['references','referencePages']]) {
      for (let page = 0; page < 2; page++) responses[`/verses/${fixture.id}/channel-hub/context/${pane}?channelId=${pane==='people'?'verse':channel.id}${page?'&older':''}`] = {status:200,data:remap(scenes[scene][41][page])};
    }
  }
  // Query selection is resolved by the fixture adapter, never a live service.
  for(const room of fixture.wall.rooms)for(const channel of room.channels) {
    const rows = first => Array.from({ length: 50 }, (_, i) => ({
      id: `11111111-1111-4111-8111-${String(first+i).padStart(12,'0')}`, room_id: room.id, channel_id: channel.id,
      sender_subaccount_id: 9002, content: `Observation ${first+i}. A conversation leaves room for each idea and every voice.`,
      created_at: new Date(Date.UTC(2026,9,21,0,first+i)).toISOString(), sender: {id:9002,verse_id:fixture.id,profiledata:{name:'Lena',username:'lena'}},
    }));
    const messages = rows(101);
    messages[46].sender_subaccount_id = 9001;
    messages[46].sender = {id:9001,verse_id:fixture.id,profiledata:{name:'Fixture Curator',username:'visual_user'}};
    for(const [index,state] of ['authorized','denied','withheld'].entries()) {
      const message = messages[47+index];
      const attachmentId = `bbbbbbbb-bbbb-4bbb-8bbb-${String(index+1).padStart(12,'0')}`;
      message.content = `Media study: ${state}`;
      message.attachments = [{id:attachmentId,name:'fixture-study.png',mediaClass:'image',mimeType:'image/png',sizeBytes:4096,access:{available:state!=='withheld'}}];
      const endpoint = `/verses/${fixture.id}/channel-hub/messages/${message.id}/attachments/${attachmentId}`;
      responses[endpoint+'/access'] = state==='denied' ? {status:403,data:{message:'Unavailable'}} : {status:200,data:{version:1,access:{url:`https://b6-reader-fixture.local${endpoint}/bytes`,expiresAt:'2099-01-01T00:00:00Z'}}};
    }
    responses[`/verses/chat/messages?verseId=${id}&channel_id=${channel.id}`] = {status:200,data:{messages,nextCursor:'isolated-older',hasMore:true}};
    responses[`/verses/chat/messages?verseId=${id}&channel_id=${channel.id}&older`] = {status:200,data:{messages:rows(51),nextCursor:null,hasMore:false}};
  }
  const replaced=JSON.parse(JSON.stringify(responses).replaceAll(String(fixture.id),String(id)).replaceAll(fixture.slug,slug));
  out.variants.push({id,slug,name:`${fixture.name} ${layout==='switchboard'?'':layout==='community_map'?'Terraces':'Rail'}`.trim(),preset:preset==='foundry'?1:0,channelHub:true,layout,responses:replaced});
}
writeFileSync(file,JSON.stringify(out));
