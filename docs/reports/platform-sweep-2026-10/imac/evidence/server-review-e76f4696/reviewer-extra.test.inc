
// Reviewer-only boundaries; original 17 tests and fixture assertions above remain unchanged.
describe('reviewer: delta authority and carry failure boundaries', () => {
 test('seed-like preserves private-account denial from the normal post route', async () => {
  const m=await import('../verseArch/verseModel.js');
  m.getVerseSettingsForSubAccId.mockImplementation(async ({subAccId}) => Number(subAccId)===PR ? {privacy:{accountPrivate:true}} : {});
  try {
   const ordinary=await like(PB,9001); const seed=await seedEvent(PB,S1,'like');
   process.stdout.write(`REVIEW private ordinary=${ordinary.statusCode} seed=${seed.statusCode} likes=${likes(9001).length}\n`);
   expect(ordinary.statusCode).toBe(403); expect(seed.statusCode).toBe(403); expect(likes(9001)).toHaveLength(0);
  } finally {m.getVerseSettingsForSubAccId.mockImplementation(async () => ({}));}
 });
 test('seed-like preserves contact denial from the normal post route', async () => {
  const original=world.mem.client.rpc;
  world.mem.client.rpc=(name,args)=>name==='allowed_contact_content_v1' ? Promise.resolve({data:[],error:null}) : original(name,args);
  const ordinary=await like(PB,9001); const seed=await seedEvent(PB,S1,'like');
  process.stdout.write(`REVIEW contact ordinary=${ordinary.statusCode} seed=${seed.statusCode} likes=${likes(9001).length}\n`);
  expect(ordinary.statusCode).toBe(404); expect(seed.statusCode).toBe(409); expect(likes(9001)).toHaveLength(0);
 });
 test('a failed creation-time carry is recovered after the database becomes available', async () => {
  const original=world.mem.client.rpc; let failures=1, carries=0;
  world.mem.client.rpc=(name,args)=>{
   if(name==='carry_seed_asset_likes_v1'){carries++;if(failures-- > 0)return Promise.resolve({data:null,error:{code:'08006',message:'fixture transient failure'}});}
   return original(name,args);
  };
  const first=await seedEvent(PB,S2,'like'); const repeat=await seedEvent(PB,S2,'like');
  const opened=await focus(PA,`seed:${S2}`);
  process.stdout.write(`REVIEW carry first=${first.statusCode} retry=${repeat.statusCode} carryCalls=${carries} historicalLiked=${opened.body.post.liked_by_me} count=${opened.body.post.like_count}\n`);
  expect(opened.body.post.liked_by_me).toBe(true);
 });
});

test('reviewer: the replacement atomic RPC failure leaves no post and retry carries before unlike stays', async () => {
 world.carryFailures=1;
 const first=await seedEvent(PB,S2,'like');
 expect(first.statusCode).toBe(503);
 expect(tables().verse_seed_assets.find(a=>a.id===S2).promoted_post_id).toBeNull();
 expect(tables().rora_posts.some(p=>p.media?.[0]?.id===`seed-${S2}`)).toBe(false);
 expect(tables().rora_post_likes).toHaveLength(0);
 const retry=await seedEvent(PB,S2,'like');expect(retry.statusCode).toBe(200);
 expect((await focus(PA,retry.body.postId)).body.post).toMatchObject({liked_by_me:true,like_count:2});
 expect((await like(PA,retry.body.postId)).body.payload.liked).toBe(false);
 await seedEvent(PB,S2,'like');
 expect((await focus(PA,retry.body.postId)).body.post).toMatchObject({liked_by_me:false,like_count:1});
 process.stdout.write('REVIEW atomic first503 no rows; retry200 A carried; later unlike retained\n');
});
