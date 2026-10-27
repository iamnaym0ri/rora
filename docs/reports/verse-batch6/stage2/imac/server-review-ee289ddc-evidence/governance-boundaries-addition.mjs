// Append to the exact supplied governance harness. Synthetic rows only.
// Delay the first report SELECT after it has returned, then commit the rival
// request before releasing it. Models, HTTP validation and service stay real.
async function imacPauseReportRead() {
  let reached, resume;
  const seen = new Promise(resolve => { reached = resolve; });
  const release = new Promise(resolve => { resume = resolve; });
  const originalFrom = mocks.memory.client.from;
  let armed = true;
  mocks.memory.client.from = (table) => {
    const q = originalFrom(table);
    if (table !== 'verse_moderation_reports') return q;
    let writing = false;
    for (const verb of ['update', 'insert', 'delete', 'upsert']) {
      const original = q[verb]; q[verb] = (...args) => { writing = true; return original(...args); };
    }
    const read = q.maybeSingle;
    q.maybeSingle = async () => {
      const result = await read();
      if (!writing && armed && result.data?.id === 1) {
        armed = false;
        const snapshot = structuredClone(result);
        reached(); await release;
        return snapshot;
      }
      return result;
    };
    return q;
  };
  return { seen, resume, restore: () => { mocks.memory.client.from = originalFrom; } };
}
const imacEvidence = [];
afterEach(async () => {
  if (process.env.IMAC_PROBE_OUT) {
    const { writeFileSync } = await import('node:fs');
    writeFileSync(process.env.IMAC_PROBE_OUT, JSON.stringify(imacEvidence, null, 2));
  }
});

test.each(['resolved','dismissed'])('IMAC delayed %s decision cannot overwrite an already committed resolution', async pendingStatus => {
  const gate = await imacPauseReportRead();
  const pending = decide(U.MOD, 1, { status: pendingStatus }).then(res => res);
  await gate.seen;
  let committed, snapshot, actions;
  try {
    committed = await decide(U.OWNER, 1, { status: 'resolved' });
    snapshot = structuredClone(reportRow(1));
    actions = mocks.memory.tables.verse_moderation_actions.filter(r => r.report_id === 1).length;
  } finally { gate.resume(); }
  const late = await pending; gate.restore();
  const after = structuredClone(reportRow(1));
  const afterActions = mocks.memory.tables.verse_moderation_actions.filter(r => r.report_id === 1).length;
  imacEvidence.push({ case: `delayed-${pendingStatus}`, committedStatus: committed.status, lateStatus: late.status,
    replayed: late.body.replayed ?? false, expected: { status:snapshot.status, resolved_by:snapshot.resolved_by, actionCount:actions },
    observed:{status:after.status,resolved_by:after.resolved_by,actionCount:afterActions}, unchanged:JSON.stringify(after)===JSON.stringify(snapshot) });
  expect.soft(committed.status).toBe(200);
  expect.soft(after).toEqual(snapshot);
  expect.soft(afterActions).toBe(actions);
});

test('IMAC a resolve-only role has exactly the new declared decision authority, no queue-read grant', async () => {
  mocks.memory.tables.verses[0].governance.roles[0].capabilities=['verse.moderation.resolve'];
  expect((await request(app).get(`/verses/${VERSE}/moderation/reports`).set(as(U.HELPER))).status).toBe(403);
  expect((await decide(U.HELPER, 1, {status:'reviewing'})).status).toBe(200);
});
test.each(['revoked','left'])('IMAC %s custom moderator cannot use either queue or decision',async state=>{
  if(state==='revoked')mocks.memory.tables.verses[0].governance.roles=[];
  else row('HELPER').status='left';
  const before=structuredClone(reportRow(1));
  expect((await request(app).get(`/verses/${VERSE}/moderation/reports`).set(as(U.HELPER))).status).toBe(403);
  expect((await decide(U.HELPER,1,{status:'resolved'})).status).toBe(403);
  expect(reportRow(1)).toEqual(before);expect(reportWrites()).toEqual([]);
});
test('IMAC changing only a resolved note keeps the original deciding actor and transition history',async()=>{
  await decide(U.MOD,1,{status:'resolved',resolution_note:'first'});
  const prior=structuredClone(reportRow(1));
  const note=await decide(U.OWNER,1,{status:'resolved',resolution_note:'corrected'});
  expect(note.status).toBe(200);
  expect(reportRow(1)).toMatchObject({status:'resolved',resolved_by:prior.resolved_by,resolved_at:prior.resolved_at,resolution_note:'corrected'});
  expect(mocks.memory.tables.verse_moderation_actions.filter(r=>r.report_id===1).map(r=>r.action)).toEqual(['resolved','note_added']);
  const before=mocks.memory.writes.length;
  expect((await decide(U.OWNER,1,{status:'resolved',resolution_note:'corrected'})).body.replayed).toBe(true);
  expect(mocks.memory.writes.length).toBe(before);
});
test('IMAC member history filters before paging even behind more than 100 unrelated events',async()=>{
  mocks.memory.tables.verse_audit_events=Array.from({length:140},(_,i)=>({id:i+10,verse_id:VERSE,event_type:'member.note',metadata:{target_subaccount_id:SUB.CURATOR}}));
  mocks.memory.tables.verse_audit_events.push({id:1,verse_id:VERSE,event_type:'member.note',metadata:{target_subaccount_id:SUB.MEMBER,note:'older fixture'}});
  const history=await request(app).get(`/verses/${VERSE}/audit/events?subaccount_id=${SUB.MEMBER}&limit=100`).set(as(U.OWNER));
  expect(history.status).toBe(200);expect(history.body.events.map(e=>e.id)).toEqual([1]);expect(history.body.complete).toBe(true);
});
test('IMAC resource replay does not falsely promise a no-write result for the held target',async()=>{
  const id='00000000-0000-4000-8000-000000000001';
  mocks.memory.tables.verse_resources.push({id,verse_id:VERSE,resource_type:'text',title:'Held fixture',status:'active',visibility:'members',moderation_status:'removed',metadata:{mediaAdmission:{state:'pending',since:'2026-10-24T00:00:00Z'}}});
  const body={status:'resolved',resolution_action:'remove_target'};
  const first=await decide(U.MOD,7,body);expect(first.status).toBe(200);expect(first.body.resourceModeration?.ok).toBe(true);
  const before=mocks.memory.writes.length;
  const again=await decide(U.MOD,7,body);
  const writes=mocks.memory.writes.slice(before);
  imacEvidence.push({case:'held-target-replay',status:again.status,replayed:again.body.replayed,resourceChanged:again.body.resourceModeration?.changed,writeTables:writes.map(w=>w.table)});
  expect.soft(again.body.replayed).toBe(true);
  expect.soft(writes).toEqual([]);
});
