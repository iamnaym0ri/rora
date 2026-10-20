// Independent R1 re-review: a lease's age does not prove the old operation stopped.
test('review: an old acceptance cannot join after takeover fails and cancellation succeeds', async () => {
  await as(REQUESTER).ask(INVITE_ONLY);
  let releaseOld;
  const entered = new Promise(resolve => { h.identityEntered=resolve; });
  h.identityGate = new Promise(resolve => { releaseOld=resolve; });
  const old = as(AUTHOR).act(requestCard().id,'approve').then(r=>r);
  await entered;
  const row=h.store.tables.verse_join_requests[0];
  const oldAttempt=row.metadata.acceptance.attempt;
  // Same clock-age simulation as the supplied takeover test; old operation remains paused.
  row.metadata.acceptance.startedAt=new Date(Date.now()-3*60_000).toISOString();
  h.identityGate=null;
  h.identityFails=true;
  const takeover=await as(AUTHOR).act(requestCard().id,'approve');
  const afterTakeover={status:row.status,card:requestCard().status};
  const cancel=await as(REQUESTER).cancel(INVITE_ONLY);
  h.identityFails=false;
  releaseOld();
  const late=await old;
  const memberships=h.store.tables.verse_memberships.filter(m=>m.user_id===REQUESTER);
  const notices=events({user_id:REQUESTER,event_type:'verse_join_accepted'});
  process.stdout.write(JSON.stringify({probe:'late_acceptance_after_takeover_cancel',takeover:takeover.status,
    afterTakeover,cancel:cancel.status,cancelBody:cancel.body,late:late.status,lateBody:late.body,
    requestStatus:row.status,cardStatus:requestCard().status,memberships:memberships.length,notices:notices.length})+'\n');
  expect(takeover.status).toBe(503);
  expect(cancel.status).toBe(200);
  expect(row.status).toBe('cancelled');
  expect.soft(memberships,'revoked acceptance must not create a membership after cancellation').toHaveLength(0);
  expect.soft(notices,'revoked acceptance must not publish acceptance').toHaveLength(0);
  expect.soft(late.body.resolved,'stale attempt cannot claim completion').not.toBe(true);
});
