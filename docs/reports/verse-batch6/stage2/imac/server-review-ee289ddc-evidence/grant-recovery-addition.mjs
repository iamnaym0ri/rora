// R4 explicitly proposes this capped read as proof that a grant was withdrawn.
test('IMAC a missing grant in the owner list must not certify withdrawal while its authority remains active',async()=>{
  mocks.memory.tables.verse_chat_channel_grants=Array.from({length:501},(_,i)=>({id:i+1,verse_id:VERSE,channel_id:31,user_id:9000+i,status:'active',created_at:new Date(Date.UTC(2026,9,1,0,i)).toISOString(),updated_at:new Date(Date.UTC(2026,9,1,0,i)).toISOString(),granted_by_user_id:U.OWNER,access_request_id:i+1}));
  const list=await verseModel.listVerseChannelGrants({verseId:VERSE});
  const active=await verseModel.hasActiveChannelGrant({channelId:31,userId:9000});
  const appears=list.some(row=>row.user_id===9000);
  if(process.env.IMAC_GRANT_OUT){const{writeFileSync}=await import('node:fs');writeFileSync(process.env.IMAC_GRANT_OUT,JSON.stringify({seededActiveGrants:501,listLength:list.length,targetAppears:appears,targetActuallyActive:active,writes:mocks.memory.writes.length,recoveryRuleWouldClaimWithdrawn:!appears},null,2));}
  expect(active).toBe(true);expect(mocks.memory.writes.length).toBe(0);
  expect(appears).toBe(true);
});
