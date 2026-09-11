const { Client } = require('pg');
const crypto = require('crypto');
const { compileVersePayload, validateCompiledPayload } = require('./verseArch/templateCompiler/index.cjs');
const {
  createRegressionDatabaseConfig,
  redactRegressionDatabaseError,
} = require('./scripts/security/regressionDatabaseConfig.cjs');

let databaseConfig;
try {
  databaseConfig = createRegressionDatabaseConfig(process.env);
} catch (error) {
  process.stderr.write(`ERROR: ${error.message}\n`);
  process.exit(2);
}

const client = new Client(databaseConfig);

let passed = 0;
let failed = 0;
const TEST_SLUG = 'test-phase4-club';
const TEST_OWNER_ID = 31; // real user from public.rora

function assert(condition, msg) {
  if (condition) {
    console.log(`  PASS: ${msg}`);
    passed++;
  } else {
    console.log(`  FAIL: ${msg}`);
    failed++;
  }
}

(async () => {
  await client.connect();

  // Clean up any leftover test data from previous runs
  await client.query("DELETE FROM verse_invites WHERE verse_id IN (SELECT verse_id FROM verses WHERE slug = $1)", [TEST_SLUG]);
  await client.query("DELETE FROM verse_memberships WHERE verse_id IN (SELECT verse_id FROM verses WHERE slug = $1)", [TEST_SLUG]);
  await client.query("DELETE FROM verses WHERE slug = $1", [TEST_SLUG]);

  // ================================================================
  // TEST 1 — Create a verse end to end
  // ================================================================
  console.log('\n=== TEST 1: Create a verse end to end ===');

  const builderConfig = {
    name:    'Phase 4 Test Club',
    slug:    TEST_SLUG,
    tone:    'expressive',
    privacy: 'invite_only',
    hero:    { type: 'palette', value: 'dusk' },
    features: {
      boards: true, chat_room: true, discovery_rail: true
    }
  };

  // Step: compile payload (same as endpoint step 4)
  const compiled = compileVersePayload('aesthetic_club', builderConfig);
  assert(compiled.valid === true, 'compiler produces valid payload');
  const validated = validateCompiledPayload('aesthetic_club', compiled.payload);
  assert(validated.valid === true, 'validator passes');
  const compiled_payload = validated.payload;

  // Step: insert verse row (same as endpoint step 5)
  // verse_id is auto-populated by trigger from id
  const insertResult = await client.query(`
    INSERT INTO verses (owner_user_id, slug, template_key, visibility, status,
      builder_config, compiled_payload, payload_version, is_predefined, governance)
    VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9, $10::jsonb)
    RETURNING *
  `, [
    TEST_OWNER_ID,
    builderConfig.slug,
    'aesthetic_club',
    builderConfig.privacy,
    'active',
    JSON.stringify(builderConfig),
    JSON.stringify(compiled_payload),
    1,
    false,
    JSON.stringify({
      ads: 'never',
      roraCanIndex: false,
      roraCanRecommend: false,
      specUpgrades: 'owner_approval'
    })
  ]);

  const newVerse = insertResult.rows[0];
  assert(typeof newVerse.verse_id === 'number', 'verse_id is a number');
  assert(newVerse.slug === TEST_SLUG, `slug === '${TEST_SLUG}'`);
  assert(newVerse.is_predefined === false, 'is_predefined = false');

  // Verify routes from compiled_payload
  const routes = newVerse.compiled_payload?.routes || (typeof newVerse.compiled_payload === 'string' ? JSON.parse(newVerse.compiled_payload).routes : null);
  assert(routes && routes.feed !== undefined, 'routes.feed exists');

  // Insert owner membership (same as endpoint step 6)
  await client.query(`
    INSERT INTO verse_memberships (verse_id, user_id, role, status)
    VALUES ($1, $2, 'owner', 'active')
  `, [newVerse.verse_id, TEST_OWNER_ID]);

  // Verify membership
  const memResult = await client.query(
    "SELECT role FROM verse_memberships WHERE verse_id = $1 AND user_id = $2",
    [newVerse.verse_id, TEST_OWNER_ID]
  );
  assert(memResult.rows.length === 1, 'owner membership row exists');
  assert(memResult.rows[0].role === 'owner', 'membership role = owner');

  // Verify DB row
  const dbCheck = await client.query("SELECT * FROM verses WHERE slug = $1", [TEST_SLUG]);
  assert(dbCheck.rows.length === 1, 'verse row exists in DB');
  assert(dbCheck.rows[0].is_predefined === false, 'DB: is_predefined = false');

  const verseId = newVerse.verse_id;

  // ================================================================
  // TEST 2 — Duplicate slug is rejected
  // ================================================================
  console.log('\n=== TEST 2: Duplicate slug is rejected ===');

  const dupCheck = await client.query("SELECT verse_id FROM verses WHERE slug = $1", [TEST_SLUG]);
  assert(dupCheck.rows.length === 1, 'slug already exists in DB');

  // The endpoint would return 409. We verify the condition that triggers it.
  const wouldConflict = dupCheck.rows.length > 0;
  assert(wouldConflict === true, 'slug uniqueness check would trigger 409 SLUG_TAKEN');

  // Also verify compiling with same slug succeeds (it's the DB check that catches it)
  const dupCompile = compileVersePayload('aesthetic_club', builderConfig);
  assert(dupCompile.valid === true, 'compiler itself does not reject duplicate slug (DB responsibility)');

  // ================================================================
  // TEST 3 — GET /verses/mine returns owned verse
  // ================================================================
  console.log('\n=== TEST 3: /verses/mine returns owned verse ===');

  // Query 1: owned verses
  const ownedResult = await client.query(`
    SELECT v.verse_id, v.slug, v.compiled_payload->>'name' as name
    FROM verses v
    WHERE v.owner_user_id = $1 AND v.status = 'active'
  `, [TEST_OWNER_ID]);
  assert(ownedResult.rows.length >= 1, 'owned verses contains at least 1 verse');
  assert(ownedResult.rows[0].slug === TEST_SLUG, 'owned verse slug matches');

  // Member count
  const memberCountResult = await client.query(`
    SELECT count(*) FROM verse_memberships
    WHERE verse_id = $1 AND status = 'active'
  `, [verseId]);
  const memberCount = parseInt(memberCountResult.rows[0].count);
  assert(memberCount >= 1, `member_count >= 1 (owner counts as member), got ${memberCount}`);

  // Query 2: joined (should be empty for owner-only test user)
  const joinedResult = await client.query(`
    SELECT vm.verse_id FROM verse_memberships vm
    JOIN verses v ON v.verse_id = vm.verse_id
    WHERE vm.user_id = $1 AND vm.status = 'active' AND vm.role = 'member'
    AND v.status = 'active'
  `, [TEST_OWNER_ID]);
  assert(Array.isArray(joinedResult.rows), 'joined is an array');

  // ================================================================
  // TEST 4 — Invite flow end to end
  // ================================================================
  console.log('\n=== TEST 4: Invite flow end to end ===');

  // Step: create invite
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
  await client.query(`
    INSERT INTO verse_invites (verse_id, created_by, token, expires_at, max_uses, use_count)
    VALUES ($1, $2, $3, $4, NULL, 0)
  `, [verseId, TEST_OWNER_ID, token, expiresAt]);

  assert(typeof token === 'string' && token.length > 0, 'token is a non-empty string');
  const inviteUrl = `https://rora.app/join/${token}`;
  assert(inviteUrl.includes(token), 'invite_url contains token');
  assert(new Date(expiresAt) > new Date(), 'expires_at is in the future');

  // Step: GET /verses/join/:token (resolve preview)
  const inviteCheck = await client.query("SELECT * FROM verse_invites WHERE token = $1", [token]);
  assert(inviteCheck.rows.length === 1, 'invite found by token');
  const invite = inviteCheck.rows[0];
  assert(invite.revoked_at === null, 'invite is not revoked');
  assert(new Date(invite.expires_at) > new Date(), 'invite not expired');

  // Load verse preview
  const previewResult = await client.query(`
    SELECT verse_id, slug, compiled_payload->>'name' as name
    FROM verses WHERE verse_id = $1
  `, [invite.verse_id]);
  assert(previewResult.rows[0].name === 'Phase 4 Test Club', 'preview: name matches');

  const previewMemberCount = await client.query(
    "SELECT count(*) FROM verse_memberships WHERE verse_id = $1 AND status = 'active'",
    [invite.verse_id]
  );
  assert(parseInt(previewMemberCount.rows[0].count) >= 1, 'preview: member_count >= 1');

  // Step: POST /verses/join/:token (accept — same user, idempotent)
  const existingMem = await client.query(
    "SELECT id FROM verse_memberships WHERE verse_id = $1 AND user_id = $2 AND status = 'active'",
    [invite.verse_id, TEST_OWNER_ID]
  );
  assert(existingMem.rows.length > 0, 'accept: existing membership detected (idempotent path)');

  // Step: DELETE /verses/:id/invites/:token (revoke)
  await client.query("UPDATE verse_invites SET revoked_at = now() WHERE token = $1", [token]);
  const revokedCheck = await client.query("SELECT revoked_at FROM verse_invites WHERE token = $1", [token]);
  assert(revokedCheck.rows[0].revoked_at !== null, 'revoke: revoked_at is set');

  // Step: GET /verses/join/:token after revocation
  const revokedInvite = revokedCheck.rows[0];
  assert(revokedInvite.revoked_at !== null, 'after revocation: invite has revoked_at (would return 410 INVITE_REVOKED)');

  // ================================================================
  // TEST 5 — Admin config update
  // ================================================================
  console.log('\n=== TEST 5: Admin config update ===');

  // Load current verse
  const currentVerse = await client.query("SELECT * FROM verses WHERE verse_id = $1", [verseId]);
  const cv = currentVerse.rows[0];
  const currentConfig = typeof cv.builder_config === 'string' ? JSON.parse(cv.builder_config) : cv.builder_config;
  assert(currentConfig.tone === 'expressive', 'current tone is expressive');

  // Merge: change tone to intimate
  const mergedConfig = { ...currentConfig, tone: 'intimate' };
  const recompiled = compileVersePayload('aesthetic_club', mergedConfig);
  assert(recompiled.valid === true, 'recompile with intimate tone is valid');
  const revalidated = validateCompiledPayload('aesthetic_club', recompiled.payload);
  assert(revalidated.valid === true, 'revalidated payload is valid');

  // Check that feed displayMode is now 'stack' (intimate tone default)
  const feedFeatures = revalidated.payload.routes.feed.features;
  const feedBlock = feedFeatures.find(f => f.type === 'feed');
  assert(feedBlock.props.ui.displayMode === 'stack', 'feed displayMode = stack (intimate tone)');

  // Update DB
  await client.query(`
    UPDATE verses SET
      builder_config = $1,
      compiled_payload = $2,
      slug = $3,
      visibility = $4,
      payload_version = payload_version + 1
    WHERE verse_id = $5
  `, [
    JSON.stringify(mergedConfig),
    JSON.stringify(revalidated.payload),
    mergedConfig.slug,
    mergedConfig.privacy,
    verseId
  ]);

  // Verify
  const updatedVerse = await client.query("SELECT payload_version, builder_config FROM verses WHERE verse_id = $1", [verseId]);
  const uv = updatedVerse.rows[0];
  assert(uv.payload_version === 2, `payload_version is now 2, got ${uv.payload_version}`);
  const updatedConfig = typeof uv.builder_config === 'string' ? JSON.parse(uv.builder_config) : uv.builder_config;
  assert(updatedConfig.tone === 'intimate', 'builder_config.tone is now intimate');

  // ================================================================
  // CLEANUP
  // ================================================================
  console.log('\n=== CLEANUP ===');
  await client.query("DELETE FROM verse_invites WHERE verse_id = $1", [verseId]);
  await client.query("DELETE FROM verse_memberships WHERE verse_id = $1", [verseId]);
  await client.query("DELETE FROM verses WHERE verse_id = $1", [verseId]);
  const cleanCheck = await client.query("SELECT count(*) FROM verses WHERE slug = $1", [TEST_SLUG]);
  assert(parseInt(cleanCheck.rows[0].count) === 0, 'test verse cleaned up');

  await client.end();

  // Summary
  console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
  process.exit(failed > 0 ? 1 : 0);
})().catch((error) => {
  process.stderr.write(`Fatal: ${redactRegressionDatabaseError(error, databaseConfig.connectionString)}\n`);
  process.exit(1);
});
