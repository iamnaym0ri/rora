
describe("IMAC original late-mutation interleavings",()=>{
  test.each(["timeout","reassignment"])("IMAC original %s at old mutation call: preserve concurrent state or refuse before writes",async(kind)=>{
    const before=structuredClone(row("CURATOR").metadata);
    const governance=structuredClone(mocks.memory.tables.verses[0].governance);
    const rpc=mocks.memory.client.rpc;
    let injected=false, concurrent;
    mocks.memory.client.rpc=async(name,args)=>{
      if(name==="mutate_self_verse_membership_v1"&&!injected){
        injected=true;
        concurrent={...row("CURATOR").metadata,...(kind==="timeout"?
          {muted_until:"2999-01-01T00:00:00.000Z",muted_by:U.MOD,mute_note:"late timeout"}:
          {custom_role:"helper"})};
        await rpc(name,{...args,p_metadata:concurrent});
      }
      return rpc(name,args);
    };
    const res=await request(app).put(`/verses/${VERSE}/roles`).set(as(U.OWNER))
      .send({roles:[ROLES[0]],removeRoleIds:["curator"]});
    if(res.status===503){
      expect(res.body.code).toBe("ROLE_REMOVAL_UNAVAILABLE");
      expect(injected).toBe(false); // refusal precedes the removed unsafe RPC
      expect(row("CURATOR").metadata).toEqual(before);
      expect(mocks.memory.tables.verses[0].governance).toEqual(governance);
      expect(mocks.memory.writes.filter(w=>w.op!=="rpc")).toEqual([]);
    }else{
      expect(res.status).toBe(200);
      expect(injected).toBe(true);
      if(kind==="timeout")expect(row("CURATOR").metadata.muted_until).toBe(concurrent.muted_until);
      else expect(row("CURATOR").metadata.custom_role).toBe("helper");
    }
  });
});
