
describe('I6 independent persona boundaries', () => {
  test('mismatched active seat/persona user and cross-Verse seat cannot name another member', async () => {
    const tables = seed();
    tables.verse_memberships.find(x => x.user_id === 21 && x.verse_id === 41).subaccount_id = 9122;
    tables.verse_memberships.find(x => x.user_id === 22 && x.verse_id === 41).subaccount_id = 9921;
    mocks.memory = createMemoryTables(tables);
    const result = await recipeState(OWNER);
    expect(result.body.access_requests.find(x => x.id === 501).member).toBeNull();
    expect(result.body.channel_grants.find(x => x.userId === 22).member).toBeNull();
  });
  test('401 valid members span three chunks and invalid ids never query Main', async () => {
    const { listChannelAccessMembers } = await import('../verseArch/channelHub/access/channelGrants.js');
    const ids = Array.from({length:401},(_,i)=>i+1000);
    const mem=createMemoryTables({verse_memberships:ids.map(id=>({verse_id:41,user_id:id,subaccount_id:id+10000,status:'active'})),verse_sub_accounts:ids.map(id=>({id:id+10000,user_id:id,verse_id:41,profiledata:{username:`persona-${id}`}}))});
    const reads=[];const db={from:t=>{reads.push(t);return mem.client.from(t)}};
    const result=await listChannelAccessMembers({verseId:41,userIds:[...ids,1000,0,-1,1.5,'x']},db);
    expect(result.size).toBe(401);expect(result.get(1400).displayName).toBe('persona-1400');
    expect(reads).toEqual(Array.from({length:3},()=>['verse_memberships','verse_sub_accounts']).flat());
  });
  test('persona store failure adds null and preserves lists',async()=>{
    const result=await recipeState(OWNER,{failures:{'verse_sub_accounts:select':new Error('isolated persona failure')}});
    expect(result.body.channel_grants).toHaveLength(3);
    expect(result.body.access_requests.every(x=>x.member===null)).toBe(true);
    expect(result.body.channel_grants.every(x=>x.member===null)).toBe(true);
  });
});
