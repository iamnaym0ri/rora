// Verify the Aesthetic Verse feed fix end-to-end.
// Uses raw pg to fetch real test data + the substrate function to simulate the handler.

import pg from "pg";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchSelfVerseFeedPool, fetchSubAccountUserForRequest } from "../verseArch/shared/verseContentSubstrate.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

await client.connect();

function ok(label, n) { console.log(`  ${label.padEnd(60)} ${n} rows`); }
function bad(label, msg) { console.log(`  ${label.padEnd(60)} FAIL: ${msg}`); }

async function withRetry(fn, label, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      return await fn();
    } catch (err) {
      if (String(err.message).includes("fetch failed") && i < retries - 1) {
        await new Promise((r) => setTimeout(r, 800 * (i + 1)));
        continue;
      }
      throw err;
    }
  }
}

async function testForUser(userId, verseId, label) {
  try {
    const sub = await withRetry(
      () => fetchSubAccountUserForRequest({ userId, verseType: "aesthetics", verseId }),
      label
    );
    if (!sub) {
      bad(label, "no subaccount resolved (404 path)");
      return;
    }
    const posts = await withRetry(
      () => fetchSelfVerseFeedPool({ userId, viewerSubaccountId: sub.id, verseId }),
      label
    );
    ok(`${label} → subacc=${sub.id}`, (posts || []).length);
  } catch (err) {
    bad(label, err.message);
  }
}

console.log("\n=== Predefined Aesthetic Verse (verseId=1) ===\n");

const { rows: members } = await client.query(
  `SELECT user_id, subaccount_id FROM public.verse_memberships
   WHERE verse_id = 1 AND status = 'active' LIMIT 5`
);
console.log(`  ${members.length} active memberships for verse_id=1`);

for (const m of members) {
  await testForUser(m.user_id, 1, `user=${m.user_id} verseId=1`);
}

console.log("\n=== Self-verse (verseId=140) ===\n");

const { rows: selfMembers } = await client.query(
  `SELECT user_id, subaccount_id FROM public.verse_memberships
   WHERE verse_id = 140 AND status = 'active' LIMIT 3`
);
if (!selfMembers.length) {
  // Find a user who could test the self-verse path
  const { rows: anySelfSub } = await client.query(
    `SELECT id, user_id FROM public.verse_sub_accounts
     WHERE verse_id = 140 AND deactivated_at IS NULL LIMIT 3`
  );
  console.log(`  no active memberships for verse_id=140; raw subaccounts found: ${anySelfSub.length}`);
  for (const s of anySelfSub) {
    await testForUser(s.user_id, 140, `user=${s.user_id} verseId=140 (no membership)`);
  }
} else {
  for (const m of selfMembers) {
    await testForUser(m.user_id, 140, `user=${m.user_id} verseId=140`);
  }
}

console.log("\n=== Direct RPC sanity (template-scoped vs instance-scoped) ===\n");

// Predefined verse_id=1 → template-scoped → should return rows
const sampleUserSub = members[0];
if (sampleUserSub) {
  const { rows: r1 } = await client.query(
    `SELECT COUNT(*)::int n FROM public.all_verse_posts_with_users_and_likes($1, $2)`,
    [sampleUserSub.user_id, sampleUserSub.subaccount_id]
  );
  ok("legacy (template-scoped) RPC for sample user", r1[0].n);

  const { rows: r2 } = await client.query(
    `SELECT COUNT(*)::int n FROM public.all_verse_posts_with_users_and_likes_v2($1, $2, $3)`,
    [sampleUserSub.user_id, sampleUserSub.subaccount_id, null]
  );
  ok("v2 RPC with filter=NULL (template-scoped)", r2[0].n);

  const { rows: r3 } = await client.query(
    `SELECT COUNT(*)::int n FROM public.all_verse_posts_with_users_and_likes_v2($1, $2, $3)`,
    [sampleUserSub.user_id, sampleUserSub.subaccount_id, "1"]
  );
  ok("v2 RPC with filter='1' (would return 0 — the bug)", r3[0].n);
}

await client.end();
console.log("\nDone.\n");
process.exit(0);
