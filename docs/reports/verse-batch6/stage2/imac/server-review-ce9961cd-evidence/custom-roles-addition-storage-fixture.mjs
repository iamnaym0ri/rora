
describe("IMAC custom-role write boundary", () => {
  test("IMAC context stays stable across normalization; revoked, inactive and forged owner refused", async () => {
    const p = await import("../verseArch/resources/verseResourcePermissions.js");
    const ctx = { membership:row("CURATOR"),userId:U.CURATOR,ownerUserId:U.OWNER,customRoles:ROLES };
    const normalized = p.normalizeContext(ctx);
    expect(p.normalizeContext(normalized)).toEqual(normalized);
    expect(p.canManageResource(normalized)).toBe(true);
    for(const bad of [
      {...ctx,customRoles:[]},
      {...ctx,membership:{...row("CURATOR"),status:"left"}},
      {...ctx,customRoles:[],membership:{...row("CURATOR"),role:"owner",metadata:{}}}
    ]) expect(p.canManageResource(p.normalizeContext(bad))).toBe(false);
  });
  test("IMAC custom curator imports actual generic pack and member fresh-read sees resources", async () => {
    const previousUpload=resourceService.__deps.uploadResourceObject;
    resourceService.__deps.uploadResourceObject=async ({file,accessMode})=>({storage_bucket:"fixture-private",storage_object_key:"fixture/checklist.md",storage_access_mode:accessMode,mime_type:file.mimetype,size_bytes:file.size,original_filename:file.originalname});
    let result;
    try {result=await resourcePackService.importResourcePack({verseId:VERSE,userId:U.CURATOR},"verse-starter-kit");}
    finally {resourceService.__deps.uploadResourceObject=previousUpload;}
    expect(result).toMatchObject({ok:true});
    expect(result.createdResources.length).toBeGreaterThan(0);
    const list=await resourceService.listResources({verseId:VERSE,userId:U.MEMBER},{});
    expect(list.ok).toBe(true);
    expect(list.resources.some(r=>r.title==="Welcome to this space")).toBe(true);
    expect(mocks.memory.tables.verse_resources.some(r=>r.title==="Welcome to this space")).toBe(true);
  });
  test.each(["helper", "revoked", "left", "forged-owner", "archived"])("IMAC pack import %s is refused before writes", async (variant) => {
    let userId=U.CURATOR;
    if(variant==="helper") userId=U.HELPER;
    if(variant==="revoked") mocks.memory.tables.verses[0].governance.roles=[];
    if(variant==="left") row("CURATOR").status="left";
    if(variant==="forged-owner") {row("CURATOR").role="owner";row("CURATOR").metadata={};}
    if(variant==="archived") mocks.memory.tables.verses[0].status="archived";
    const result=await resourcePackService.importResourcePack({verseId:VERSE,userId},"verse-starter-kit");
    expect(result).toMatchObject({ok:false,httpStatus:variant==="archived"?404:403});
    expect(mocks.memory.writes).toEqual([]);
  });
});
