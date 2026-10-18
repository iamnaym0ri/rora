
describe('REVIEW: original R6 and R8 boundaries', () => {
  test.each([['mod', false], ['admin', false], ['admin', true]])('REVIEW: %s restricted=%s uses the safety workflow through Spam', async (tier, restricted) => {
    h.tier = tier;
    if (restricted) {
      state().reason_codes = ['csam']; state().visibility_state = 'quarantined';
      h.store.tables.child_safety_cases.push({case_reference:CASE,subject_type:'post',subject_id:'1950',state:'open'});
    }
    const response = await remove(SPAM);
    if (tier === 'mod') {
      expect(response.status).toBe(403); expect(report(CSAM).status).toBe('open'); expect(h.calls).toEqual([]);
    } else {
      expect(response.status).toBe(200); expect(state().visibility_state).toBe('removed');
      expect(h.calls).toContainEqual(['preserve',CASE,CSAM]); expect(report(CSAM).status).toBe('resolved_action');
    }
  });
  test('REVIEW: the original 101 reports are reachable through the independent pager', async () => {
    h.store.tables.content_reports = Array.from({length:101},(_,i)=>({...report(CSAM),id:`c5c5c5c5-0000-4000-8000-${String(i+1).padStart(12,'0')}`}));
    const first = await request(admin).get('/priv/reports?status=open&childSafetyLimit=100');
    const later = await request(admin).get('/priv/reports?status=open&childSafetyLimit=100&childSafetyOffset=100&offset=100');
    expect(first.body.childSafetyCount).toBe(101); expect(first.body.childSafetyReports).toHaveLength(100);
    expect(later.body.childSafetyReports).toHaveLength(1); expect(later.body.childSafetyPage.hasMore).toBe(false);
    expect(new Set([...first.body.childSafetyReports,...later.body.childSafetyReports].map(r=>r.id)).size).toBe(101);
  });
});

describe('REVIEW: R6 capped subject lookup', () => {
  test.each(['mod','admin'])('REVIEW: %s still removes without preservation when an open CSAM report falls outside the newest 500 rows', async (tier) => {
    h.tier=tier;
    for(let i=0;i<500;i++) h.store.tables.content_reports.push({
      ...report(SPAM),id:`c5c5c5c5-0000-4000-8000-${String(1000+i).padStart(12,'0')}`,
      status:'resolved_no_action',created_at:'2026-10-14T00:00:00Z',
    });
    const response=await remove(SPAM);
    expect(response.status).toBe(200); expect(state().visibility_state).toBe('removed');
    expect(h.calls.some(c=>c[0]==='preserve')).toBe(false); expect(report(CSAM).status).toBe('open');
    process.stdout.write(`REPRO R6 ${tier}: 500 newer resolved reports hide an open CSAM report from the workflow; removed without preservation\n`);
  });
  test('REVIEW: an open case after 20 closed cases is also missed by the new workflow', async () => {
    h.tier='mod';
    h.store.tables.content_reports=h.store.tables.content_reports.filter(row=>row.id===SPAM);
    h.store.tables.child_safety_cases=Array.from({length:20},(_,i)=>({
      case_reference:`RORA-0f0f0f0f-0000-4000-8000-${String(i+100).padStart(12,'0')}`,
      subject_type:'post',subject_id:'1950',state:'closed_no_escalation',
    }));
    h.store.tables.child_safety_cases.push({case_reference:CASE,subject_type:'post',subject_id:'1950',state:'assessing'});
    const response=await remove(SPAM);
    expect(response.status).toBe(200); expect(state().visibility_state).toBe('removed');
    expect(h.calls.some(c=>c[0]==='preserve')).toBe(false);
    expect(h.store.tables.child_safety_cases.find(c=>c.case_reference===CASE).state).toBe('assessing');
    process.stdout.write('REPRO R6: 20 closed cases mask the open case; mod removal succeeds without preservation\n');
  });
});
