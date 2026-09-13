#!/usr/bin/env node
// SESSION STORE ROLE — give the session store its own narrow database identity.
//
//   node --env-file=/abs/path/.env scripts/provisionSessionRole.mjs verify
//   node --env-file=/abs/path/.env scripts/provisionSessionRole.mjs provision --target=railway
//
// `2026-09-13_protected_sessions.sql` creates `rora_session_store` with no
// password and grants it exactly the session table. This script sets a fresh
// random password IN-PROCESS (parameterised ALTER ROLE — the value never
// appears in SQL text, an argument, a log or the terminal), proves the role
// can log in through the same pooler URL the backend uses and can do exactly
// the four operations the store needs, and then writes
// `SESSION_DATABASE_URL` to the Railway service with `skipDeploys: true`.
// `verify` runs the proof only, with the URL already in the environment.

import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";

/** RFC 7677 verifier: SCRAM-SHA-256$<iterations>:<salt>$<StoredKey>:<ServerKey>. */
function scramVerifier(password, iterations = 4096) {
  const salt = randomBytes(16);
  const salted = pbkdf2Sync(Buffer.from(password.normalize("NFKC"), "utf8"), salt, iterations, 32, "sha256");
  const clientKey = createHmac("sha256", salted).update("Client Key").digest();
  const storedKey = createHash("sha256").update(clientKey).digest();
  const serverKey = createHmac("sha256", salted).update("Server Key").digest();
  return `SCRAM-SHA-256$${iterations}:${salt.toString("base64")}$${storedKey.toString("base64")}:${serverKey.toString("base64")}`;
}
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import pg from "pg";

const ROLE = "rora_session_store";
const RAILWAY = {
  project: "694d97d3-76cc-4fac-a1e0-1c376221b722",
  environment: "85b92c97-449a-42ec-9919-0be2d81e43b8",
  services: { rora: "6c69ae7e-7a42-40a1-9cf7-45936d7e298c" },
  endpoint: "https://backboard.railway.com/graphql/v2",
};
const command = process.argv[2];
const args = Object.fromEntries(process.argv.slice(3).map((a) => { const [k, ...v] = a.replace(/^--/, "").split("="); return [k, v.join("=") || true]; }));

function adminUrl() {
  const url = String(process.env.DATABASE_URL || "").trim();
  if (!url) throw new Error("DATABASE_URL is not set");
  return url;
}

function roleUrl(password) {
  // Through the transaction pooler (Supavisor) the username carries the
  // tenant: `postgres.<tenant>`. The store role keeps the same suffix, so the
  // pooler can route it; a direct connection has no suffix and needs none.
  const url = new URL(adminUrl());
  const [, tenant] = url.username.split(".");
  url.username = tenant ? `${ROLE}.${tenant}` : ROLE;
  url.password = password;
  return url.toString();
}

async function proveRole(connectionString) {
  const client = new pg.Client({ connectionString, application_name: "rora_session_role_proof", connectionTimeoutMillis: 10_000 });
  await client.connect();
  try {
    const who = (await client.query("SELECT current_user AS u, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user")).rows[0];
    if (who.u !== ROLE || who.rolsuper || who.rolbypassrls) throw new Error(`role_identity_unexpected:${who.u}`);
    const grants = (await client.query("SELECT count(*)::int AS n FROM information_schema.role_table_grants WHERE grantee = current_user")).rows[0];
    if (grants.n !== 4) throw new Error(`role_grants_unexpected:${grants.n}`);
    const probe = `__role_probe_${randomBytes(8).toString("hex")}`;
    await client.query("INSERT INTO public.session (sid, sess, expire) VALUES ($1, $2::json, now() + interval '1 minute')", [probe, JSON.stringify({ v: 1, enc: "probe" })]);
    const read = await client.query("SELECT sid FROM public.session WHERE sid = $1", [probe]);
    if (read.rows.length !== 1) throw new Error("role_cannot_read_own_row");
    await client.query("UPDATE public.session SET expire = now() WHERE sid = $1", [probe]);
    await client.query("DELETE FROM public.session WHERE sid = $1", [probe]);
    let refused = false;
    try { await client.query("SELECT id FROM public.rora LIMIT 1"); } catch (err) { refused = err.code === "42501"; }
    if (!refused) throw new Error("role_can_read_accounts_table");
    return { role: who.u, superuser: false, bypassRls: false, sessionCrud: true, accountsRefused: true };
  } finally {
    await client.end();
  }
}

function railwayToken() {
  const config = JSON.parse(readFileSync(path.join(homedir(), ".railway", "config.json"), "utf8"));
  const token = config?.user?.accessToken || config?.user?.token;
  if (!token) throw new Error("railway_login_required");
  return token;
}

async function railwayUpsert(serviceId, variables) {
  const response = await fetch(RAILWAY.endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${railwayToken()}` },
    body: JSON.stringify({
      query: "mutation($input: VariableCollectionUpsertInput!){ variableCollectionUpsert(input:$input) }",
      variables: { input: { projectId: RAILWAY.project, environmentId: RAILWAY.environment, serviceId, variables, skipDeploys: true, replace: false } },
    }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.errors) throw new Error(`railway_api_failed: ${body.errors?.map((e) => e.message).join("; ") || response.status}`);
}

async function main() {
  if (command === "verify") {
    const url = String(process.env.SESSION_DATABASE_URL || "").trim();
    if (!url) throw new Error("SESSION_DATABASE_URL is not set");
    console.log(JSON.stringify(await proveRole(url), null, 2));
    return;
  }
  if (command !== "provision") { console.error("usage: provisionSessionRole.mjs verify|provision --target=railway|env-file --env-file=/abs/path"); process.exit(2); }

  const admin = new pg.Client({ connectionString: adminUrl(), application_name: "rora_session_role_provision" });
  await admin.connect();
  const password = randomBytes(32).toString("base64url");
  try {
    const exists = await admin.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [ROLE]);
    if (!exists.rows.length) throw new Error("role_missing_apply_2026-09-13_protected_sessions.sql_first");
    // The server receives a SCRAM-SHA-256 VERIFIER, never the password: what
    // reaches SQL text, `log_statement = ddl` and pg_authid is the same
    // salted, hashed form psql's \password would send.
    await admin.query(`ALTER ROLE ${ROLE} WITH LOGIN PASSWORD '${scramVerifier(password)}'`);
  } finally {
    await admin.end();
  }

  const url = roleUrl(password);
  const proof = await proveRole(url);

  const target = String(args.target || "");
  if (target === "railway") {
    await railwayUpsert(RAILWAY.services.rora, { SESSION_DATABASE_URL: url });
    console.log(JSON.stringify({ ...proof, wrote: ["SESSION_DATABASE_URL"], target: "railway", skipDeploys: true }, null, 2));
  } else if (target === "env-file") {
    const file = String(args["env-file"] || "");
    if (!path.isAbsolute(file)) throw new Error("--env-file must be absolute");
    const { appendFileSync } = await import("node:fs");
    appendFileSync(file, `\nSESSION_DATABASE_URL=${url}\n`, { mode: 0o600 });
    console.log(JSON.stringify({ ...proof, wrote: ["SESSION_DATABASE_URL"], target: "env-file" }, null, 2));
  } else {
    throw new Error("--target must be railway or env-file");
  }
}

main().catch((err) => { console.error(JSON.stringify({ error: err.code || err.message })); process.exit(1); });
