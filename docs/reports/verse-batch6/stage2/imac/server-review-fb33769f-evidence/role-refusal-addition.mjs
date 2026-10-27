
describe("IMAC removal refusal boundary", () => {
  test.each(["timeout", "reassignment"])("IMAC %s at holder-read completion survives with zero writes", async (kind) => {
    const governance=structuredClone(mocks.memory.tables.verses[0].governance);
    const originalFrom=mocks.memory.client.from;
    const originalRpc=mocks.memory.client.rpc;
    let injected=false, mutations=0, expected;
    mocks.memory.client.rpc=async(name,args)=>{
      if(name==="mutate_self_verse_membership_v1") mutations++;
      return originalRpc(name,args);
    };
    mocks.memory.client.from=(table)=>{
      const query=originalFrom(table), originalThen=query.then;
      if(table==="verse_memberships") query.then=(resolve,reject)=>originalThen.call(query,(result)=>{
        if(!injected && Array.isArray(result.data) && result.data.some(r=>r.metadata?.custom_role==="curator")) {
          injected=true;
          expected={...row("CURATOR").metadata,...(kind==="timeout"?
            {muted_until:"2999-01-01T00:00:00.000Z",muted_by:U.MOD,mute_note:"concurrent fixture timeout"}:
            {custom_role:"helper"})};
          row("CURATOR").metadata=structuredClone(expected);
        }
        return resolve(result);
      },reject);
      return query;
    };
    const res=await request(app).put(`/verses/${VERSE}/roles`).set(as(U.OWNER))
      .send({roles:[ROLES[0]],removeRoleIds:["curator"]});
    expect(injected).toBe(true);
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({code:"ROLE_REMOVAL_UNAVAILABLE",reason:"holder_clear_requires_upgrade"});
    expect(res.body.outcome?.state).not.toBe("completed");
    expect(row("CURATOR").metadata).toEqual(expected);
    expect(mocks.memory.tables.verses[0].governance).toEqual(governance);
    expect(mutations).toBe(0);
    expect(mocks.memory.writes.filter(w=>w.op!=="rpc")).toEqual([]);
  });
  test.each(["left","banned"])("IMAC inactive %s holder still prevents fallback writes", async(status)=>{
    row("HELPER").status=status;
    const before=structuredClone(mocks.memory.tables);
    const res=await request(app).put(`/verses/${VERSE}/roles`).set(as(U.OWNER))
      .send({roles:[ROLES[1]],removeRoleIds:["helper"]});
    expect(res.status).toBe(503);
    expect(mocks.memory.tables).toEqual(before);
    expect(mocks.memory.writes.filter(w=>w.op!=="rpc")).toEqual([]);
  });
  test("IMAC mixed removal and relabel is wholly refused before governance mutation",async()=>{
    const before=structuredClone(mocks.memory.tables.verses[0].governance);
    const res=await request(app).put(`/verses/${VERSE}/roles`).set(as(U.OWNER))
      .send({roles:[{...ROLES[1],label:"Changed label"}],removeRoleIds:["helper"]});
    expect(res.status).toBe(503);
    expect(mocks.memory.tables.verses[0].governance).toEqual(before);
    expect(mocks.memory.writes.filter(w=>w.op!=="rpc")).toEqual([]);
  });
});
