// Read-only, sanitized operational receipt for the Phase 8B Main closure.
// node --env-file=/private/backend.env scripts/mainClosureSnapshot.mjs /absolute/output.json
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { execFileSync } from "node:child_process";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";

const output = process.argv[2];
if (!output?.startsWith("/")) throw new Error("absolute_output_required");
const receipt = { at: new Date().toISOString(), mode: "read_only", checks: {} };
async function check(name, run) {
  try { receipt.checks[name] = { ok: true, ...(await run()) }; }
  catch (error) { receipt.checks[name] = { ok: false, code: error.code || "check_failed" }; }
}
const json = async (url, options = {}) => {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(25_000) });
  if (!response.ok) throw Object.assign(new Error("http_error"), { code: `http_${response.status}` });
  return response.json();
};
await check("source", async () => ({
  head: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  branch: execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" }).trim(),
  dirty: Boolean(execFileSync("git", ["status", "--porcelain"], { encoding: "utf8" }).trim()),
}));
await check("health", async () => {
  const h = await json("https://api.rorasocial.com/health");
  return { status: h.status, deployedSha: h.deployedSha, dependencies: h.checks,
    workers: Object.fromEntries(Object.entries(h.workers || {}).map(([name, w]) => [name,
      { status: w.status, lastSucceededAt: w.lastSucceededAt, halted: w.halted }])) };
});
await check("railway", async () => {
  const config = JSON.parse(readFileSync(`${homedir()}/.railway/config.json`, "utf8"));
  const project = "694d97d3-76cc-4fac-a1e0-1c376221b722";
  const environment = "85b92c97-449a-42ec-9919-0be2d81e43b8";
  const query = async (query, variables) => {
    const result = await json("https://backboard.railway.com/graphql/v2", { method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.BUILD_RAILWAY_TOKEN || config.user.accessToken || config.user.token}` },
      body: JSON.stringify({ query, variables }) });
    if (result.errors) throw new Error("railway_query_failed");
    return result.data;
  };
  const services = {};
  for (const [name, id] of Object.entries({ api: "6c69ae7e-7a42-40a1-9cf7-45936d7e298c", dispatcher: "d1aadb19-79ef-4302-a31b-efa420cf9b0d", embed: "93baea88-56c5-4451-b0dd-e87c3256c05a" })) {
    const deployments = (await query("query($s:String!,$e:String!){deployments(first:3,input:{serviceId:$s,environmentId:$e}){edges{node{id status createdAt meta}}}}", { s: id, e: environment })).deployments.edges;
    const v = (await query("query($p:String!,$e:String!,$s:String){variables(projectId:$p,environmentId:$e,serviceId:$s)}", { p: project, e: environment, s: id })).variables;
    services[name] = { id, cohort: v.RORA_PUSH_V2_COHORT || null, deployments: deployments.map(({ node: d }) =>
      ({ id: d.id, status: d.status, createdAt: d.createdAt, source: d.meta?.commitHash || null })) };
  }
  return { services };
});
await check("vercel", async () => {
  const auth = JSON.parse(readFileSync(`${homedir()}/.local/share/com.vercel.cli/auth.json`, "utf8"));
  const config = JSON.parse(readFileSync(`${homedir()}/.local/share/com.vercel.cli/config.json`, "utf8"));
  const team = config.currentTeam ? `&teamId=${encodeURIComponent(config.currentTeam)}` : "";
  const result = await json(`https://api.vercel.com/v6/deployments?limit=8&target=production${team}`, { headers: { authorization: `Bearer ${auth.token}` } });
  return { deployments: (result.deployments || []).map(d => ({ id: d.uid, name: d.name, url: d.url,
    state: d.state, createdAt: d.createdAt, source: d.meta?.githubCommitSha || null })) };
});
await check("database", async () => {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL, application_name: "main_closure_snapshot_readonly" });
  await db.connect();
  try {
    await db.query("BEGIN READ ONLY");
    await db.query("SET LOCAL statement_timeout = '15s'");
    const bindings = (await db.query(`SELECT id,platform,user_id,protocol,attachment_revision,
      binding_confirmed_at IS NOT NULL confirmed,last_seen_at,environment FROM push_installations WHERE user_id IS NOT NULL ORDER BY id`)).rows;
    const operatorAccess = (await db.query(`SELECT a.tier,a.status,count(s.id)::int session_rows,
      count(s.id) FILTER(WHERE s.expires_at>now() AND s.invalidated_at IS NULL)::int unexpired_sessions,
      max(s.last_activity_at) last_activity FROM privileged_accounts a LEFT JOIN privileged_sessions s ON s.account_id=a.id
      GROUP BY a.tier,a.status ORDER BY a.tier,a.status`)).rows;
    const functions = (await db.query(`SELECT p.oid::regprocedure::text signature,md5(pg_get_functiondef(p.oid)) md5
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=ANY($1::text[]) ORDER BY 1`, [[
      "push_settle_unconfirmed_bindings_v1", "guard_enforced_classification_v1", "set_post_content_classification_v1",
      "rora_publication_gate_auto_releasable_v1", "rora_post_publication_edit_hold_v1", "mutate_reader_work_v1",
      "mutate_showcase_work_v1", "rora_post_publication_hold_v1", "message_commit_order_v1"]])).rows;
    return { bindings, operatorAccess, functions };
  } finally { await db.query("ROLLBACK").catch(() => {}); await db.end(); }
});
await check("runtime_read", async () => {
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { error } = await supabase.from("push_installations").select("binding_confirmed_at,protocol,session_ref").limit(1);
  if (error) throw Object.assign(new Error("runtime_read_failed"), { code: error.code });
  return { identity: "backend_service_role", columnsReadable: true };
});
writeFileSync(output, `${JSON.stringify(receipt, null, 2)}\n`);
process.stdout.write(`${JSON.stringify({ at: receipt.at, output, checks: Object.fromEntries(Object.entries(receipt.checks).map(([k, v]) => [k, v.ok])) })}\n`);
if (Object.values(receipt.checks).some(c => !c.ok)) process.exitCode = 1;
