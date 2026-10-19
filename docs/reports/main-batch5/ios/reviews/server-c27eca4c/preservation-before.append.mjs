  await check('REVIEW: preservation accepts an object already claimed for byte deletion', async () => {
    await db.query(`INSERT INTO rora_posts VALUES (503, 70, 'isolated removal-race fixture', NULL, NULL);
      INSERT INTO owned_media_objects(bucket, object_key, owner_user_id) VALUES ('rora-media','posts/70/race.jpg',70);
      INSERT INTO media_storage_references VALUES ('rora-media','posts/70/race.jpg','rora_posts','503',70,NULL,true);
      INSERT INTO content_reports VALUES ('00000000-0000-4000-8000-000000000c03','post','503','csam','open');
      INSERT INTO account_deletion_requests VALUES (1,70,'00000000-0000-4000-8000-000000000d01','purging',now()-interval '1 day')`);
    const claimed = (await one(`SELECT begin_media_storage_removal_v1('rora-media','posts/70/race.jpg','account','1','00000000-0000-4000-8000-000000000d01') r`)).r;
    assert.equal(claimed, 'removing');
    const raceCase = (await one(`SELECT open_child_safety_case_v1('${ADMIN}','post','503','isolated-race') r`)).r;
    const until = (await one(`SELECT preserve_child_safety_report_subject_v1($1,'${ADMIN}','00000000-0000-4000-8000-000000000c03') u`, [raceCase])).u;
    assert.ok(until);
    const row = await one(`SELECT snapshot FROM child_safety_preservations WHERE case_reference=$1`, [raceCase]);
    assert.equal(row.snapshot.media[0].fence_state, 'removing');
    assert.ok(row.snapshot.media[0].deleted_at);
    process.stdout.write('REPRO: removal committed its fence first; preservation still succeeds for one year with fence_state=removing. Storage deletion is already authorized.\n');
    // Only these disposable fixture rows are removed, preserving original proof controls.
    await db.query(`DELETE FROM child_safety_preserved_media WHERE case_reference=$1`, [raceCase]);
    await db.query(`DELETE FROM child_safety_preservations WHERE case_reference=$1`, [raceCase]);
    await db.query(`DELETE FROM owned_media_objects WHERE object_key='posts/70/race.jpg'`);
  });
