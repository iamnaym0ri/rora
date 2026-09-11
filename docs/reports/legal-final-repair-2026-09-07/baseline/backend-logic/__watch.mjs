import dotenv from "dotenv"; dotenv.config({ path: "./.env" });
import pg from "pg";
const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();
const r = await c.query(`select started_at, workload, call_role, provider, model,
  routing_revision, outcome, usage_input_tokens tin, usage_output_tokens tout
  from public.intelligence_calls where started_at > now() - interval '15 minutes'
  order by started_at desc limit 6`);
if (!r.rows.length) console.log("  no calls in the last 15 minutes yet");
for (const x of r.rows)
  console.log(`  ${x.started_at.toISOString()} ${(x.workload+"."+x.call_role).padEnd(24)} ${x.model.padEnd(28)} rev=${String(x.routing_revision).padEnd(9)} ${x.outcome} ${x.tin??"-"}/${x.tout??"-"}`);
await c.end();
