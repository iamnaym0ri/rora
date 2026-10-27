// Appended to the exact current governance harness; isolated synthetic data.
test('IMAC analytics HTTP before-after matrix', async () => {
  const auth = await import('../verseArch/authority/verseAuthority.js');
  const fs = await import('node:fs');
  const measurements=[];
  const paths=[`/verses/${VERSE}/analytics/summary`,`/verses/${VERSE}/channels/31/analytics`,`/verses/${VERSE}/moderation/reports`];
  async function measure(recipe, kind, role, status, actor) {
    const responses=[];
    for(const path of paths){const r=await request(app).get(path).set(as(actor));responses.push({status:r.status,code:r.body.code??null,...(![200,403].includes(r.status)?{error:r.body.error??null}:{} )});}
    measurements.push({recipe,kind,role,status,responses});
  }
  const spellings=[...new Set([...auth.VERSE_ROLE_KEYS,...Object.keys(auth.ROLE_ALIASES),...auth.WITHDRAWN_ROLE_SPELLINGS,'unknown',''])];
  for(const recipe of ['reader','channel_hub','showcase_wall']) {
    mocks.memory.tables.verses[0].compiled_payload={manifest:{recipe:{key:recipe}}};
    for(const role of spellings)for(const status of ['active','inactive','left','banned']){
      Object.assign(row('MEMBER'),{role,status,metadata:{}});
      await measure(recipe,'builtin',role,status,U.MEMBER);
    }
    await measure(recipe,'builtin','canonical-owner','no-membership-needed',U.OWNER);
    await measure(recipe,'builtin','outsider','none',99);
    for(const [role,capabilities] of [
      ['review-only',['verse.moderation.review']],
      ['analytics-only',['verse.analytics.view']],
      ['both',['verse.moderation.review','verse.analytics.view']],
      ['neither',['verse.resources.view']],
    ]){
      Object.assign(row('MEMBER'),{role:'member',status:'active',metadata:{}});
      const saved=await request(app).put(`/verses/${VERSE}/roles`).set(as(U.OWNER)).send({roles:[...ROLES,{id:'matrix_probe',label:'Matrix probe',capabilities}]});
      expect(saved.status).toBe(200);
      for(const status of ['active','inactive','left','banned','revoked']){
        Object.assign(row('MEMBER'),{role:'member',status:status==='revoked'?'active':status,metadata:{custom_role:status==='revoked'?'missing_role':'matrix_probe'}});
        await measure(recipe,'custom',role,status,U.MEMBER);
      }
    }
    row('MEMBER').metadata={};
  }
  fs.writeFileSync(process.env.IMAC_MATRIX_OUT,JSON.stringify(measurements,null,2)+'\n');
  expect(measurements.filter(m=>m.responses.some(r=>![200,403].includes(r.status)))).toEqual([]);
},30000);
