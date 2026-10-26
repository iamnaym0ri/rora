const deltaMeasurements=[];
const grantPath = `/verses/${VERSE}/channels/31/grants/9000`;
app.get('/verses/:id/channels/:channelId/grants/:userId', (await import('../middlewares/requireAuth.js')).default, verseService.readVerseChannelGrantHandler);
test.each(['active','revoked','none'])('IMAC DELTA exact grant HTTP read returns %s with authority preserved', async state => {
  mocks.memory.tables.verse_chat_channel_grants = state === 'none' ? [] : [{id:1,verse_id:VERSE,channel_id:31,user_id:9000,status:state}];
  expect((await request(app).get(grantPath).set(as(U.OWNER))).body.grant.status).toBe(state);
  expect((await request(app).get(grantPath).set(as(U.MOD))).status).toBe(403);
  expect((await request(app).get(grantPath).set(as(U.MEMBER))).status).toBe(403);
  expect(mocks.memory.writes).toEqual([]);
});
test.each(['08006','PGRST205','42P01'])('IMAC DELTA failed exact grant read %s stays unavailable, never none', async code => {
  mocks.memory.tables.verse_chat_channel_grants = [{id:1,verse_id:VERSE,channel_id:31,user_id:9000,status:'active'}];
  mocks.failures['verse_chat_channel_grants:select'] = {code,message: code==='PGRST205' ? "Could not find the table public.verse_chat_channel_grants in the schema cache" : 'isolated read unavailable'};
  const res = await request(app).get(grantPath).set(as(U.OWNER));
  deltaMeasurements.push({case:`grant-error-${code}`,status:res.status,body:res.body});
  expect(res.status).toBe(503);expect(res.body.code).toBe('CHANNEL_GRANT_READ_FAILED');
  expect(mocks.memory.writes).toEqual([]);
});
