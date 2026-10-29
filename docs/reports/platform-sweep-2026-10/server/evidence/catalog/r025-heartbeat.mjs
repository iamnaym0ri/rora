// PLATFORM-SWEEP carried R-025 (heartbeat stale since the OVH cutover): ticks in
// the last hour and the newest tick age. Counts and timestamps only.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  ticks: await q("platform_heartbeats freshness", `SELECT count(*) FILTER (WHERE tick_at > now() - interval '1 hour')::int last_hour, max(tick_at) newest, extract(epoch FROM now() - max(tick_at))::int newest_age_s, count(DISTINCT writer_id)::int writers FROM platform_heartbeats`),
}));
fs.writeFileSync(new URL("./r025-heartbeat-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
