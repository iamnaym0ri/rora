// R7 — THE PRODUCTION-STYLE STATIC / DOCUMENT / API BOUNDARY.
//
// The real `attachPrivPortal` wiring, the real built artifact from
// `priv-portal-dist`, and a real HTTP server on an ephemeral port. No
// production database, no scheduler, no provider: the API side is a stub
// router, because what is under test is the BOUNDARY, not the handlers.
//
// This is the check the recon's F-02 needed and did not have: a classifier
// decision made in a unit test is not evidence that the mount serves it.
//
// Run with:  node --test tests/privPortalProductionBoundary.test.mjs

import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(HERE, "../priv-portal-dist");

const { default: express } = await import("express");
const { attachPrivPortal } = await import("../moderationArch/privilege/privPortalMount.js");

const TOKEN = "boundary-test-token";
let server;
let base;

test.before(async () => {
  const app = express();
  const api = express.Router();
  api.get("/auth/me", (req, res) => res.json({ account: { tier: "root" }, availableActions: [] }));
  api.get("/stream", (req, res) => {
    res.set({ "Content-Type": "text/event-stream" });
    res.write("event: hello\ndata: {}\n\n");
    res.end();
  });
  api.get("/control-plane/systems/:systemId", (req, res) => res.json({ systemId: req.params.systemId }));

  attachPrivPortal(app, { portalBasePath: `/p/${TOKEN}`, distDir: DIST, router: api });
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => server?.close());

async function get(pathname, headers = {}) {
  const response = await fetch(`${base}${pathname}`, {
    headers: { Accept: "text/html,application/xhtml+xml", ...headers },
    redirect: "manual",
  });
  return { status: response.status, type: response.headers.get("content-type") || "", body: await response.text() };
}

test("the built artifact exists and is what the mount serves", () => {
  assert.ok(fs.existsSync(path.join(DIST, "index.html")), "no index.html in priv-portal-dist");
  const assets = fs.readdirSync(path.join(DIST, "assets"));
  assert.ok(assets.some((name) => name.endsWith(".js")), "no JS bundle");
  assert.ok(assets.some((name) => name.endsWith(".css")), "no stylesheet");
});

test("the document route serves the SPA with a rewritten base href", async () => {
  const response = await get(`/p/${TOKEN}/dashboard`);
  assert.equal(response.status, 200);
  assert.match(response.type, /text\/html/);
  // The base must point at the CONCEALED mount, not at "/", or every relative
  // asset request escapes the portal.
  assert.match(response.body, new RegExp(`<base[^>]*href="/p/${TOKEN}/"`));
});

test("a DOTTED system id reaches the SPA — F-02, through the real mount", async () => {
  // This is the finding: `path.extname()` classified every dotted control-plane
  // system id as a static asset, so the SPA shell was never served and the
  // route 500'd.
  const response = await get(`/p/${TOKEN}/control-plane/systems/postgres.primary`);
  assert.equal(response.status, 200);
  assert.match(response.type, /text\/html/);
});

test("an API path reaches the router, not the shell", async () => {
  const response = await fetch(`${base}/p/${TOKEN}/auth/me`, { headers: { Accept: "application/json" } });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") || "", /application\/json/);
});

test("the stream route reaches the router as an event stream", async () => {
  const response = await fetch(`${base}/p/${TOKEN}/stream`, { headers: { Accept: "text/event-stream" } });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") || "", /text\/event-stream/);
});

test("a real asset is served, and a MISSING one 404s rather than getting the shell", async () => {
  const assets = fs.readdirSync(path.join(DIST, "assets"));
  const bundle = assets.find((name) => name.endsWith(".js"));
  const present = await get(`/p/${TOKEN}/assets/${bundle}`, { Accept: "*/*" });
  assert.equal(present.status, 200);

  // A missing asset answered with the HTML shell is the failure that turns a
  // deploy mismatch into a blank page with a syntax error in the console.
  const missing = await get(`/p/${TOKEN}/assets/index-DOESNOTEXIST.js`, { Accept: "*/*" });
  assert.equal(missing.status, 404);
  // The defect guarded against is serving the SPA SHELL for a missing asset —
  // the browser would then parse HTML as JavaScript and show a blank page with
  // a syntax error. Express's own 404 page is HTML too, so the assertion is
  // about the SHELL specifically, not about HTML.
  assert.doesNotMatch(missing.body, /<base[^>]*data-portal-base/);
  assert.doesNotMatch(missing.body, /<div id="root"/);
  assert.doesNotMatch(missing.body, /<script[^>]+src=/);
});

test("raw path traversal is refused at the byte level", async () => {
  // `fetch` normalises `..` out of a URL, so this has to go over a raw socket
  // or it proves nothing — the first version of this check did not, and
  // "passed" without ever sending the sequence.
  const port = server.address().port;
  const raw = await new Promise((resolve, reject) => {
    const socket = net.connect(port, "127.0.0.1", () => {
      socket.write(`GET /p/${TOKEN}/assets/../../../../etc/passwd HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n`);
    });
    let data = "";
    socket.on("data", (chunk) => { data += chunk.toString(); });
    socket.on("end", () => resolve(data));
    socket.on("error", reject);
  });
  const status = Number.parseInt(raw.split(" ")[1], 10);
  assert.ok(status === 400 || status === 404, `traversal answered ${status}`);
  assert.doesNotMatch(raw, /root:x:0:0/);
});

test("a malformed percent-encoding is refused, not decoded into a path", async () => {
  const port = server.address().port;
  const raw = await new Promise((resolve, reject) => {
    const socket = net.connect(port, "127.0.0.1", () => {
      socket.write(`GET /p/${TOKEN}/assets/%2e%2e%2f%2e%2e%2fetc/passwd HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n`);
    });
    let data = "";
    socket.on("data", (chunk) => { data += chunk.toString(); });
    socket.on("end", () => resolve(data));
    socket.on("error", reject);
  });
  assert.doesNotMatch(raw, /root:x:0:0/);
});

test("the production artifact carries no secret, fixture backdoor or harness entry point", () => {
  const assets = fs.readdirSync(path.join(DIST, "assets"));
  const bundle = fs.readFileSync(path.join(DIST, "assets", assets.find((name) => name.endsWith(".js"))), "utf8");

  const forbidden = [
    // A credential of any kind.
    "SUPABASE_SERVICE_ROLE_KEY", "service_role", "eyJhbGciOi", "REDIS_URL", "PRIV_PORTAL_TOKEN",
    // The recon and repair harnesses.
    "recon-token", "boundary-test-token", "installMock", "fixtures.mjs", "__r6Labels",
  ];
  const found = forbidden.filter((needle) => bundle.includes(needle));
  assert.deepEqual(found, [], `the bundle contains: ${found.join(", ")}`);

  // `RESEND_API_KEY` appears as a LABEL on the readiness screen. Its value must
  // not: assert the string is never followed by an assignment.
  assert.doesNotMatch(bundle, /RESEND_API_KEY["']?\s*[:=]\s*["'][^"']{8,}/);
});
