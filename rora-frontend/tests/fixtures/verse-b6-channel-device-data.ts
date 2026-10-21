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
  // Query selection is resolved by the fixture adapter, never a live service.
  for(const room of fixture.wall.rooms)for(const channel of room.channels)responses[`/verses/chat/messages?verseId=${id}&channel_id=${channel.id}`]=await read(`/verses/chat/messages?verseId=${fixture.id}&room_id=${room.id}&channel_id=${channel.id}`);
  const replaced=JSON.parse(JSON.stringify(responses).replaceAll(String(fixture.id),String(id)).replaceAll(fixture.slug,slug));
  out.variants.push({id,slug,name:`${fixture.name} ${layout==='switchboard'?'':layout==='community_map'?'Terraces':'Rail'}`.trim(),preset:preset==='foundry'?1:0,channelHub:true,layout,responses:replaced});
}
writeFileSync('tests/fixtures/verse-b6-device-data.json',JSON.stringify(out));
