
// Reviewer-only controls for the changed lookup and the existing gates it now reaches.
describe('reviewer 501: lookup failures and reader boundaries', () => {
  const everyMutation = async () => {
    const results = [await like(PB,5001), await comment(PB,5001), await save(PB,5001), await view(PB,5001),
      await editComment(PB,5001,300,'[sweep-test] no write'), await deleteComment(PB,5001,300)];
    for (const r of results) expect(r.statusCode).toBe(500);
    await settle(); expect(world.writes).toEqual([]);
  };
  test('the new lookup cannot load a Main post through Verse actions', async () => {
    tables().rora_posts.find(p=>p.id===5001).scope='main';
    for (const r of [await like(PB,5001), await comment(PB,5001), await save(PB,5001), await view(PB,5001)]) expect(r.statusCode).toBe(404);
    expect(world.writes).toEqual([]);
  });
  test('lookup read failure refuses every affected mutation without writes', async () => {
    const from=world.mem.client.from;
    world.mem.client.from=(name)=>{if(name==='rora_posts')throw new Error('reviewer fixture post read unavailable');return from(name);};
    await everyMutation();
  });
  test('lifecycle RPC failure refuses every affected mutation without writes', async () => {
    const rpc=world.mem.client.rpc;
    world.mem.client.rpc=(name,args)=>name==='lifecycle_hidden_subjects'
      ? Promise.resolve({data:null,error:{code:'08006',message:'reviewer fixture lifecycle unavailable'}}) : rpc(name,args);
    await everyMutation();
  });
  test('moderation lookup failure refuses every affected mutation without writes', async () => {
    const from=world.mem.client.from;
    world.mem.client.from=(name)=>{if(name==='moderation_subject_state')throw new Error('reviewer fixture moderation unavailable');return from(name);};
    await everyMutation();
  });
  test('visible but pending-review posts remain unavailable for another viewer', async () => {
    tables().moderation_subject_state.push(state(5001,'visible','pending_review'));
    const results=[await like(PB,5001),await comment(PB,5001),await readComments(PB,5001),await save(PB,5001),await saves(PB,5001),await mySaves(PB,5001),await view(PB,5001)];
    for(const r of results)expect(r.statusCode).toBe(404);
    expect(world.writes).toEqual([]);
  });
  test('watch age restriction still acts on the newly reachable other-author row', async () => {
    const p=tables().rora_posts.find(p=>p.id===5001);p.metadata={contentClassification:'mature'};
    const watch=async (mayViewMature)=>{
      const res={statusCode:200,body:null,status(c){this.statusCode=c;return this;},json(v){this.body=v;return this;}};
      await verseService.getWatchPostItem({params:{postId:'5001'},query:{},body:{},headers:{},user:{id:B},session:{user:{id:B}},
        viewerEligibility:{mayViewMature,reason:mayViewMature?'adult':'minor'},verseCtx:{userId:B,verseType:'aesthetics',verseId:null,subaccount:subOf(PB)}},res);
      return res;
    };
    expect((await watch(false)).statusCode).toBe(404);
    expect((await watch(true)).statusCode).toBe(200);
    p.metadata={contentClassification:'prohibited'};expect((await watch(true)).statusCode).toBe(404);
    expect(world.writes).toEqual([]);
  });
});
