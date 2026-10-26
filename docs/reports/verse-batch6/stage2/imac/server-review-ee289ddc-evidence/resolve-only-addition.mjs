// Real owner PUT /roles, then real report HTTP routes. No direct authority seed.
test('IMAC resolve-only role keeps the pre-existing report decision boundary',async()=>{
  const roles=ROLES.map(role=>role.id==='helper'?{...role,capabilities:['verse.moderation.resolve']}:role);
  const saved=await request(app).put(`/verses/${VERSE}/roles`).set(as(U.OWNER)).send({roles});
  expect(saved.status).toBe(200);
  expect(saved.body.roles.find(role=>role.id==='helper').capabilities).toEqual(['verse.moderation.resolve']);
  const read=await request(app).get(`/verses/${VERSE}/moderation/reports/1`).set(as(U.HELPER));
  const before=structuredClone(reportRow(1));const writes=reportWrites().length;
  const decision=await decide(U.HELPER,1,{status:'resolved'});
  if(process.env.IMAC_AUTHORITY_OUT){const{writeFileSync}=await import('node:fs');writeFileSync(process.env.IMAC_AUTHORITY_OUT,JSON.stringify({roleSaved:saved.status,capabilities:saved.body.roles.find(role=>role.id==='helper').capabilities,queueRead:read.status,decisionStatus:decision.status,refusalCode:decision.body.code??null,reportChanged:JSON.stringify(reportRow(1))!==JSON.stringify(before),newReportWrites:reportWrites().length-writes},null,2));}
  expect.soft(read.status).toBe(403);
  expect.soft(decision.status).toBe(403);
  expect.soft(reportRow(1)).toEqual(before);
  expect.soft(reportWrites().length).toBe(writes);
});
