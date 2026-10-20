import { expect, test, vi } from 'vitest';
vi.mock('../shared/db.js',()=>({supabase:{from(){throw new Error('unexpected database read');}}}));
vi.mock('../shared/supabaseAdmin.js',()=>({supabaseAdmin:{from(){throw new Error('unexpected admin read');}}}));
const { projectVerseNotifications } = await import('../roraArch/services/inboxVerseAccess.js');
test('one batch identity load, four safe fields, retained anonymous projection and absent-card withholding',async()=>{
  const card={verseId:404,isRora:false,anonymous:true,ownerUserId:28,commentAccess:'read_write',
    author:{username:'Night Owl',displayName:'Night Owl',profilePicture:null},
    identity:{name:'My Library',fontClass:null,nativeFontFamily:'Fraunces, serif',description:'PRIVATE_DESCRIPTION',ownerId:28}};
  let reads=0;
  const events=Array.from({length:100},(_,i)=>({id:i+1,event_type:'verse_join_accepted',target_type:'verse',target_id:'404',actor_id:null}));
  events.push({id:101,event_type:'verse_post_commented',target_type:'verse_post',target_id:'404',actor_id:28,actor_username:'PRIVATE_OWNER',message:'@PRIVATE_OWNER replied',nav_target:{route:'profile',userId:28}});
  events.push({id:102,event_type:'verse_post_commented',target_type:'verse_post',target_id:'777',actor_id:28});
  events.push({id:103,event_type:'verse_removed',target_type:'verse',target_id:'777',actor_id:null});
  const out=await projectVerseNotifications(events,41,{load:async(ids,viewer)=>{reads++;expect(ids).toEqual([404,777]);expect(viewer).toBe(41);return new Map([[404,card]]);}});
  expect(reads).toBe(1);
  expect(out).toHaveLength(102);
  expect(Object.keys(out[0].verse_identity).sort()).toEqual(['fontClass','name','nativeFontFamily','verseId']);
  expect(JSON.stringify(out)).not.toMatch(/PRIVATE_DESCRIPTION|PRIVATE_OWNER/);
  expect(out.find(e=>e.id===101)).toMatchObject({actor_id:null,actor_username:'Night Owl',nav_target:{route:'verse_card'}});
  expect(out.some(e=>e.id===102)).toBe(false);
  expect(out.find(e=>e.id===103)).toEqual(events.at(-1));
});
