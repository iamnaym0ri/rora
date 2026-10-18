
test('REVIEW: excluded outreach Verse still resolves through the public share API and crawler HTML', async () => {
  process.env.FRONTEND_ORIGIN='https://rorasocial.com';
  h.guard=makeOutreachDraftGuard({loadCoordinates:async()=>[{verse_id:303}],findDraft:async()=>null,enabled:()=>true,operatorIds:()=>new Set([OWNER]),logger:quietLogger});
  const position=(await sharedVersePostAccess([3460],null)).get('3460');
  expect(position).toEqual({access:'unavailable',reason:'outreach_draft'});
  const {resolveShare}=await import('../shareArch/shareService.js');
  const payload=await resolveShare({type:'verse-post',id:'3460'});
  expect(JSON.stringify(payload)).toContain('PUBLIC WORK');
  const {publicEntryRouter,apiRouter}=await import('../shareArch/shareController.js');
  const publicApp=express();publicApp.use('/s',publicEntryRouter);publicApp.use('/api/share',apiRouter);
  const api=await request(publicApp).get('/api/share/resolve/verse-post/3460');
  expect(api.status).toBe(200);expect(JSON.stringify(api.body)).toContain('PUBLIC WORK');
  const html=await request(publicApp).get('/s/verse-post/3460?card=1');
  expect(html.status).toBe(200);expect(html.text).toContain('PUBLIC WORK');
  process.stdout.write('REPRO: sharedVersePostAccess unavailable/outreach_draft, but anonymous resolver and crawler both 200 with PUBLIC WORK\n');
});
