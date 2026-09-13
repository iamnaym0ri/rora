#!/usr/bin/env node
// PROTECTED DATA KEYS — provisioning, status and rotation planning.
//
//   node scripts/protectedKeys.mjs status
//   node scripts/protectedKeys.mjs generate --family=all --id=k1 --target=railway [--service=rora]
//   node scripts/protectedKeys.mjs generate --family=data --id=k2 --target=env-file --env-file=/abs/path/.env
//   node scripts/protectedKeys.mjs activate --family=data --id=k2 --target=railway
//   node scripts/protectedKeys.mjs plan-rotation --family=data
//
// A key value NEVER enters a shell, an argument or the terminal. `generate`
// creates 32 random bytes in-process and writes them straight to the chosen
// secret store: the Railway service variables (over the GraphQL API, using
// the CLI's own login token read in-process, with `skipDeploys: true` so no
// production restart happens) or an absolute-path env file for a local run.
// It prints the variable NAMES it wrote, and nothing else.
//
// Railway is the existing secret infrastructure for the backend; the database
// never sees these values, and a database export cannot contain them.

import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { generateKeyMaterial, keyringStatus } from "../shared/protectedData.js";

const FAMILY_PREFIX = { data: "RORA_DATA_KEY", index: "RORA_INDEX_KEY", verifier: "RORA_VERIFIER_KEY" };
const RAILWAY = {
  project: "694d97d3-76cc-4fac-a1e0-1c376221b722",   // reasonable-integrity
  environment: "85b92c97-449a-42ec-9919-0be2d81e43b8", // production
  services: { rora: "6c69ae7e-7a42-40a1-9cf7-45936d7e298c" },
  endpoint: "https://backboard.railway.com/graphql/v2",
};

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const opts = Object.fromEntries(rest.map((a) => {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    return [k, v.join("=") || true];
  }));
  return { command, opts };
}

function families(opt) {
  if (!opt || opt === "all") return Object.keys(FAMILY_PREFIX);
  if (!FAMILY_PREFIX[opt]) throw new Error(`unknown family ${opt}; use data|index|verifier|all`);
  return [opt];
}

function keyId(opt) {
  const id = String(opt || "").trim().toLowerCase();
  if (!/^[a-z0-9]{1,16}$/.test(id)) throw new Error("--id must be 1-16 lowercase letters or digits");
  return id;
}

function railwayToken() {
  const file = path.join(homedir(), ".railway", "config.json");
  const config = JSON.parse(readFileSync(file, "utf8"));
  // The CLI keeps the bearer in `accessToken` (and, on older logins, `token`).
  const token = config?.user?.accessToken || config?.user?.token;
  if (!token) throw new Error("railway_login_required");
  return token;
}

async function railwayGraphql(query, variables) {
  const response = await fetch(RAILWAY.endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${railwayToken()}` },
    body: JSON.stringify({ query, variables }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.errors) {
    const message = body.errors?.map((e) => e.message).join("; ") || `HTTP ${response.status}`;
    throw new Error(`railway_api_failed: ${message}`);
  }
  return body.data;
}

async function railwayVariableNames(serviceId) {
  const data = await railwayGraphql(
    "query($p:String!,$e:String!,$s:String){ variables(projectId:$p, environmentId:$e, serviceId:$s) }",
    { p: RAILWAY.project, e: RAILWAY.environment, s: serviceId },
  );
  return Object.keys(data.variables || {});
}

async function railwayUpsert(serviceId, variables) {
  await railwayGraphql(
    "mutation($input: VariableCollectionUpsertInput!){ variableCollectionUpsert(input:$input) }",
    { input: { projectId: RAILWAY.project, environmentId: RAILWAY.environment, serviceId, variables, skipDeploys: true, replace: false } },
  );
}

function envFileNames(file) {
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8").split("\n").map((line) => line.split("=")[0].trim()).filter(Boolean);
}

function writeEnvFile(file, variables) {
  if (!path.isAbsolute(file)) throw new Error("--env-file must be an absolute path");
  const lines = Object.entries(variables).map(([k, v]) => `${k}=${v}`).join("\n");
  appendFileSync(file, `\n# protected-data keys written ${new Date().toISOString()}\n${lines}\n`, { mode: 0o600 });
}

async function main() {
  const { command, opts } = parseArgs(process.argv.slice(2));

  if (command === "status") {
    const status = keyringStatus(process.env);
    console.log(JSON.stringify({ families: status, note: "ids only; material is never printed" }, null, 2));
    return;
  }

  if (command === "generate" || command === "activate") {
    const id = keyId(opts.id);
    const target = String(opts.target || "");
    const chosen = families(opts.family);
    const variables = {};
    for (const family of chosen) {
      const prefix = FAMILY_PREFIX[family];
      if (command === "generate") variables[`${prefix}_${id.toUpperCase()}`] = generateKeyMaterial();
      if (command === "generate" ? opts.activate !== "false" : true) variables[`${prefix}_ACTIVE`] = id;
    }

    // The same material may be written to a second, local destination so a
    // backfill run from the workstation seals rows the deployment can read.
    const alsoEnvFile = typeof opts["also-env-file"] === "string" ? opts["also-env-file"] : null;
    if (alsoEnvFile) {
      if (!path.isAbsolute(alsoEnvFile)) throw new Error("--also-env-file must be an absolute path");
      const existing = envFileNames(alsoEnvFile);
      const clashes = Object.keys(variables).filter((name) => !name.endsWith("_ACTIVE") && existing.includes(name));
      if (clashes.length && opts.force !== true) throw new Error(`refusing to overwrite existing key material in env file: ${clashes.join(", ")}`);
    }

    if (target === "railway") {
      const serviceName = String(opts.service || "rora");
      const serviceId = RAILWAY.services[serviceName];
      if (!serviceId) throw new Error(`unknown railway service ${serviceName}`);
      const existing = await railwayVariableNames(serviceId);
      const clashes = Object.keys(variables).filter((name) => !name.endsWith("_ACTIVE") && existing.includes(name));
      if (clashes.length && opts.force !== true) {
        throw new Error(`refusing to overwrite existing key material: ${clashes.join(", ")} (use --force to replace — this DESTROYS the ability to read anything encrypted under it)`);
      }
      if (command === "activate") {
        const missing = chosen.map((f) => `${FAMILY_PREFIX[f]}_${id.toUpperCase()}`).filter((name) => !existing.includes(name));
        if (missing.length) throw new Error(`cannot activate ${id}: material not present for ${missing.join(", ")}`);
      }
      await railwayUpsert(serviceId, variables);
      if (alsoEnvFile) writeEnvFile(alsoEnvFile, variables);
      console.log(JSON.stringify({ target: "railway", service: serviceName, wrote: Object.keys(variables).sort(), skipDeploys: true, alsoEnvFile: Boolean(alsoEnvFile) }, null, 2));
      return;
    }

    if (target === "env-file") {
      const file = String(opts["env-file"] || "");
      const existing = envFileNames(file);
      const clashes = Object.keys(variables).filter((name) => !name.endsWith("_ACTIVE") && existing.includes(name));
      if (clashes.length && opts.force !== true) throw new Error(`refusing to overwrite existing key material in env file: ${clashes.join(", ")}`);
      writeEnvFile(file, variables);
      console.log(JSON.stringify({ target: "env-file", wrote: Object.keys(variables).sort() }, null, 2));
      return;
    }

    throw new Error("--target must be railway or env-file");
  }

  if (command === "plan-rotation") {
    const chosen = families(opts.family);
    const status = keyringStatus(process.env);
    const plan = chosen.map((family) => ({
      family,
      active: status[family].active,
      readable: status[family].available,
      steps: [
        `generate --family=${family} --id=<new> --target=railway --activate=false   (adds material, keeps the old id active)`,
        "deploy so every instance can READ the new id",
        `activate --family=${family} --id=<new> --target=railway                    (new writes use it)`,
        `node scripts/protectedDataRotate.mjs --family=${family}                      (restartable re-encryption in batches)`,
        "when no row names the old id: remove RORA_<FAMILY>_KEY_<OLD> from Railway",
      ],
    }));
    console.log(JSON.stringify(plan, null, 2));
    return;
  }

  console.error("usage: protectedKeys.mjs status | generate | activate | plan-rotation");
  process.exit(2);
}

main().catch((err) => {
  console.error(JSON.stringify({ error: err.code || err.message }));
  process.exit(1);
});
