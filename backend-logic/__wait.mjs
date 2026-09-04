import dotenv from "dotenv"; dotenv.config({ path: "./.env" });
import pg from "pg";
const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();
const deadline = Date.now() + 330_000;   // one Observer cadence plus slack
let found = null;
while (Date.now() < deadline) {
  const r = await c.query(`select started_at, workload, call_role, provider, model, routing_revision,
    outcome, billing_state, usage_input_tokens tin, usage_output_tokens tout
    from public.intelligence_calls where routing_revision = '1' order by started_at desc limit 3`);
  if (r.rows.length) { found = r.rows; break; }
  await new Promise(r => setTimeout(r, 15_000));
}
if (!found) console.log("  no call recorded under revision 1 within one Observer cadence");
else {
  console.log("  calls executed under ACTIVE revision seq 1:");
  for (const x of found)
    console.log(`    ${x.started_at.toISOString()} ${(x.workload+"."+x.call_role).padEnd(24)} ${x.provider}/${x.model} rev=${x.routing_revision} ${x.outcome} ${x.billing_state} ${x.tin??"-"}/${x.tout??"-"}`);
}
await c.end();
