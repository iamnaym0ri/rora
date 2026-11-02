// PLATFORM-SWEEP release 2.2.3 (exec server-mvyw2q0i-htwhd), PS-FUNC-API-070: the live CHECK constraints and triggers
// on verse_resources and verse_resource_links (catalog only: pg_constraint, pg_trigger; definitions are schema, not data).
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  constraints: await q("con", `SELECT c.conrelid::regclass::text tbl, c.conname, c.contype, pg_get_constraintdef(c.oid) def
    FROM pg_constraint c WHERE c.conrelid IN ('public.verse_resources'::regclass, 'public.verse_resource_links'::regclass) AND c.contype IN ('c','f','u','x') ORDER BY 1,2`),
  triggers: await q("trg", `SELECT t.tgrelid::regclass::text tbl, t.tgname, t.tgenabled, p.oid::regprocedure::text fn, pg_get_triggerdef(t.oid) def
    FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid WHERE t.tgrelid IN ('public.verse_resources'::regclass, 'public.verse_resource_links'::regclass) AND NOT t.tgisinternal ORDER BY 1,2`),
}));
fs.writeFileSync(new URL("./resource-catalog-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) { console.log("==", k); for (const r of v.rows || [v]) console.log(JSON.stringify(r).slice(0, 330)); }
