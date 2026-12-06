/**
 * Sync the `platform_*` telemetry delta from frozen managed Supabase onto OVH.
 *
 *   node backend-logic/scripts/syncTelemetryDelta.mjs [--dry-run]
 *
 * WHY THIS EXISTS
 *
 * The final snapshot froze the application cleanly — every application table
 * matched byte for byte. Six observability tables did not, because the backend
 * was still running when the snapshot was taken and its in-process observer,
 * heartbeat and probe writers kept appending. Those writers are now gated off
 * (`RORA_OBSERVER_IN_PROCESS=false`, `DISABLE_PLATFORM_TELEMETRY_WRITERS=1`),
 * but the rows written before the gate landed exist only on managed.
 *
 * WHY JSON RATHER THAN CSV
 *
 * A hand-rolled CSV writer is where this kind of script goes wrong: embedded
 * newlines, quotes and NULL-vs-empty-string all have to be exactly right, and a
 * mistake corrupts telemetry silently. `row_to_json` on the source and
 * `jsonb_populate_recordset` on the destination move typed values with no
 * escaping layer of my own, and map by COLUMN NAME so column order cannot drift.
 *
 * IDEMPOTENT BY CONSTRUCTION
 *
 * Every row is inserted with `ON CONFLICT DO NOTHING` against the real primary
 * key, so re-running adds only what is genuinely new — and it only ever ADDS.
 * Nothing on OVH is updated or deleted.
 *
 * Expect to re-run this immediately before cutover: `platform_process_runs` is
 * still fed by the retention jobs (`worker.retention_jobs:seed_promotion`,
 * ~12 rows/hour), which have no env gate of their own.
 */
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import pg from "pg";

const DRY = process.argv.includes("--dry-run");
const SSH_KEY = process.env.SSH_KEY || `${process.env.HOME}/.ssh/rora_vps_migration`;
const VPS = process.env.VPS || "ubuntu@rora-data-vps.tail3e8e6b.ts.net";
const APP_ENV = process.env.APP_ENV || "/home/iamnaym0ri/projects/rora/backend-logic/.env";

const TABLES = [
  "platform_heartbeats",
  "platform_observations",
  "platform_observer_runs",
  "platform_observer_reports",
  "platform_probe_observations",
  "platform_process_runs",
];

const env = Object.fromEntries(
  fs.readFileSync(APP_ENV, "utf8").split("\n")
    .filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]));
if (!env.DATABASE_URL) { console.error(`DATABASE_URL not found in ${APP_ENV}`); process.exit(2); }

/** Run SQL on the VPS through ssh + docker exec. Nothing is echoed. */
const rsql = (sql) =>
  execFileSync("ssh", ["-i", SSH_KEY, "-o", "BatchMode=yes", "-o", "ConnectTimeout=20",
    "-o", "StrictHostKeyChecking=accept-new", VPS,
    "docker exec -i supabase-db psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -At"],
    { input: sql, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 }).trim();

const CHUNK = 2000;

const main = async () => {
  const m = new pg.Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: true }, statement_timeout: 300000 });
  await m.connect();

  console.log(`${"table".padEnd(30)} ${"managed".padStart(8)} ${"before".padStart(8)} ${"added".padStart(7)} ${"after".padStart(8)}`);
  let totalAdded = 0;

  for (const t of TABLES) {
    const src = await m.query(`select row_to_json(x) j from public.${t} x`);
    const before = Number(rsql(`select count(*) from public.${t};`));

    if (DRY) {
      console.log(`${t.padEnd(30)} ${String(src.rows.length).padStart(8)} ${String(before).padStart(8)} ${"(dry)".padStart(7)} ${"-".padStart(8)}`);
      continue;
    }

    for (let i = 0; i < src.rows.length; i += CHUNK) {
      const batch = src.rows.slice(i, i + CHUNK).map((r) => r.j);
      // Dollar-quoted with a tag that cannot occur in JSON output.
      const payload = JSON.stringify(batch).replace(/\$RORAJSON\$/g, "");
      rsql(
        `insert into public.${t}\n` +
        `select * from jsonb_populate_recordset(null::public.${t}, $RORAJSON$${payload}$RORAJSON$::jsonb)\n` +
        `on conflict do nothing;`);
    }

    const after = Number(rsql(`select count(*) from public.${t};`));
    totalAdded += after - before;
    console.log(`${t.padEnd(30)} ${String(src.rows.length).padStart(8)} ${String(before).padStart(8)} ${String(after - before).padStart(7)} ${String(after).padStart(8)}`);
  }

  await m.end();
  console.log(`\ntotal rows added to OVH: ${totalAdded}`);
};

main().catch((e) => { console.error("sync failed:", e.message); process.exit(1); });
