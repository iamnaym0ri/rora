// =====================================================================
// Media safety — put the Video Intelligence credential on adorable-analysis
// =====================================================================
//
//   node scripts/setVideoIntelligenceCredential.mjs --key-file <path>                    (default; read-only)
//   node scripts/setVideoIntelligenceCredential.mjs --key-file <path> --confirm adorable-analysis
//
// For the coordinated release window only (RELEASE-PACKAGE §4 step 5); the
// operator runs it after the new worker is deployed. It sets exactly one
// variable, RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON, on exactly one
// service, `adorable-analysis`, in production, and nothing else:
//   - the key file is read in-process and never printed; only its shape is
//     reported (type, project, account domain);
//   - it refuses a file that is not a service-account key for Rora's project,
//     and refuses while GOOGLE_VIDEO_INTELLIGENCE_API_KEY is set on the service;
//   - `skipDeploys: true`: the variable is stored without staging a change or
//     starting a deployment (restart the worker separately);
//   - afterwards it reads the variable back and says only whether it matches.
// Railway is reached with BUILD_RAILWAY_TOKEN from backend-logic/.env (GraphQL;
// the CLI crashes on this machine). Variable values other than the one it set
// are never read into output.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ID = "694d97d3-76cc-4fac-a1e0-1c376221b722"; // reasonable-integrity (production)
const ENVIRONMENT_ID = "85b92c97-449a-42ec-9919-0be2d81e43b8"; // production
const SERVICE_NAME = "adorable-analysis";
const VARIABLE = "RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON";
const MUST_BE_UNSET = "GOOGLE_VIDEO_INTELLIGENCE_API_KEY";
const EXPECTED_PROJECT = "project-4a46ffd6-fff3-469e-8c0";

function readEnvValue(key) {
  if (process.env[key] && process.env[key].trim()) return process.env[key].trim();
  try {
    const env = readFileSync(resolve(__dirname, "../.env"), "utf8");
    const m = env.match(new RegExp("^" + key + "=(.+)$", "m"));
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  } catch { /* no file */ }
  return null;
}

export function inspectKey(text) {
  let key;
  try { key = JSON.parse(text); } catch { throw new Error("the key file is not JSON"); }
  const problems = [];
  if (key?.type !== "service_account") problems.push("type is not service_account");
  if (key?.project_id !== EXPECTED_PROJECT) problems.push(`project is not ${EXPECTED_PROJECT}`);
  if (!String(key?.private_key || "").includes("PRIVATE KEY")) problems.push("no private key");
  if (!String(key?.client_email || "").endsWith(`@${EXPECTED_PROJECT}.iam.gserviceaccount.com`)) problems.push("account is not in the project");
  if (!key?.token_uri) problems.push("no token_uri");
  if (problems.length) throw new Error(`not a usable key: ${problems.join("; ")}`);
  return { type: key.type, project: key.project_id, accountDomain: key.client_email.split("@")[1] };
}

async function gql(token, query, variables = {}) {
  const res = await fetch("https://backboard.railway.com/graphql/v2", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "User-Agent": "rora-media-safety-release/1.0" },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.errors) throw new Error(`Railway GraphQL ${res.status}: ${(body.errors || []).map((e) => e.message).join("; ")}`);
  return body.data;
}

async function variablesOf(token, serviceId) {
  const data = await gql(token, "query($p:String!,$e:String!,$s:String!){ variables(projectId:$p, environmentId:$e, serviceId:$s) }",
    { p: PROJECT_ID, e: ENVIRONMENT_ID, s: serviceId });
  return data.variables || {};
}

export async function run(argv) {
  const args = { keyFile: null, confirm: null };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--key-file") args.keyFile = argv[++i];
    else if (argv[i] === "--confirm") args.confirm = argv[++i];
    else throw new Error(`unknown argument ${argv[i]}`);
  }
  if (!args.keyFile) throw new Error("--key-file <path> is required");
  const text = readFileSync(args.keyFile, "utf8");
  const shape = inspectKey(text);
  console.log(`key file: ${shape.type}, project ${shape.project}, account domain ${shape.accountDomain}`);

  const token = readEnvValue("BUILD_RAILWAY_TOKEN");
  if (!token) throw new Error("BUILD_RAILWAY_TOKEN not found (env or backend-logic/.env). Nothing done.");
  const data = await gql(token, "query($p:String!){ project(id:$p){ services{ edges{ node{ id name } } } } }", { p: PROJECT_ID });
  const service = data.project.services.edges.map((edge) => edge.node).find((node) => node.name === SERVICE_NAME);
  if (!service) throw new Error(`service ${SERVICE_NAME} not found. Nothing done.`);
  const before = await variablesOf(token, service.id);
  console.log(`service ${SERVICE_NAME}: ${VARIABLE} ${VARIABLE in before ? "set" : "unset"}; ${MUST_BE_UNSET} ${MUST_BE_UNSET in before ? "SET" : "unset"}`);
  if (MUST_BE_UNSET in before) throw new Error(`${MUST_BE_UNSET} is set on ${SERVICE_NAME}; remove it first (the old worker's unproven path). Nothing done.`);
  if (args.confirm !== SERVICE_NAME) {
    console.log(`dry run: pass --confirm ${SERVICE_NAME} to set ${VARIABLE} (skipDeploys). Nothing changed.`);
    return { changed: false };
  }
  await gql(token, `mutation($input: VariableCollectionUpsertInput!){ variableCollectionUpsert(input: $input) }`, {
    input: { projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID, serviceId: service.id, replace: false, skipDeploys: true, variables: { [VARIABLE]: text } },
  });
  const after = await variablesOf(token, service.id);
  const matches = after[VARIABLE] === text;
  console.log(`set ${VARIABLE} on ${SERVICE_NAME} (no deployment started): read back ${matches ? "matches the key file" : "DOES NOT MATCH"}`);
  console.log(`other variables on ${SERVICE_NAME}: ${Object.keys(after).length - 1} (unchanged count: ${Object.keys(before).length - (VARIABLE in before ? 1 : 0)})`);
  if (!matches) throw new Error("read-back mismatch");
  return { changed: true };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run(process.argv.slice(2)).catch((error) => {
    console.error(`✗ ${error.message}`);
    process.exit(1);
  });
}
