// Append to the exact candidate's mainBatch5R3PreviewCatalog.test.mjs.
// The harness patch enables real containment reads and a draft exclusion set.
const { verseShareCards: reviewCards } = await import('../roraArch/services/verseShareCard.js');

describe('review: catalog preview discloses only the same viewer card', () => {
  test.each([false, true])('author parity, published=%s; strict response keys; no private content or owner image', async (published) => {
    const row = h.store.tables.verses.find(v => v.verse_id === 404);
    row.compiled_payload.manifest.privateProof = 'PRIVATE_MANIFEST_CANARY';
    row.compiled_payload.manifest.builderSurface.showcase.heroImageUrl = 'https://private.invalid/OWNER_IMAGE_CANARY.jpg';
    if (published) h.store.tables.profile_verse_publications.push({
      verse_id: 404, owner_user_id: OWNER, audience: 'public', status: 'published',
    });
    const card = (await reviewCards([404], STRANGER)).get(404);
    const response = await preview(row.slug, STRANGER);
    const body = response.body;
    expect(response.status).toBe(200);
    expect(Object.keys(body).sort()).toEqual(['access','author','identity','showcase','traceId','verse','viewer']);
    expect(Object.keys(body.verse).sort()).toEqual(['is_predefined','name','slug','status','template_key','verse_id','visibility']);
    expect(Object.keys(body.showcase).sort()).toEqual(['backgroundImagePosition','backgroundImageUrl','description','heroImagePosition','heroImageUrl','stats','tagline','title']);
    expect(body.identity).toEqual(card.identity);
    expect(body.author).toEqual(card.author);
    expect(body.author.kind).toBe(published ? 'owner' : 'anonymous');
    expect(body.showcase.stats).toEqual([]);
    expect(body.showcase.description).toBe(card.description);
    expect(body.showcase.heroImageUrl).toBe(card.heroImageUrl);
    const serialized = JSON.stringify(body);
    expect(serialized).not.toMatch(/PRIVATE_MANIFEST_CANARY|OWNER_IMAGE_CANARY|memberCount|roomCount|routes|ownerTools/);
    if (!published) {
      expect(body.author.userId).toBeNull();
      expect(body.author.profilePath).toBeNull();
      expect(serialized).not.toContain('fixture_28');
    }
    expect(h.store.writes).toEqual([]);
  });

  test('catalog-only Verse 139 keeps its description withheld on the preview too', async () => {
    h.store.tables.verses.push({
      verse_id: 139, slug: 'music-verse', status: 'active', visibility: 'invite_only',
      owner_user_id: OWNER, is_predefined: false, template_key: 'aesthetic_club',
      compiled_payload: { name: 'Music', manifest: { builderSurface: {
        name: 'Music', description: 'WITHHELD_DESCRIPTION_CANARY', tagline: 'WITHHELD_TAGLINE_CANARY',
      } } },
    });
    const card = (await reviewCards([139], STRANGER)).get(139);
    const response = await preview('music-verse', STRANGER);
    expect(response.status).toBe(200);
    expect(response.body.identity).toEqual(card.identity);
    expect(response.body.identity).toMatchObject({ description: null, descriptionState: 'withheld' });
    expect(response.body.showcase).toMatchObject({ description: null, tagline: null, stats: [] });
    expect(JSON.stringify(response.body)).not.toMatch(/WITHHELD_/);
    expect(h.store.writes).toEqual([]);
  });

  test('both real containment states, draft exclusion, inactive states and a reverse block stay unavailable', async () => {
    const row = h.store.tables.verses.find(v => v.verse_id === 404);
    for (const state of ['restricted','quarantined']) {
      h.store.tables.verse_platform_containment = [{ verse_id: 404, state }];
      expect((await preview(row.slug, STRANGER)).status, state).toBe(404);
    }
    h.store.tables.verse_platform_containment = [];
    h.reviewDrafts.add(404);
    expect((await preview(row.slug, STRANGER)).status, 'draft').toBe(404);
    h.reviewDrafts.clear();
    for (const status of ['draft','dormant','archived','discarded']) {
      row.status = status;
      expect((await preview(row.slug, STRANGER)).status, status).toBe(404);
    }
    row.status = 'active';
    h.store.tables.user_blocks = [{ user_id: STRANGER, blocked_user_id: OWNER, kind: 'block' }];
    expect((await preview(row.slug, STRANGER)).status, 'viewer blocks owner').toBe(404);
    expect(h.store.writes).toEqual([]);
  });

  test('requested state does not expose request identity, decision, owner or another viewer status', async () => {
    h.store.tables.verse_join_requests.push({
      id: 912, verse_id: 404, requester_user_id: STRANGER, status: 'declined',
      decided_at: new Date().toISOString(), decided_by_user_id: OWNER, metadata: {},
    });
    const own = await preview('my-liblary', STRANGER);
    expect(own.body.viewer.joinState).toBe('requested');
    expect(Object.keys(own.body.viewer).sort()).toEqual(['authenticated','cta','inDevelopment','isMember','isOwner','joinState']);
    expect(JSON.stringify(own.body)).not.toMatch(/declined|decided|requester_user_id|912/);
    expect((await preview('my-liblary', TECH_MEMBER)).body.viewer.joinState).toBe('requestable');
    expect(h.store.writes).toEqual([]);
  });

  test.each([['tech',2],['anime',3],['car',4]])('%s legacy member keeps full preview and member + development state', async (slug, id) => {
    h.store.tables.verse_sub_accounts = [{
      id: 600 + id, user_id: TECH_MEMBER, verse_id: id, versetype: slug,
      deactivated_at: null, purged_at: null, acc_settings: {}, profiledata: {},
    }];
    const response = await preview(slug, TECH_MEMBER);
    expect(response.status).toBe(200);
    expect(response.body.access).toBeUndefined();
    expect(response.body.viewer.isMember).toBe(true);
    const join = await request(app).get(`/verses/${id}/join-request`).set('x-user', String(TECH_MEMBER));
    expect(join.body).toMatchObject({ joinState: 'member', inDevelopment: true, firstGeneration: true });
    const outsider = await preview(slug, STRANGER);
    expect(outsider.body.viewer).toMatchObject({ joinState: 'in_development', isMember: false });
    expect(h.store.writes).toEqual([]);
  });
});
