
test('REVIEW R2: stale remove succeeds after keep and returns a kept report for removed content', async () => {
  await request(user).post('/report').send(body);
  const own = h.store.tables.content_reports[0];
  const repository = await import('../moderationArch/moderation/repository.js');
  const realGetReport = repository.getReport;
  let release, signal;
  const gate = new Promise(resolve => { release = resolve; });
  const readStarted = new Promise(resolve => { signal = resolve; });
  let first = true;
  const spy = vi.spyOn(repository, 'getReport').mockImplementation(async (...args) => {
    const snapshot = await realGetReport(...args);
    if (first) { first = false; signal(); await gate; }
    return snapshot;
  });
  try {
    const removing = csrf(request(admin).post(`/priv/reports/${own.id}/decide`))
      .send({ decision: 'remove' }).then(r => r);
    await readStarted;
    const kept = await csrf(request(admin).post(`/priv/reports/${own.id}/decide`)).send({ decision: 'keep' });
    expect(kept.status).toBe(200);
    release();
    const removed = await removing;
    expect(removed.status).toBe(200);
    expect(removed.body).toMatchObject({ decision: 'remove', report: { status: 'resolved_no_action' }, resolvedReportIds: [] });
    expect(h.store.tables.moderation_subject_state[0].visibility_state).toBe('removed');
    expect(h.store.tables.content_reports[0].status).toBe('resolved_no_action');
  } finally { release(); spy.mockRestore(); }
});
