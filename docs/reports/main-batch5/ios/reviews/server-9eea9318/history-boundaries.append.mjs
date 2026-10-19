// Same fixture rows as iMac #367; expectations now require the safe outcome.
describe('REVIEW: R6 history boundaries from #367', () => {
  test.each(['mod','admin'])('REVIEW: %s finds the older open CSAM report beyond 500 resolved rows', async (tier) => {
    h.tier=tier;
    for(let i=0;i<500;i++) h.store.tables.content_reports.push({
      ...report(SPAM),id:`c5c5c5c5-0000-4000-8000-${String(1000+i).padStart(12,'0')}`,
      status:'resolved_no_action',created_at:'2026-10-14T00:00:00Z',
    });
    const response=await remove(SPAM);
    if(tier==='mod') {
      expect(response.status).toBe(403); expect(response.body.code).toBe('child_safety_restricted');
      expect(state().visibility_state).toBe('visible');
      expect(report(CSAM).status).toBe('open'); expect(report(SPAM).status).toBe('open');
      expect(h.calls).toEqual([]);
    } else {
      expect(response.status).toBe(200); expect(state().visibility_state).toBe('removed');
      expect(h.calls.slice(0,3)).toEqual([['audit','authorized'],['open_case',`content-report:${CSAM}`],['preserve',CASE,CSAM]]);
      expect(report(CSAM).status).toBe('resolved_action'); expect(report(SPAM).status).toBe('resolved_action');
    }
    process.stdout.write(`PASS original R6 ${tier} history fixture: old open CSAM report controls the workflow\n`);
  });
  test('REVIEW: an open case after 20 closed cases refuses ordinary removal', async () => {
    h.tier='mod';
    h.store.tables.content_reports=h.store.tables.content_reports.filter(row=>row.id===SPAM);
    h.store.tables.child_safety_cases=Array.from({length:20},(_,i)=>({
      case_reference:`RORA-0f0f0f0f-0000-4000-8000-${String(i+100).padStart(12,'0')}`,
      subject_type:'post',subject_id:'1950',state:'closed_no_escalation',
    }));
    h.store.tables.child_safety_cases.push({case_reference:CASE,subject_type:'post',subject_id:'1950',state:'assessing'});
    const response=await remove(SPAM);
    expect(response.status).toBe(403); expect(response.body.code).toBe('child_safety_restricted');
    h.tier='admin';
    const higher=await remove(SPAM);
    expect(higher.status).toBe(409); expect(higher.body.code).toBe('child_safety_workflow_required');
    expect(state().visibility_state).toBe('visible'); expect(report(SPAM).status).toBe('open'); expect(h.calls).toEqual([]);
    expect(h.store.tables.child_safety_cases.find(c=>c.case_reference===CASE).state).toBe('assessing');
    process.stdout.write('PASS original R6 case history fixture: mod refused; admin directed to case, no effect\n');
  });
});
