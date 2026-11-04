import fs from 'node:fs';
const cliUser=JSON.parse(fs.readFileSync('/home/iamnaym0ri/.railway/config.json')).user;
// PLATFORM-SWEEP release 2.2.4: API rollback to the deployment active at P0 (proposal §5 step 1; 2.2.2 tools/rollback-api222.mjs retargeted) (proposal §5 "Railway rollback to the
// deployment active at P0"; stop rule: deploy or /health fails, or G-0 blocks traffic through Cloudflare).
// USE ONLY WHEN A STOP RULE FIRES. Railway's deploymentRollback restores that deployment's own image, so no rebuild and
// no CI gate is involved. Guards: the target is 51080854 (never 446995f5, 79b56524
// or 4d2327da), canRollback, sha 758c6998 (R2.2.2); then waits for /health = 758c6998.
//   RAILWAY_PROJECT_TOKEN=… node rollback-api223.mjs 51080854-0fe6-44ec-a706-c3ebb9664274
const TARGET = "51080854-0fe6-44ec-a706-c3ebb9664274", SHA = "758c6998ea84b949c58b2170a53b20fbe8b2620d";
const NEVER = ["446995f5", "79b56524", "4d2327da"];
const P = "694d97d3-76cc-4fac-a1e0-1c376221b722", E = "85b92c97-449a-42ec-9919-0be2d81e43b8", API = "6c69ae7e-7a42-40a1-9cf7-45936d7e298c";
const id = process.argv[2];
const out = (o) => console.log(JSON.stringify({ at: new Date().toISOString(), ...o }));
const gql = async (query, variables = {}) => {
  const r = await fetch("https://backboard.railway.com/graphql/v2", { method: "POST", headers: { authorization: `Bearer ${cliUser.accessToken || cliUser.token}`, "content-type": "application/json", "user-agent": "Rora-owner-granted-release/2.2.4" }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(30000) });
  const b = await r.json(); if (!r.ok || b.errors) throw Error("Railway request failed: " + (b.errors?.[0]?.message || r.status)); return b.data;
};
try {
  if (id !== TARGET || NEVER.some((n) => id.startsWith(n))) throw Error("refused: not the P0 rollback target");
  const d = (await gql("query($id:String!){deployment(id:$id){id status canRollback meta}}", { id })).deployment;
  if (!d.canRollback || d.meta?.commitHash !== SHA) throw Error("refused: target not rollback-capable or not on 758c6998");
  out({ step: "rollback", target: id, sha: SHA });
  await gql("mutation($id:String!){deploymentRollback(id:$id)}", { id });
  const deadline = Date.now() + 20 * 60 * 1000; let h;
  while (Date.now() < deadline) {
    const r = await fetch("https://api.rorasocial.com/health", { signal: AbortSignal.timeout(30000) }).catch(() => null);
    h = r ? { http: r.status, ...(await r.json().catch(() => ({}))) } : { http: 0 };
    if (h.http === 200 && h.status === "ok" && h.deployedSha === SHA) break;
    await new Promise((x) => setTimeout(x, 10000));
  }
  const s = (await gql("query($p:String!){project(id:$p){environments{edges{node{id serviceInstances{edges{node{serviceId activeDeployments{id status meta}}}}}}}}}", { p: P })).project.environments.edges.find((x) => x.node.id === E).node.serviceInstances.edges.find((x) => x.node.serviceId === API).node.activeDeployments;
  out({ step: h?.deployedSha === SHA ? "ROLLED_BACK" : "ROLLBACK_UNCONFIRMED", health: { http: h?.http, status: h?.status, deployedSha: h?.deployedSha }, active: s.map((a) => ({ id: a.id, status: a.status, sha: a.meta?.commitHash })) });
} catch (e) { out({ step: "FAIL", error: e.message }); process.exitCode = 1; }
