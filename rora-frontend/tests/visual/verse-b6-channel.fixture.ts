import { mockAuthenticatedApi } from './helpers';
import { mockChannelHubApi, VERSE_FIXTURE } from './channelHubPhase7Mock';
import { CHANNEL_HUB_PRESETS, resolveChannelHubPresentation } from '../../src/designStudio/core/recipes/channelHub/channelHubPresetCatalog.mjs';
export const hubLayouts = ['switchboard', 'stage_forward_rail', 'community_map'];
export async function mockB6Channel(page, layout = 'switchboard', preset = 'foundry') {
  await mockAuthenticatedApi(page);
  await mockChannelHubApi(page);
  const name = preset === 'foundry' ? 'Kiln Assembly' : 'Open Bench';
  const wall = { version: 1, kind: 'wall', verseId: VERSE_FIXTURE.id, generatedAt: '2026-10-21T13:00:00.000Z', cursor: null, nextCursor: null,
    rooms: VERSE_FIXTURE.rooms.map((room, index) => ({ id: room.id, name: room.name, channels: Array.from({length: 8}, (_, i) => ({
      access: 'readable', id: room.channels[0].id + i, roomId: room.id, slug: `conversation-${index}-${i}`,
      name: i ? `Shared observations ${i + 1}` : 'Open conversation', kind: 'talk', topic: 'A place for thoughtful conversation.', readPolicy: 'members', postingState: 'enabled',
      unreadCount: 0, latest: { messageId: `11111111-1111-4111-8111-${String(index * 100 + i).padStart(12,'0')}`, createdAt: '2026-10-21T12:00:00.000Z', safeText: 'What are you working on today?', author: {subaccountId: 9002, displayName: 'Lena'} },
    })) })) };
  const fulfill = (route, data) => route.fulfill({status:200,json:data});
  const verse = { ...structuredClone(VERSE_FIXTURE), name, description:'A community of makers, conversations and shared discoveries.' };
  const subAcc = {id:9001,user_id:1001,versetype:'self_verse',username:'visual_user',membership:{role:'owner',status:'active'},profiledata:{name:'Fixture Curator',username:'visual_user'}};
  await page.route('**/verses/enter/**', route => fulfill(route, {verse,manifest:verse.manifest,subAcc}));
  const recipeState = {reads:[],latest_message_at:[],setup_tasks:[],pins:[],dismissed_suggestions:[],access_requests:[],channel_grants:[],presentationKey:'channel_hub_switchboard_v2',layoutKey:`channel_hub.layout.${layout}.v1`,presentation:{surfaces:resolveChannelHubPresentation(CHANNEL_HUB_PRESETS.find(p => p.presetKey.includes(`.${preset}.`)))}};
  await page.route(`**/verses/${VERSE_FIXTURE.id}/recipeState`, route => fulfill(route,{recipe_state:recipeState}));
  await page.route(`**/verses/${VERSE_FIXTURE.id}/channel-hub/wall-summary**`,route => fulfill(route, wall));
  await page.route('**/verses/chat/messages**',route => {
    const url = new URL(route.request().url());
    return fulfill(route,{messages:Array.from({length:12},(_,i)=>({id:`11111111-1111-4111-8111-${String(i+1).padStart(12,'0')}`,room_id:Number(url.searchParams.get('room_id')),channel_id:Number(url.searchParams.get('channel_id')),sender_subaccount_id:9002,content:`Observation ${i+1}. There is room for each idea and every voice.`,created_at:`2026-10-21T12:${String(i).padStart(2,'0')}:00.000Z`,sender:{id:9002,verse_id:VERSE_FIXTURE.id,profiledata:{name:'Lena',username:'lena'}}})),nextCursor:null,hasMore:false});
  });
  return {name,wall,slug:VERSE_FIXTURE.slug,id:VERSE_FIXTURE.id,recipeState,verse,subAcc};
}
