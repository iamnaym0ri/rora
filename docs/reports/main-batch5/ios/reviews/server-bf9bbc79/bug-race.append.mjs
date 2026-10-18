
test('REVIEW R1: two concurrent copies of one failure create two bug reports', async () => {
  const from = h.store.client.from.bind(h.store.client);
  let reads = 0;
  let release;
  const bothSnapshotsRead = new Promise(resolve => { release = resolve; });
  h.store.client.from = (table) => {
    const q = from(table);
    if (table !== 'bug_reports') return q;
    const then = q.then.bind(q);
    // findFailureReport uses await(builder). Inserts use single(), unchanged.
    q.then = async (resolve, reject) => {
      const snapshot = await then(value => value);
      if (++reads === 2) release();
      await bothSnapshotsRead;
      return Promise.resolve(snapshot).then(resolve, reject);
    };
    return q;
  };
  const responses = await Promise.all([
    request(app).post('/bug-report').send({ failure }),
    request(app).post('/bug-report').send({ failure }),
  ]);
  expect(responses.map(r => r.status)).toEqual([201, 201]);
  expect(new Set(responses.map(r => r.body.reportId)).size).toBe(2);
  expect(h.store.tables.bug_reports).toHaveLength(2);
  expect(h.store.tables.bug_report_events).toHaveLength(4);
});
