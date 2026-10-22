
describe('I6 independent recovery boundaries',()=>{
  test('resource report by-id hydrates the same first snapshot as queue without reporter identity',async()=>{
    Object.assign(mocks.memory.tables.verse_moderation_reports.find(r=>r.id===5),{target_type:'resource',status:'resolved',resolution_note:'kept decision'});
    mocks.memory.tables.verse_moderation_actions.push({id:2,report_id:5,action:'created',metadata:{resource_snapshot:{title:'first fixture snapshot'}}},{id:3,report_id:5,action:'created',metadata:{resource_snapshot:{title:'later'}}});
    const result=await get('/verses/41/moderation/reports/5');
    expect(result.status).toBe(200);expect(result.body.report.resource_snapshot).toEqual({title:'first fixture snapshot'});
    expect(result.body.report.resolution_note).toBe('kept decision');
    expect(result.body.report).not.toHaveProperty('reporter_user_id');expect(result.body.report).not.toHaveProperty('metadata');
    const queue=await get('/verses/41/moderation/reports?status=resolved');
    expect(queue.body.reports[0]).toEqual(result.body.report);
  });
  test('membership revoked before read denies the report before database access',async()=>{
    const {fetchActiveMembership}=await import('../verseArch/verseModel.js');
    fetchActiveMembership.mockResolvedValueOnce(null);
    const from=vi.spyOn(mocks.memory.client,'from');
    expect((await get('/verses/41/moderation/reports/5',MOD)).status).toBe(403);
    expect(from).not.toHaveBeenCalled();
  });
  test('missing Verse and unsafe report id have no report projection',async()=>{
    const absent=await get('/verses/99/moderation/reports/5');expect(absent.status).toBe(404);expect(absent.body).not.toHaveProperty('report');
    expect((await get('/verses/41/moderation/reports/9007199254740992')).status).toBe(400);
  });
});
