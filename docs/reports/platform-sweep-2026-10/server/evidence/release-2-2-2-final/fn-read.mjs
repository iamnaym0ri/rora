// PLATFORM-SWEEP release 2.2.2 final verification (server-verify-release exec server-mvyven9v-rcq0o, 2 Nov 2026):
// read the LIVE definitions of the media byte authority (catalog only: pg_proc; no table rows). Audit role, one READ ONLY
// transaction. Writes the bodies to /tmp (not committed) and records only names, md5 and the matching branch lines.
import fs from "node:fs";
import crypto from "node:crypto";
import { withReadOnly } from "../catalog/ro-client.mjs";
const names = ["authorize_owned_media_v4", "authorize_owned_media", "media_resolve_verse_v1", "media_value_references_v1", "media_verse_is_available_v1"];
const out = await withReadOnly(async (q) => {
  const r = {};
  for (const n of names) {
    const x = await q(n, "SELECT p.oid::regprocedure::text sig, pg_get_functiondef(p.oid) def FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace WHERE s.nspname='public' AND p.proname=$1", [n]);
    r[n] = x.ok ? x.rows.map((row) => { fs.writeFileSync(`/tmp/rv222/${n}.sql`, row.def); return { sig: row.sig, md5: crypto.createHash("md5").update(row.def).digest("hex"), lines: row.def.split("\n").length }; }) : { code: x.code, message: x.message };
  }
  return r;
});
fs.writeFileSync(new URL("./fn-read-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out, null, 1));
