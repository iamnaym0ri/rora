// Read-only (PLATFORM-SWEEP §1.3): does Rora Main have a follow relationship? (owner decision 31 Oct, the follow
// rule for 16-17 accounts; phase3-round3.md §9.1). Table and column names and counts only; no row values.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  tables: await q("tables named like follow", `SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name ILIKE '%follow%' ORDER BY 1`),
  friendsCols: await q("friends columns", `SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='friends' ORDER BY ordinal_position`),
  friendRows: await q("friends rows (count)", `SELECT count(*)::int n FROM public.friends`),
  directedFriends: await q("friend rows without a reverse row (count)", `SELECT count(*)::int n FROM public.friends f WHERE NOT EXISTS (SELECT 1 FROM public.friends g WHERE g.user_id = f.friend_id AND g.friend_id = f.user_id)`),
  personaFollowColumn: await q("verse_sub_accounts.acc_settings type", `SELECT data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='verse_sub_accounts' AND column_name='acc_settings'`),
}));
fs.writeFileSync(new URL("./cs2v2-follow-prereq-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
