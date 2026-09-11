import dotenv from "dotenv"; dotenv.config({ path: "./.env" });
import pg from "pg";
const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();
const now = (await c.query("select now() n")).rows[0].n;
console.log("db now:", now.toISOString());

console.log("\n=== observer sweeps ===");
const cols = (await c.query(`select column_name from information_schema.columns
  where table_schema='public' and table_name='platform_observer_runs' order by ordinal_position`)).rows.map(r=>r.column_name);
console.log("  columns:", cols.join(", "));
const runs = await c.query(`select * from public.platform_observer_runs order by started_at desc limit 3`);
for (const r of runs.rows) {
  console.log(`  ${r.started_at.toISOString()}  ${JSON.stringify({outcome:r.outcome??r.state, calls:r.intelligence_calls}).slice(0,120)}`);
}

console.log("\n=== observation freshness by system ===");
const fresh = await c.query(`select system_id, max(observed_at) latest, count(*)::int n
  from public.platform_observations group by 1 order by latest desc limit 8`);
for (const r of fresh.rows) {
  const ageMin = Math.round((now - r.latest) / 60000);
  console.log(`  ${r.system_id.padEnd(28)} ${r.latest.toISOString()}  (${ageMin} min ago)  n=${r.n}`);
}

console.log("\n=== observer heartbeat / state ===");
const st = await c.query(`select * from public.platform_observer_state limit 1`);
console.log("  ", JSON.stringify(st.rows[0] || {}).slice(0, 300));
await c.end();
