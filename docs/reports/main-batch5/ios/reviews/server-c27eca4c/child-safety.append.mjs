
describe('REVIEW: another reason on a child-safety subject', () => {
  test.each([['mod', false], ['admin', false], ['admin', true]])('REVIEW: %s (restricted state=%s) removes through Spam and closes the CSAM report without preservation', async (tier, restricted) => {
    h.tier = tier;
    if (restricted) {
      state().reason_codes = ['csam'];
      state().visibility_state = 'quarantined';
      h.store.tables.child_safety_cases.push({case_reference: CASE, subject_type:'post',subject_id:'1950',state:'open'});
    }
    const response = await remove(SPAM);
    expect(response.status).toBe(200);
    expect(state().visibility_state).toBe('removed');
    expect(report(CSAM).status).toBe('resolved_action');
    expect(h.calls.some((c) => c[0] === 'preserve')).toBe(false);
    if (!restricted) expect(h.store.tables.child_safety_cases).toEqual([]);
    process.stdout.write(`REPRO ${tier}, restricted=${restricted}: spam removal 200, CSAM resolved_action, no preservation\n`);
  });

  test('REVIEW: the 101st child-safety report has no list page', async () => {
    h.store.tables.content_reports = Array.from({length:101},(_,i)=>({...report(CSAM), id:`c5c5c5c5-0000-4000-8000-${String(i+1).padStart(12,'0')}`}));
    const first = await request(admin).get('/priv/reports?status=open&groupBy=reason&limit=100');
    const later = await request(admin).get('/priv/reports?status=open&groupBy=reason&limit=100&offset=100');
    expect(first.body.childSafetyCount).toBe(101);
    expect(first.body.childSafetyReports).toHaveLength(100);
    expect(first.body.reports).toEqual([]);
    expect(later.body.childSafetyCount).toBe(101);
    expect(later.body.childSafetyReports).toEqual([]);
    expect(later.body.reports).toEqual([]);
    process.stdout.write('REPRO: 101 open child-safety reports; first page returns 100, every offset>0 returns zero, ordinary list excludes all 101\n');
  });
});
