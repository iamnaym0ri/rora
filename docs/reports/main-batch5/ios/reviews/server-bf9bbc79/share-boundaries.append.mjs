
test('REVIEW R3: private author refusal is lost for a recipient without a seat', async () => {
  h.store.tables.verse_sub_accounts.find(p => p.id === 90).acc_settings = { settings: { privacy: { accountPrivate: true } } };
  const member = (await sharedVersePostAccess([3460], MEMBER)).get('3460');
  expect(member).toMatchObject({ access: 'unavailable', reason: 'author_private' });
  const stranger = (await sharedVersePostAccess([3460], STRANGER)).get('3460');
  expect(stranger).toMatchObject({ access: 'joinable', row: null });
  expect(stranger).not.toHaveProperty('reason');
  const [card] = await refreshSharedPostMessages([shared(3460)], STRANGER);
  expect(card.meta.sharedContent).toMatchObject({ access: 'joinable', readable: false });
  expect(JSON.stringify(card)).not.toContain('PUBLIC WORK');
});

test('REVIEW controls: old snapshots and attachments cannot leak through a locked projection', async () => {
  const message = shared(1400);
  message.body = 'SECRET CAPTION';
  message.attachments = [{ url: '/media/SECRET.jpg' }];
  message.meta.extra = { text: 'SECRET TEXT' };
  message.meta.sharedContent.text = 'SECRET SNAPSHOT';
  message.meta.sharedContent.media = [{ url: '/media/SECRET.jpg' }];
  const [card] = await refreshSharedPostMessages([message], STRANGER);
  expect(card.meta).toEqual({ type: 'shared_content', sharedContent: { contentType: 'verse_post', source: 'verse', access: 'locked', lockReason: 'invite_only' } });
  expect(card.attachments).toEqual([]);
  expect(JSON.stringify(card)).not.toMatch(/SECRET|1400|hidden-circle/);
});

test('REVIEW controls: packet withholds archived, private, mature and prohibited posts', async () => {
  const app = express();
  app.use((req, _res, next) => { req.session = { user: { id: MEMBER } }; next(); });
  app.get('/feed/posts/:postId/packet', getVersePostPacket);
  for (const variation of [
    { visibility: 'private' },
    { metadata: { reader: { archivedAt: '2026-10-15T00:00:00Z' } } },
    { metadata: { contentClassification: 'prohibited' } },
    { metadata: { contentClassification: 'mature' } },
  ]) {
    seed();
    Object.assign(h.store.tables.rora_posts.find(p => p.id === 3460), variation);
    const response = await request(app).get('/feed/posts/3460/packet');
    expect(response.status).toBe(404);
    expect(JSON.stringify(response.body)).not.toContain('PUBLIC WORK');
  }
});

test('REVIEW R4: single packet still returns content when the outreach guard excludes its Verse', async () => {
  const { outreachDraftGuard } = await import('../verseArch/outreach/outreachDraftGuardInstance.js');
  const { makeOutreachDraftGuard } = await import('../verseArch/outreach/outreachDraftGuard.js');
  const guard = makeOutreachDraftGuard({ loadCoordinates: async () => [{ verse_id: 303 }],
    findDraft: async () => null, enabled: () => true, operatorIds: () => new Set([OWNER]) });
  const spy = vi.spyOn(outreachDraftGuard, 'filterRows').mockImplementation(guard.filterRows);
  const app = express();
  app.use((req, _res, next) => { req.session = { user: { id: MEMBER } }; next(); });
  app.get('/feed/posts/:postId/packet', getVersePostPacket);
  try {
    const response = await request(app).get('/feed/posts/3460/packet');
    expect(spy).toHaveBeenCalled();
    expect(response.status).toBe(200);
    expect(response.body.access).toBe('member');
    expect(JSON.stringify(response.body.packet)).toContain('PUBLIC WORK');
  } finally { spy.mockRestore(); }
});
