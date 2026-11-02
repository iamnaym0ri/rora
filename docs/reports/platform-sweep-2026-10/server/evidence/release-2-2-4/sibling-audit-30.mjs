// PLATFORM-SWEEP 2.2.4 (732 class): sibling audit of the room-only shape. Read-only (audit role, catalog source only):
// every public function whose body joins verse_chat_channels, or reads a chat message's channel_id, with the exact
// lines that do. Names, md5s and source lines only; no row is read.
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const s = await withReadOnly(async (q) => {
  const r = await q("fns", `SELECT p.oid::regprocedure::text sig, md5(pg_get_functiondef(p.oid)) m, pg_get_functiondef(p.oid) d
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND (p.prosrc ILIKE '%verse_chat_channels%' OR p.prosrc ~* 'm\\.channel_id|msg\\.channel_id|message\\.channel_id') ORDER BY 1`);
  return r.ok ? r.rows : r;
});
const out = s.result.map((f) => ({ sig: f.sig, md5: f.m, lines: f.d.split("\n").map((l, i) => [i + 1, l.trim()]).filter(([, l]) => /verse_chat_channels|channel_id/i.test(l)).map(([i, l]) => `${i}: ${l.slice(0, 260)}`) }));
fs.writeFileSync(new URL("./sibling-audit-30.txt", import.meta.url), JSON.stringify({ startedAt: s.startedAt, sessionRole: s.sessionRole, functions: out }, null, 1) + "\n");
for (const f of out) { console.log(`== ${f.sig} ${f.md5}`); for (const l of f.lines) console.log("   " + l); }
