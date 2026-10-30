// PS-SAFE-API-011 hold path part 2: before amending migration 11 (unapplied),
// confirm read-only (§1.3) that production has no held_texts table, and read
// the inbox event_type constraint and the moderation_notice push entry facts
// the decision notices rely on. Names, booleans and counts only.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";

const out = await withReadOnly(async (q) => {
  const table = await q("held_texts exists (to_regclass)",
    `SELECT to_regclass('public.held_texts') IS NOT NULL AS present`);
  const inbox = await q("inbox_events event_type constraint admits moderation_notice",
    `SELECT position('moderation_notice' in pg_get_expr(conbin, conrelid)) > 0 AS admits
       FROM pg_constraint WHERE conrelid = 'public.inbox_events'::regclass AND conname = 'inbox_events_valid_event_type'`);
  const target = await q("inbox_events target_type constraints (names only)",
    `SELECT conname FROM pg_constraint WHERE conrelid = 'public.inbox_events'::regclass AND contype = 'c'
        AND pg_get_expr(conbin, conrelid) LIKE '%target_type%' ORDER BY 1`);
  return { table, inbox, target };
});
fs.writeFileSync(new URL("./r011-held-prereq-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out, null, 2));
