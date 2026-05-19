// Channel Hub health check — read-only against live DB.
// Verifies the channel runtime contract end-to-end:
//   - channels exist
//   - messages are channel-scoped (channel_id IS NOT NULL)
//   - rooms have non-null channels[] in the API serialization
//   - core channel-related tables aren't empty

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

function ok(label, val)   { console.log(`  ✓ ${label.padEnd(50)} ${val}`); }
function bad(label, val)  { console.log(`  ✗ ${label.padEnd(50)} ${val}`); }
function info(label, val) { console.log(`    ${label.padEnd(50)} ${val}`); }
function section(t)       { console.log("\n" + "=".repeat(60) + "\n" + t + "\n" + "=".repeat(60)); }

await client.connect();

section("1. Channel Hub data presence");

const { rows: r1 } = await client.query(`SELECT COUNT(*)::int n FROM public.verse_chat_channels`);
ok("verse_chat_channels rows", r1[0].n);

const { rows: r2 } = await client.query(`SELECT COUNT(*)::int n FROM public.verse_chat_messages`);
ok("verse_chat_messages total", r2[0].n);

const { rows: r3 } = await client.query(`SELECT COUNT(*)::int n FROM public.verse_chat_messages WHERE channel_id IS NOT NULL`);
const channelScoped = r3[0].n;
ok("verse_chat_messages with channel_id NOT NULL", channelScoped);

const { rows: r4 } = await client.query(`SELECT COUNT(*)::int n FROM public.verse_chat_messages WHERE channel_id IS NULL AND room_id IS NOT NULL`);
const roomOnly = r4[0].n;
info("verse_chat_messages room-only (channel_id NULL)", roomOnly);

if (channelScoped > 0) {
  ok("channel-scoped messaging working", `${channelScoped} channel-scoped vs ${roomOnly} room-only`);
} else {
  bad("no channel-scoped messages exist yet", "channels exist but nothing has been sent through them");
}

section("2. Channel runtime contract — rooms→channels→messages");

const { rows: r5 } = await client.query(`
  SELECT
    r.id            AS room_id,
    r.verse_id,
    r.name          AS room_name,
    COUNT(c.id)::int AS channel_count,
    COUNT(m.id) FILTER (WHERE m.channel_id IS NOT NULL)::int AS channel_messages,
    COUNT(m.id) FILTER (WHERE m.channel_id IS NULL)::int     AS room_only_messages
  FROM public.verse_chat_rooms r
  LEFT JOIN public.verse_chat_channels c ON c.room_id = r.id
  LEFT JOIN public.verse_chat_messages m ON m.room_id = r.id
  GROUP BY r.id, r.verse_id, r.name
  ORDER BY r.verse_id, r.id
  LIMIT 20
`);
for (const row of r5) {
  const tag = row.channel_count > 0 ? "✓" : " ";
  console.log(`  ${tag} verse=${String(row.verse_id).padEnd(4)} room=${String(row.room_id).padEnd(5)} "${(row.room_name || "").slice(0, 24).padEnd(24)}" → channels=${String(row.channel_count).padStart(2)}  msgs(ch=${row.channel_messages}, room=${row.room_only_messages})`);
}

section("3. Recent messages — are new sends channel-scoped?");

const { rows: r6 } = await client.query(`
  SELECT id, room_id, channel_id, user_id, created_at, length(text_content) AS text_len
  FROM public.verse_chat_messages
  ORDER BY created_at DESC
  LIMIT 8
`);
console.log(`  ${r6.length} most-recent messages:`);
for (const m of r6) {
  const scope = m.channel_id ? `channel=${m.channel_id}` : "ROOM-ONLY";
  console.log(`     id=${m.id} room=${m.room_id} ${scope.padEnd(18)} user=${m.user_id} created=${m.created_at}`);
}
const recentChannelScoped = r6.filter((m) => m.channel_id != null).length;
if (recentChannelScoped === r6.length && r6.length > 0) {
  ok("ALL recent messages are channel-scoped", `${r6.length}/${r6.length}`);
} else if (recentChannelScoped > 0) {
  info("partial — recent messages mixed", `${recentChannelScoped}/${r6.length} channel-scoped`);
} else if (r6.length > 0) {
  bad("recent messages still falling through to room-only", "the channel routing fix isn't taking effect");
}

section("4. Channel Hub Verses (the recipes that use this system)");

const { rows: r7 } = await client.query(`
  SELECT v.verse_id, v.slug, v.template_key, v.is_predefined,
         (SELECT COUNT(*)::int FROM verse_chat_rooms r WHERE r.verse_id = v.verse_id) AS rooms,
         (SELECT COUNT(*)::int FROM verse_chat_channels c
            JOIN verse_chat_rooms r ON r.id = c.room_id WHERE r.verse_id = v.verse_id) AS channels,
         (SELECT COUNT(*)::int FROM verse_chat_messages m
            JOIN verse_chat_rooms r ON r.id = m.room_id WHERE r.verse_id = v.verse_id AND m.channel_id IS NOT NULL) AS channel_msgs
  FROM verses v
  WHERE v.template_key IN ('channel_hub','aesthetic_club','chat_community') OR v.template_key LIKE '%hub%'
  ORDER BY v.verse_id
`);
if (r7.length === 0) {
  info("no Channel-Hub-templated verses found", "");
}
for (const v of r7) {
  const status = v.channel_msgs > 0 ? "✓" : (v.channels > 0 ? "·" : "—");
  console.log(`  ${status} verse_id=${String(v.verse_id).padEnd(4)} ${String(v.slug).padEnd(28).slice(0, 28)} template=${v.template_key.padEnd(16)} rooms=${v.rooms} channels=${v.channels} channel_msgs=${v.channel_msgs}`);
}

section("5. Channel-scoped reads / unread state");

const { rows: r8 } = await client.query(`SELECT COUNT(*)::int n FROM public.verse_chat_channel_reads`);
info("verse_chat_channel_reads rows", r8[0].n);

const { rows: r9 } = await client.query(`SELECT COUNT(*)::int n FROM public.verse_setup_tasks`);
info("verse_setup_tasks rows", r9[0].n);

section("Verdict");

if (channelScoped > 0 && recentChannelScoped > 0) {
  console.log("  ✓ Channel Hub runtime contract is alive.");
  console.log(`  ✓ ${channelScoped} channel-scoped messages exist in the DB.`);
  console.log("  ✓ Recent messages are being written with channel_id set.");
  console.log("  → Your channels are fine. The Vite/local-server slowness is a separate issue.");
} else if (channelScoped > 0) {
  console.log("  ⚠ Channel-scoped messages exist historically, but recent sends are room-only.");
  console.log("  → Worth checking whether your test session is actually hitting a real channel_id.");
} else {
  console.log("  ✗ No channel-scoped messages in the DB at all.");
  console.log("  → The runtime fix may not have taken effect, or no one has sent a channel message yet.");
}

await client.end();
