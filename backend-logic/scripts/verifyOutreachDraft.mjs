/**
 * A2a verification harness (Track A / A2c, P0) — OPERATOR-RUN.
 *
 * Drives the real HTTP API as the operator to prove the A2a outreach path
 * works end to end against real model providers and the production database,
 * which no test can do: tests mock both.
 *
 *   node scripts/verifyOutreachDraft.mjs --dry-run   # print the plan, write nothing
 *   node scripts/verifyOutreachDraft.mjs --build     # one draft per recipe; prints the links
 *   node scripts/verifyOutreachDraft.mjs --check     # assert each draft is absent everywhere
 *   node scripts/verifyOutreachDraft.mjs --cleanup   # discard them; prove the links die
 *
 * `--build --check --cleanup` together run the whole pass in one go.
 *
 * ENVIRONMENT
 *   RORA_VERIFY_BASE_URL        default https://api.rorasocial.com
 *   AUTH_ACCOUNT_USERNAME       the OPERATOR account (must be in
 *   AUTH_ACCOUNT_PASSWORD       RORA_OUTREACH_OPERATOR_USER_IDS)
 *   RORA_VERIFY_VISITOR_USERNAME  optional second, NON-operator account. Without
 *   RORA_VERIFY_VISITOR_PASSWORD  it, visitor-side surfaces are SKIPPED, not passed.
 *   RORA_VERIFY_RUN_FILE        default scripts/.outreach-verify-run.json
 *
 * WHY IT IS SAFE TO RUN
 * - It writes only what it creates: three invite-only draft Verses, discarded
 *   again by `--cleanup`. Draft Verses are hidden everywhere by A2a's guard.
 * - Every write checks the run file first and refuses any draft it did not
 *   create, so it can never discard a real outreach draft.
 * - `--dry-run` sends no request that writes.
 * - An assertion it cannot evaluate is a FAILURE, never a pass.
 *
 * This script is deliberately NOT run by the executor: it writes product data.
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  RESULT, isRunId, makeVerifier, newRunId, newRunState, readRunState, summarise,
} from "./lib/outreachVerification.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const BASE = (process.env.RORA_VERIFY_BASE_URL || "https://api.rorasocial.com").replace(/\/+$/, "");
const RUN_FILE = process.env.RORA_VERIFY_RUN_FILE || resolve(HERE, ".outreach-verify-run.json");

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const wants = {
  build: args.has("--build"),
  check: args.has("--check"),
  cleanup: args.has("--cleanup"),
};
if (!wants.build && !wants.check && !wants.cleanup && !dryRun) {
  console.error("nothing to do: pass --build, --check, --cleanup or --dry-run (see the header)");
  process.exit(2);
}
if (dryRun && !wants.build && !wants.check && !wants.cleanup) {
  wants.build = wants.check = wants.cleanup = true;
}

function envValue(key) {
  if (process.env[key]?.trim()) return process.env[key].trim();
  try {
    const file = readFileSync(resolve(HERE, "../.env"), "utf8");
    return file.match(new RegExp(`^${key}=(.+)$`, "m"))?.[1]?.trim() || "";
  } catch { return ""; }
}

/** A cookie jar with the double-submit CSRF header the browser sends. */
class Session {
  constructor(name) { this.name = name; this.cookies = new Map(); }
  header() { return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "); }
  absorb(response) {
    for (const raw of response.headers.getSetCookie?.() || []) {
      const [pair] = raw.split(";");
      const at = pair.indexOf("=");
      if (at > 0) this.cookies.set(pair.slice(0, at).trim(), pair.slice(at + 1).trim());
    }
  }
  async request(method, path, body) {
    const response = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(this.cookies.size ? { Cookie: this.header() } : {}),
        ...(this.cookies.has("XSRF-TOKEN") ? { "x-csrf-token": this.cookies.get("XSRF-TOKEN") } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "manual",
    });
    this.absorb(response);
    const text = await response.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not json */ }
    return { status: response.status, json };
  }
}

async function signIn(label, userKey, passKey) {
  const identifier = envValue(userKey);
  const password = envValue(passKey);
  if (!identifier || !password) return null;
  const session = new Session(label);
  // The CSRF cookie is minted by /rora/main/csrf; /health sits above that
  // middleware and never mints one, so logging in without this returns 403.
  await session.request("GET", "/rora/main/csrf");
  const login = await session.request("POST", "/rora/main/login", { identifier, password });
  if (login.status < 200 || login.status >= 300) {
    throw new Error(`${label} sign-in failed: HTTP ${login.status}${login.json?.code ? ` ${login.json.code}` : ""}`);
  }
  // Login answers 200 with `twoFactorRequired` when 2FA is on; the session is
  // only issued by the verify step.
  if (login.json?.twoFactorRequired) {
    const code = envValue(label === "operator" ? "RORA_VERIFY_2FA_CODE" : "RORA_VERIFY_VISITOR_2FA_CODE");
    if (!code) {
      throw new Error(`${label} needs a 2FA code: set ${label === "operator" ? "RORA_VERIFY_2FA_CODE" : "RORA_VERIFY_VISITOR_2FA_CODE"} to a fresh code and re-run`);
    }
    const verify = await session.request("POST", "/rora/main/auth/2fa/verify", { code });
    if (verify.status < 200 || verify.status >= 300 || verify.json?.successful === false) {
      throw new Error(`${label} 2FA verification failed: HTTP ${verify.status}${verify.json?.code ? ` ${verify.json.code}` : ""}`);
    }
  }
  if (!session.cookies.has("connect.sid")) {
    throw new Error(`${label} sign-in returned no session cookie`);
  }
  const me = await session.request("GET", "/rora/main/me");
  const userId = Number(me.json?.id ?? me.json?.user?.id);
  if (!Number.isInteger(userId) || userId <= 0) throw new Error(`${label} session did not resolve to a user`);
  return { session, userId };
}

function loadState() {
  if (!existsSync(RUN_FILE)) return null;
  try { return readRunState(readFileSync(RUN_FILE, "utf8")); } catch (error) {
    throw new Error(`run file at ${RUN_FILE} is unreadable (${error.message}). Move it aside and start a new run.`);
  }
}

function saveState(state) {
  mkdirSync(dirname(RUN_FILE), { recursive: true });
  writeFileSync(RUN_FILE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  try { chmodSync(RUN_FILE, 0o600); } catch { /* best effort */ }
}

const ICON = { [RESULT.PASS]: "✓", [RESULT.FAIL]: "✗", [RESULT.SKIP]: "~" };
function print(results) {
  for (const row of results) console.log(`  ${ICON[row.result] || "?"} ${row.label}${row.detail ? ` — ${row.detail}` : ""}`);
}

async function main() {
  console.log(`A2a outreach verification · ${BASE}${dryRun ? " · DRY RUN (writes nothing)" : ""}\n`);

  // A dry run signs in to NOTHING. Logging in would create a session row, and
  // "writes nothing" has to mean nothing.
  const operator = dryRun ? null : await signIn("operator", "AUTH_ACCOUNT_USERNAME", "AUTH_ACCOUNT_PASSWORD");
  if (!operator && !dryRun) throw new Error("AUTH_ACCOUNT_USERNAME / AUTH_ACCOUNT_PASSWORD are required");
  const visitor = dryRun
    ? null
    : await signIn("visitor", "RORA_VERIFY_VISITOR_USERNAME", "RORA_VERIFY_VISITOR_PASSWORD")
      .catch((error) => { console.log(`  ~ visitor session unavailable — ${error.message}`); return null; });
  const anon = new Session("anon");
  if (dryRun) {
    console.log(`  credentials: ${envValue("AUTH_ACCOUNT_USERNAME") ? "operator present" : "OPERATOR MISSING"}`
      + ` · ${envValue("RORA_VERIFY_VISITOR_USERNAME") ? "visitor present" : "no visitor (those surfaces would be skipped)"}`);
    console.log("  no request is sent in a dry run, not even sign-in\n");
  }

  if (operator) console.log(`  operator user ${operator.userId}${visitor ? ` · visitor user ${visitor.userId}` : " · no visitor session"}\n`);

  const http = dryRun ? {} : {
    ...(operator ? { operator: (m, p, b) => operator.session.request(m, p, b) } : {}),
    ...(visitor ? { visitor: (m, p, b) => visitor.session.request(m, p, b) } : {}),
    anon: (m, p, b) => anon.request(m, p, b),
  };

  let state = loadState();
  if (wants.build || !state) {
    if (state && state.drafts.length && !dryRun) {
      throw new Error(`run ${state.runId} still has ${state.drafts.length} draft(s) in ${RUN_FILE}. Run --cleanup first.`);
    }
    state = newRunState(newRunId());
  }
  if (!isRunId(state.runId)) throw new Error("refusing to act without a valid run id");
  console.log(`  run ${state.runId}\n`);

  const verifier = makeVerifier({
    http,
    state,
    dryRun,
    context: {
      operatorUserId: operator?.userId ?? (dryRun ? "<operator-user-id>" : undefined),
      visitorUserId: visitor?.userId ?? (dryRun ? "<visitor-user-id>" : undefined),
    },
  });
  const all = [];

  if (wants.build) {
    console.log("BUILD — one draft per recipe, through the normal route");
    const results = await verifier.build();
    if (!dryRun) saveState(state);
    print(results);
    all.push(...results);
    for (const row of results) {
      if (row.draft) console.log(`      link: ${BASE.replace("api.", "")}${row.draft.previewPath}`);
    }
    console.log("");
  }

  if (wants.check) {
    console.log("CHECK — every surface that lists Verses must not show these drafts");
    const results = await verifier.check();
    print(results);
    all.push(...results);
    console.log("");
  }

  if (wants.cleanup) {
    console.log("CLEANUP — discard this run's drafts and prove each link dies");
    const results = await verifier.cleanup();
    print(results);
    all.push(...results);
    if (!dryRun && results.every((row) => row.result !== RESULT.FAIL)) {
      rmSync(RUN_FILE, { force: true });
      console.log(`  run file removed (${RUN_FILE})`);
    }
    console.log("");
  }

  const totals = summarise(all);
  console.log(`${totals.pass} passed · ${totals.fail} failed · ${totals.skip} skipped`);
  if (totals.fail) {
    console.log("failed:");
    for (const label of totals.failed) console.log(`  - ${label}`);
  }
  if (!dryRun && state.drafts.length && !wants.cleanup) {
    console.log(`\nThis run's drafts are still live. Discard them with:\n  node scripts/verifyOutreachDraft.mjs --cleanup`);
  }
  process.exit(totals.fail > 0 ? 1 : 0);
}

main().catch((error) => {
  console.error(`verification failed to run: ${error.message}`);
  process.exit(1);
});
