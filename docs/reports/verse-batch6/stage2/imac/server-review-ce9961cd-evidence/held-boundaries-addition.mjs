
  test("IMAC author differs from Verse owner: only author sees safe review fields; no bytes", async () => {
    seedHeld({ holdReason: "csam_uncertain" });
    mocks.memory.tables.rora_posts.find(w => w.id === 1003).user_id = MEMBER;
    Object.assign(mocks.memory.tables.media_admissions[0], {
      provider_response: { private: "moderation-internal" }, reviewer_id: 999, internal_reason: "moderation-internal"
    });
    const memberImage = imageOf(await wall(MEMBER), 1003);
    expect(memberImage).toEqual({ kind: "unavailable", reason: "media_held", _moderation: {
      admission: { state: "awaiting_review", since: "2026-10-24T18:01:50.000Z" }, review: { stage: "human" }
    }});
    expect(imageOf(await wall(OWNER), 1003)).toEqual({kind:"unavailable",reason:"media_unavailable"});
    const denied = await request(app).get(`/verses/${VERSE}/showcase/works/1003/image`).set("x-test-user", String(MEMBER));
    expect(denied.status).toBe(404);
    expect(mocks.streamed).toEqual([]);
  });
  test.each(["checking", "refused"])("IMAC author stage %s excludes internal fields", async (state) => {
    seedHeld({ holdReason: "csam_uncertain" });
    mocks.memory.tables.media_admissions[0].state = state;
    const img = imageOf(await wall(OWNER), 1003);
    expect(img).toMatchObject({reason:"media_held",_moderation:{admission:{state},review:{stage:"automated"}}});
    expect(img._moderation.admission.reasonCode).toBeUndefined();
    expect(Object.keys(img._moderation).sort()).toEqual(["admission","review"]);
  });
  test.each(["released", "unknown", "absent"])("IMAC %s admission makes no held claim", async (state) => {
    seedHeld();
    if(state === "absent") mocks.memory.tables.media_admissions = [];
    else mocks.memory.tables.media_admissions[0].state = state;
    expect(imageOf(await wall(OWNER), 1003)).toEqual({kind:"unavailable",reason:"media_unavailable"});
  });
