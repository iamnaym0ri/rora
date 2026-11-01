// PLATFORM-SWEEP release 2.2: API rollback to the deployment active at P0 (proposal §5; release 2.1 tools/rollback-api21.mjs retargeted) (proposal §5 "Railway rollback to the
// deployment active at P0"; stop rule: deploy or /health fails, or G-0 blocks traffic through Cloudflare).
// USE ONLY WHEN A STOP RULE FIRES. Railway's deploymentRollback restores that deployment's own image, so no rebuild and
// no CI gate is involved. Guards: the target is 98264d5f (never 446995f5, 79b56524
// or 4d2327da), canRollback, sha 78a8a608 (R2.1); then waits for /health = 78a8a608.
//   RAILWAY_PROJECT_TOKEN=… node rollback-api22.mjs 98264d5f-a2ed-42cb-adf9-1ff9b8a7dde0
const TARGET = "98264d5f-a2ed-42cb-adf9-1ff9b8a7dde0", SHA = "78a8a6082a7ccdec73fdb8f4ef3a3e542c8904cd";
const NEVER = ["446995f5", "79b56524", "4d2327da"];
const P = "694d97d3-76cc-4fac-a1e0-1c376221b722", E = "85b92c97-449a-42ec-9919-0be2d81e43b8", API = "6c69ae7e-7a42-40a1-9cf7-45936d7e298c";
const id = process.argv[2];
const out = (o) => console.log(JSON.stringify({ at: new Date().toISOString(), ...o }));
const gql = async (query, variables = {}) => {
  const r = await fetch("https://backboard.railway.com/graphql/v2", { method: "POST", headers: { "project-access-token": process.env.RAILWAY_PROJECT_TOKEN, "content-type": "application/json", "user-agent": "Rora-owner-granted-release/2.2" }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(30000) });
  const b = await r.json(); if (!r.ok || b.errors) throw Error("Railway request failed: " + (b.errors?.[0]?.message || r.status)); return b.data;
};
try {
  if (id !== TARGET || NEVER.some((n) => id.startsWith(n))) throw Error("refused: not the P0 rollback target");
  const d = (await gql("query($id:String!){deployment(id:$id){id status canRollback meta}}", { id })).deployment;
  if (!d.canRollback || d.meta?.commitHash !== SHA) throw Error("refused: target not rollback-capable or not on 78a8a608");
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
