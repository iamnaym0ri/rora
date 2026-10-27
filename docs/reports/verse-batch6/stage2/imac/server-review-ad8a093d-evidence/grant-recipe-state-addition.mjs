
test.each(['42P01','PGRST205','08006'])('IMAC recipeState %s failure is unavailable and cannot prove absence',async code=>{
 mocks.memory=createMemoryTables(seed(),{failures:{'verse_chat_channel_grants:select':Object.assign(new Error('isolated unavailable'),{code})}});
 const res=await recipeState(OWNER);
 expect(res.statusCode).toBe(200);
 expect(res.body.channel_grants_available).toBe(false);
 expect(res.body.channel_grants_complete).toBe(false);
 expect(res.body.channel_grants).toBeUndefined();
 expect(mocks.memory.writes).toEqual([]);
});
test('IMAC recipeState successful empty read remains available and complete',async()=>{
 const tables=seed();tables.verse_chat_channel_grants=[];mocks.memory=createMemoryTables(tables);
 const res=await recipeState(OWNER);
 expect(res.statusCode).toBe(200);
 expect(res.body.channel_grants_available).toBe(true);
 expect(res.body.channel_grants_complete).toBe(true);
 expect(res.body.channel_grants).toEqual([]);
 expect(mocks.memory.writes).toEqual([]);
});
