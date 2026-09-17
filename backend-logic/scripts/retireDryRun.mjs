// What would `retire` do? — read-only.
//
// Step 9 empties each readable address, birthday, address copy, message body
// and preview, but only after opening its envelope and confirming it matches;
// anything that does not match is left and reported. That per-row check is the
// real safety property, and it is good.
//
// What it is not is a preview. You find out what step 9 would leave behind by
// running step 9, which is the one step that does not come back. This runs the
// identical checks from protectedFieldsBackfill.mjs against every pending row
// and reports the verdict, writing nothing. A clean run means step 9 has
// nothing to refuse; a dirty one names the rows to look at while their readable
// values are still there.
//
// Run: node --env-file=.env scripts/retireDryRun.mjs

import pg from "pg";
import { RETIRE } from "./protectedFieldsBackfill.mjs";

const url = String(process.env.DATABASE_URL || "").trim();
if (!url) { console.error(JSON.stringify({ code: "database_url_required" })); process.exit(2); }

const BATCH = 500;
const db = new pg.Client({ connectionString: url });
await db.connect();

const summary = {};
let anyBlocked = false;

try {
  for (const [name, spec] of Object.entries(RETIRE)) {
    let cursor = spec.start ?? 0;
    const reasons = {};
    let clear = 0;
    let scanned = 0;

    for (;;) {
      const { rows } = await db.query(spec.pending, [cursor, BATCH]);
      if (!rows.length) break;
      for (const row of rows) {
        scanned += 1;
        let verdict = null;
        try {
          verdict = spec.check(row);
        } catch (error) {
          // An envelope that throws is exactly what this is looking for: it
          // would refuse in step 9, and it is far better to see it now.
          verdict = `threw:${error.code || error.message}`.slice(0, 60);
        }
        if (verdict) reasons[verdict] = (reasons[verdict] || 0) + 1;
        else clear += 1;
      }
      cursor = rows[rows.length - 1][spec.key];
      if (rows.length < BATCH) break;
    }

    const blocked = Object.values(reasons).reduce((n, v) => n + v, 0);
    if (blocked) anyBlocked = true;
    summary[name] = {
      pending: scanned,
      wouldEmpty: clear,
      wouldRefuse: blocked,
      ...(blocked ? { reasons } : {}),
      ...(spec.check.length === 0 && String(spec.check) .includes("=> null")
        ? { note: "this entry verifies nothing before emptying — the copy is removed unconditionally" }
        : {}),
    };
  }
} finally {
  await db.end();
}

console.log(JSON.stringify({ mode: "read_only", checkedAt: new Date().toISOString(), summary }, null, 2));
console.log(anyBlocked
  ? "\n  Some rows would be REFUSED by step 9. They are named above; their readable values are still present.\n"
  : "\n  Every pending row opens to its readable value. Step 9 would refuse nothing.\n");
process.exitCode = anyBlocked ? 1 : 0;
