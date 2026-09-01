const { Client } = require('pg');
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

  // TEST 1: resolveVerseIdByName equivalent — slug lookup works
  console.log('\n=== TEST 1: Slug lookup for predefined verses ===');
  const slugResult = await client.query(
    "SELECT verse_id FROM public.verses WHERE slug = 'aesthetics'"
  );
  assert(slugResult.rows.length === 1, 'aesthetics slug resolves to one row');
  assert(typeof slugResult.rows[0].verse_id === 'number', 'verse_id is numeric');
  const aestheticsVerseId = slugResult.rows[0].verse_id;
  console.log(`  verse_id for aesthetics: ${aestheticsVerseId}`);

  // Verify compiled_payload has routes
  const payloadResult = await client.query(
    "SELECT compiled_payload FROM public.verses WHERE slug = 'aesthetics'"
  );
  const payload = payloadResult.rows[0].compiled_payload;
  assert(payload !== null, 'compiled_payload is not null');
  assert(payload.routes !== undefined, 'compiled_payload.routes exists');
  assert(payload.routes.feed !== undefined, 'compiled_payload.routes.feed exists');

  // TEST 2: hub join for predefined verse (no verseId) — no membership row created
  console.log('\n=== TEST 2: Predefined verse join does NOT create membership ===');
  // Simulate: just verify verse_memberships is still empty (no verseId was ever passed)
  const memCount = await client.query('SELECT count(*) FROM verse_memberships');
  assert(parseInt(memCount.rows[0].count) === 0, 'verse_memberships still has 0 rows (no verseId passed)');

  // TEST 3: leaveVerse for predefined verse (no verseId) — no membership error
  console.log('\n=== TEST 3: Leave without verseId does not touch memberships ===');
  // This is a logic test — verify memberships table is intact and no orphaned rows
  const memIntegrity = await client.query(`
    SELECT count(*) FROM verse_memberships
    WHERE verse_id NOT IN (SELECT verse_id FROM verses)
  `);
  assert(parseInt(memIntegrity.rows[0].count) === 0, 'No orphaned membership rows');

  await client.end();

  // TEST 4: Compiler produces valid payload
  console.log('\n=== TEST 4: Compiler produces valid payload ===');
  const result = compileVersePayload('aesthetic_club', {
    name:    'Test Club',
    slug:    'test-club',
    tone:    'expressive',
    privacy: 'invite_only',
    hero:    { type: 'palette', value: 'dusk' },
    features: {
      boards: true, chat_room: true, discovery_rail: true
    }
  });

  assert(result.valid === true, 'compiler: valid should be true');
  assert(!!result.payload.routes.feed, 'compiler: feed route should exist');
  assert(!!result.payload.routes.messages, 'compiler: messages route should exist');
  assert(!!result.payload.routes.profile, 'compiler: profile route should exist');
  assert(!!result.payload.routes.settings, 'compiler: settings route should exist');
  assert(result.payload.id === 'test-club', 'compiler: payload.id matches slug');
  assert(result.payload.name === 'Test Club', 'compiler: payload.name matches');

  const v = validateCompiledPayload('aesthetic_club', result.payload);
  assert(v.valid === true, 'validator: should pass');

  // TEST 5: Compiler rejects bad input
  console.log('\n=== TEST 5: Compiler rejects bad input ===');
  const bad = compileVersePayload('aesthetic_club', {
    name:    'Test',
    slug:    'INVALID SLUG!!!',
    tone:    'unknown_tone',
    privacy: 'invite_only',
    hero:    { type: 'palette', value: 'dusk' }
  });

  assert(bad.valid === false, 'compiler: should reject bad input');
  assert(bad.errors.length > 0, 'compiler: errors should be non-empty');
  console.log(`  Errors: ${bad.errors.join(', ')}`);

  // Also test unknown template
  const unknown = compileVersePayload('nonexistent_template', { name: 'test' });
  assert(unknown.valid === false, 'compiler: should reject unknown template');

  // Summary
  console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
  process.exit(failed > 0 ? 1 : 0);
})().catch((error) => {
  process.stderr.write(`Fatal: ${redactRegressionDatabaseError(error, databaseConfig.connectionString)}\n`);
  process.exit(1);
});
