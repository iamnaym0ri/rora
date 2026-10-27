// Append to the exact d3a9cf4a governance harness. Real HTTP handlers/services,
// synthetic rows only. Pause the first history INSERT before it returns a DB
// failure, so an overlapping request runs through the actual code path.
const deltaMeasurements = [];
afterEach(async () => {
  if (process.env.IMAC_DELTA_OUT) {
    const { writeFileSync } = await import('node:fs');
    writeFileSync(process.env.IMAC_DELTA_OUT, JSON.stringify(deltaMeasurements, null, 2));
  }
});
function pauseFirstActionFailure() {
  let reached, resume;
  const seen = new Promise(r => { reached = r; });
  const release = new Promise(r => { resume = r; });
  const originalFrom = mocks.memory.client.from;
  let armed = true;
  mocks.memory.client.from = table => {
    const q = originalFrom(table);
    if (table !== 'verse_moderation_actions') return q;
    let inserting = false;
    const insert = q.insert;
    q.insert = (...args) => { inserting = true; return insert(...args); };
    const single = q.maybeSingle;
    q.maybeSingle = async () => {
      if (inserting && armed) {
        armed = false; reached(); await release;
        return { data: null, error: { code: '08006', message: 'isolated history write unavailable' } };
      }
      return single();
    };
    return q;
  };
  return { seen, resume, restore: () => { mocks.memory.client.from = originalFrom; } };
}

test('IMAC DELTA a failed note compensation cannot erase a later successful note', async () => {
  expect((await decide(U.MOD, 1, { status: 'resolved', resolution_note: 'original' })).status).toBe(200);
  const gate = pauseFirstActionFailure();
  const failing = decide(U.MOD, 1, { resolution_note: 'first edit' }).then(r => r);
  await gate.seen;
  let winner, snapshot;
  try {
    winner = await decide(U.OWNER, 1, { resolution_note: 'committed second edit' });
    snapshot = structuredClone(reportRow(1));
  } finally { gate.resume(); }
  const failed = await failing; gate.restore();
  deltaMeasurements.push({ case: 'note-compensation', winnerStatus: winner.status, failedStatus: failed.status,
    committedNote: snapshot.resolution_note, finalNote: reportRow(1).resolution_note,
    actions: mocks.memory.tables.verse_moderation_actions.filter(r => r.report_id === 1).map(r => ({action:r.action,note:r.note})) });
  expect(winner.status).toBe(200); expect(failed.status).toBe(500);
  expect(reportRow(1)).toEqual(snapshot);
});

test('IMAC DELTA a replay may not confirm a decision that the pending first request later rolls back', async () => {
  const gate = pauseFirstActionFailure();
  const pending = decide(U.MOD, 1, { status: 'resolved' }).then(r => r);
  await gate.seen;
  let duplicate;
  try { duplicate = await decide(U.MOD, 1, { status: 'resolved' }); }
  finally { gate.resume(); }
  const first = await pending; gate.restore();
  deltaMeasurements.push({ case:'replay-before-history-failure', firstStatus:first.status,
    duplicateStatus:duplicate.status,replayed:duplicate.body.replayed,
    returnedStatus:duplicate.body.report?.status,finalStatus:reportRow(1).status,
    historyRows:mocks.memory.tables.verse_moderation_actions.filter(r=>r.report_id===1).length });
  expect(first.status).toBe(500);
  expect(duplicate.status === 200 && duplicate.body.replayed === true && reportRow(1).status !== duplicate.body.report.status).toBe(false);
});

const grantPath = `/verses/${VERSE}/channels/31/grants/9000`;
app.get('/verses/:id/channels/:channelId/grants/:userId', (await import('../middlewares/requireAuth.js')).default, verseService.readVerseChannelGrantHandler);
test.each(['active','revoked','none'])('IMAC DELTA exact grant HTTP read returns %s with authority preserved', async state => {
  mocks.memory.tables.verse_chat_channel_grants = state === 'none' ? [] : [{id:1,verse_id:VERSE,channel_id:31,user_id:9000,status:state}];
  expect((await request(app).get(grantPath).set(as(U.OWNER))).body.grant.status).toBe(state);
  expect((await request(app).get(grantPath).set(as(U.MOD))).status).toBe(403);
  expect((await request(app).get(grantPath).set(as(U.MEMBER))).status).toBe(403);
  expect(mocks.memory.writes).toEqual([]);
});
test.each(['08006','PGRST205','42P01'])('IMAC DELTA failed exact grant read %s stays unavailable, never none', async code => {
  mocks.memory.tables.verse_chat_channel_grants = [{id:1,verse_id:VERSE,channel_id:31,user_id:9000,status:'active'}];
  mocks.failures['verse_chat_channel_grants:select'] = {code,message: code==='PGRST205' ? "Could not find the table public.verse_chat_channel_grants in the schema cache" : 'isolated read unavailable'};
  const res = await request(app).get(grantPath).set(as(U.OWNER));
  deltaMeasurements.push({case:`grant-error-${code}`,status:res.status,body:res.body});
  expect(res.status).toBe(503);expect(res.body.code).toBe('CHANNEL_GRANT_READ_FAILED');
  expect(mocks.memory.writes).toEqual([]);
});
