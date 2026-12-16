import { spawn } from "node:child_process"; import { readFileSync, writeFileSync, openSync, existsSync } from "node:fs"; import { randomBytes } from "node:crypto";
const D = process.env.HOME + "/rora-workload-3009", WT = "/home/iamnaym0ri/rora-release-2219n/wt/backend-logic"; const s = JSON.parse(readFileSync(D + "/stack.json"));
const { generateKeyMaterial } = await import(WT + "/shared/protectedData.js");
const ENVF = D + "/appenv.json";
if (!existsSync(ENVF)) writeFileSync(ENVF, JSON.stringify({ NODE_ENV: "test", LOG_LEVEL: "warn", PORT: "45090", RORA_REALTIME_ENABLED: "true", SUPABASE_URL: "http://stack.local", SUPABASE_SERVICE_ROLE_KEY: s.service, SUPABASE_ANON_KEY: s.anon,
  SESSION_SECRET: randomBytes(32).toString("base64url"), RORA_DATA_KEY_ACTIVE: "k1", RORA_DATA_KEY_K1: generateKeyMaterial(), RORA_INDEX_KEY_ACTIVE: "k1", RORA_INDEX_KEY_K1: generateKeyMaterial(), RORA_VERIFIER_KEY_ACTIVE: "k1", RORA_VERIFIER_KEY_K1: generateKeyMaterial(),
  RORA_PROTECTED_FIELDS: "dual", RORA_PROTECTED_CONVERSATIONS: "dual", CLOUDFLARE_PURGE_TOKEN: "proof-only", CLOUDFLARE_ZONE_ID: "0123456789abcdef0123456789abcdef", RORA_PUBLIC_MEDIA_ORIGIN: "https://api.rorasocial.com",
  DATABASE_URL: `postgres://supabase_admin@${s.pgHost}:5432/app`, REDIS_URL: s.redis, RORA_OBSERVER_IN_PROCESS: "false", RORA_ACCOUNT_LIFECYCLE_SCHEDULER: "false", DISABLE_PLATFORM_TELEMETRY_WRITERS: "1",
  WL_REST: s.rest, WL_CTL: "45091", WL_ALLOWED: ["localhost", "127.0.0.1", s.pgHost, new URL(s.rest).hostname, new URL(s.redis).hostname].join(",") }, null, 1), { mode: 0o600 });
const env = { PATH: process.env.PATH, HOME: "/nonexistent", ...JSON.parse(readFileSync(ENVF)) };
const log = openSync(D + "/app.log", "w", 0o600);
const p = spawn(process.execPath, ["--import", D + "/preload.mjs", "server.js"], { cwd: WT, env, stdio: ["ignore", log, log], detached: true }); p.unref(); writeFileSync(D + "/app.pid", String(p.pid)); console.log("pid", p.pid);
