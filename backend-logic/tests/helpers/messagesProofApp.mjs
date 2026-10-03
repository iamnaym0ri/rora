// The real Main and realtime routers in an Express app over a messages proof
// stack (messagesProofStack.mjs), for node:test proofs run with
// --experimental-test-module-mocks.
//
// Doubled: requireAuth only (it needs the legal, age and lifecycle records of a
// signed-up account; the double keeps its one rule -- no session user, no
// route). Everything the messaging routes do after it is the real code: the
// services, the model, the realtime hub and SSE stream, PostgREST and the
// database's own triggers. Egress is refused except to the proof's own server,
// gateway and PostgREST. Sign-in is not under test: POST /test/login mints a
// session for an account id.

import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

/** Which server tree a proof ran: HEAD, and whether anything was uncommitted. */
export function proofProvenance() {
  const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
  return { serverCommit: git("rev-parse", "HEAD"), uncommittedFiles: git("status", "--porcelain", "--untracked-files=no").split("\n").filter(Boolean).length };
}

export async function proofEnvironment(stack) {
  const { generateKeyMaterial, resetKeyringCache } = await import("../../shared/protectedData.js");
  Object.assign(process.env, {
    NODE_ENV: "test", LOG_LEVEL: process.env.RORA_PROOF_LOG_LEVEL || "silent", RORA_REALTIME_ENABLED: "true",
    SUPABASE_URL: stack.supabaseUrl, SUPABASE_SERVICE_ROLE_KEY: stack.serviceKey, SUPABASE_ANON_KEY: stack.anonKey,
    SESSION_SECRET: randomBytes(32).toString("base64url"),
    RORA_DATA_KEY_ACTIVE: "k1", RORA_DATA_KEY_K1: generateKeyMaterial(), RORA_INDEX_KEY_ACTIVE: "k1", RORA_INDEX_KEY_K1: generateKeyMaterial(),
    RORA_VERIFIER_KEY_ACTIVE: "k1", RORA_VERIFIER_KEY_K1: generateKeyMaterial(),
    // Production's gearbox (protected-data handoff): both copies are written.
    RORA_PROTECTED_FIELDS: "dual", RORA_PROTECTED_CONVERSATIONS: "dual",
    CLOUDFLARE_PURGE_TOKEN: "proof-only", CLOUDFLARE_ZONE_ID: "0123456789abcdef0123456789abcdef", RORA_PUBLIC_MEDIA_ORIGIN: "https://api.rorasocial.com",
  });
  delete process.env.REDIS_URL;
  resetKeyringCache();
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input?.url || input));
    if (url.hostname === "api.cloudflare.com") return new Response(JSON.stringify({ success: true }), { status: 200, headers: { "content-type": "application/json" } });
    if (!["127.0.0.1", "localhost"].includes(url.hostname) && !String(stack.restUrl).includes(url.hostname)) throw new Error(`proof egress refused: ${url.hostname}`);
    return realFetch(input, init);
  };
}

export function mockRequireAuth(mock) {
  mock.module(new URL("../../middlewares/requireAuth.js", import.meta.url).href, {
    defaultExport: async function requireAuthDouble(req, res, next) {
      const user = req.session?.user;
      if (!user?.id) return res.status(401).json({ code: "unauthorized" });
      req.user = user;
      return next();
    },
  });
}

/** Start the app. `beforeRouters(app)` may add middleware ahead of the routers. */
export async function startMessagesApp({ beforeRouters = null } = {}) {
  const { default: express } = await import("express");
  const { default: session } = await import("express-session");
  const { default: cookieParser } = await import("cookie-parser");
  const { default: mainRouter } = await import("../../roraArch/mainController.js");
  const { default: realtimeRouter } = await import("../../realtimeArch/realtimeRoutes.js");
  const app = express();
  app.use(cookieParser());
  app.use(session({ name: "connect.sid", secret: process.env.SESSION_SECRET, resave: false, saveUninitialized: false,
    cookie: { httpOnly: true, secure: false, sameSite: "lax" } }));
  app.use(express.json());
  app.post("/test/login", (req, res) => req.session.regenerate((error) => {
    if (error) return res.status(500).json({ code: "login_failed" });
    req.session.user = { id: Number(req.body.userId) };
    return res.json({ ok: true });
  }));
  beforeRouters?.(app);
  app.use("/rora/main", mainRouter);
  app.use("/rora/realtime", realtimeRouter);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  return { server, base: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections?.(); server.close(); } };
}

/** Synthetic people and conversations on the clone (ids far above the template's). */
export function proofPeople(stack, { firstPerson = 9_420_001, firstThread = 9_420_001 } = {}) {
  let nextPerson = firstPerson; let nextThread = firstThread;
  return {
    async person(label) {
      const id = nextPerson++;
      await stack.query("INSERT INTO rora(id, username, name, email, password, birth_date) VALUES ($1, $2, $3, $4, 'synthetic', '1990-01-01')",
        [id, `${label}-${id}`, `${label} proofperson`, `${label}-${id}@example.invalid`]);
      return id;
    },
    async thread(kind, members) {
      const id = nextThread++;
      await stack.query("INSERT INTO main_message_threads(id, kind, title) OVERRIDING SYSTEM VALUE VALUES ($1, $2, $3)", [id, kind, kind === "group" ? "Proof group" : null]);
      for (const member of members) {
        await stack.query("INSERT INTO main_message_participants(thread_id, user_id, role, last_read_at) VALUES ($1, $2, $3, now() - interval '1 hour')",
          [id, member, kind === "group" && member === members[0] ? "owner" : "member"]);
      }
      return id;
    },
  };
}
