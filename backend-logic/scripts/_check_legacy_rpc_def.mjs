// Inspect the legacy RPC definition + find all reads of rora_posts.verse_id
// to verify a verse_id='aesthetics' → verse_id='1' data update is safe.

import pg from "pg";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

await client.connect();

console.log("\n=== Legacy RPC source ===\n");
const { rows } = await client.query(
  `SELECT pg_get_functiondef(oid) AS def
   FROM pg_proc
   WHERE proname = 'all_verse_posts_with_users_and_likes'
     AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')`
);
console.log(rows[0]?.def || "(not found)");

console.log("\n=== rora_posts.verse_id distinct values + counts ===\n");
const { rows: dist } = await client.query(
  `SELECT verse_id, count(*)::int AS n
   FROM public.rora_posts
   GROUP BY verse_id
   ORDER BY n DESC`
);
for (const r of dist) console.log(`  ${String(r.verse_id ?? "<null>").padEnd(20)} ${r.n}`);

console.log("\n=== verses table rows ===\n");
const { rows: v } = await client.query(
  `SELECT id, verse_id, slug, template_key, is_predefined, status
   FROM public.verses
   ORDER BY id ASC
   LIMIT 30`
);
for (const r of v) {
  console.log(`  id=${r.id} verse_id=${r.verse_id} slug=${r.slug} template=${r.template_key} predefined=${r.is_predefined} status=${r.status}`);
}

console.log("\n=== other functions that reference rora_posts.verse_id ===\n");
const { rows: funcs } = await client.query(
  `SELECT proname
   FROM pg_proc
   WHERE pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
     AND pg_get_functiondef(oid) ILIKE '%rora_posts.verse_id%' || ''
     AND pg_get_functiondef(oid) ILIKE '%verse_id%''aesthetics''%'`
);
console.log(`  count = ${funcs.length}`);
for (const f of funcs) console.log(`  • ${f.proname}`);

await client.end();
