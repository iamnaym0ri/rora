// Isolated phone snapshots from the same real-route mock as the browser cases.
import { readFileSync, writeFileSync } from 'node:fs';
import { mockB6Channel, hubLayouts } from '../visual/verse-b6-channel.fixture';
const out = JSON.parse(readFileSync('tests/fixtures/verse-b6-device-data.json','utf8'));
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
  const report = { id: 17, status: 'open', reason: 'Synthetic report', details: 'Isolated review context. No live report was created.', target_type: 'message' };
  responses[`/verses/${fixture.id}/moderation/reports`] = { status: 200, data: { available: true, reports: [report], nextCursor: null } };
  responses[`/verses/${fixture.id}/moderation/reports/17`] = { status: 200, data: { available: true, report } };
  responses[`/verses/${fixture.id}/channels/restricted`] = { status: 200, data: { available: true, channels: [{ id: channel.id, name: channel.name, read_policy: 'restricted', write_policy: 'members' }] } };
  responses[`/verses/${fixture.id}/channels/${channel.id}/analytics`] = { status: 200, data: { available: true, metrics: { messages: { state: 'ok', value: 12 } } } };
  // Query selection is resolved by the fixture adapter, never a live service.
  for(const room of fixture.wall.rooms)for(const channel of room.channels)responses[`/verses/chat/messages?verseId=${id}&channel_id=${channel.id}`]=await read(`/verses/chat/messages?verseId=${fixture.id}&room_id=${room.id}&channel_id=${channel.id}`);
  const replaced=JSON.parse(JSON.stringify(responses).replaceAll(String(fixture.id),String(id)).replaceAll(fixture.slug,slug));
  out.variants.push({id,slug,name:`${fixture.name} ${layout==='switchboard'?'':layout==='community_map'?'Terraces':'Rail'}`.trim(),preset:preset==='foundry'?1:0,channelHub:true,layout,responses:replaced});
}
writeFileSync('tests/fixtures/verse-b6-device-data.json',JSON.stringify(out));
