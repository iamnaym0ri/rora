import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { chromium } from "@playwright/test";
import { createServer as createViteServer } from "vite";

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve(server.address().port);
    });
  });
}

function closeHttp(server) {
  return new Promise((resolve) => {
    server.closeAllConnections?.();
    server.close(() => resolve());
  });
}

const backendEvidence = { streams: [], subscriptions: [], affinityConflicts: 0 };
let allowedOrigin = "";

const backend = createHttpServer((req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");
  const cors = {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Credentials": "true",
    Vary: "Origin",
  };

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      ...cors,
      "Access-Control-Allow-Headers": "Content-Type, X-CSRF-Token, X-Requested-With, X-Request-ID",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    });
    res.end();
    return;
  }

  if (req.method === "GET" && url.pathname === "/rora/realtime/v1/stream") {
    const streamNumber = backendEvidence.streams.length + 1;
    backendEvidence.streams.push({
      cookie: String(req.headers.cookie || ""),
      authorization: String(req.headers.authorization || ""),
      apikey: String(req.headers.apikey || ""),
      topics: String(url.searchParams.get("topics") || ""),
    });
    res.writeHead(200, {
      ...cors,
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    res.write(`event: ready\ndata: {"connectionId":"proof-connection-${streamNumber}"}\n\n`);
    return;
  }

  if (req.method === "POST" && url.pathname === "/rora/realtime/v1/subscriptions") {
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      let parsed = {};
      try { parsed = JSON.parse(body || "{}"); } catch { /* asserted below */ }
      backendEvidence.subscriptions.push({
        cookie: String(req.headers.cookie || ""),
        csrf: String(req.headers["x-csrf-token"] || ""),
        authorization: String(req.headers.authorization || ""),
        apikey: String(req.headers.apikey || ""),
        connectionId: parsed.connectionId || null,
        topics: Array.isArray(parsed.topics) ? parsed.topics : [],
      });
      // Simulate the load balancer sending a full-set sync to an instance that
      // does not own the SSE connection. The frozen client must reopen with the
      // full topic set on the URL, which is the no-affinity recovery contract.
      backendEvidence.affinityConflicts += 1;
      res.writeHead(409, { ...cors, "Content-Type": "application/json" });
      res.end(JSON.stringify({ code: "connection_not_found" }));
    });
    return;
  }

  res.writeHead(404, { ...cors, "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "not_found" }));
});

const backendPort = await listen(backend);
const backendOrigin = `http://127.0.0.1:${backendPort}`;
process.env.VITE_RORA_REALTIME = "1";
process.env.VITE_BACKEND_URL = backendOrigin;

const proofPlugin = {
  name: "private-plane-network-proof",
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (req.url === "/__private-plane-proof") {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end('<!doctype html><meta charset="utf-8"><script type="module" src="/__private-plane-proof.js"></script>');
        return;
      }
      if (req.url === "/__private-plane-proof.js") {
        res.setHeader("Content-Type", "application/javascript; charset=utf-8");
        res.end(`
          import {
            subscribeToInbox,
            subscribeToMessageSignals,
          } from "/src/main/lib/roraRealtimeAdapter.js";

          window.__privatePlaneProof = { inboxSignals: 0, unreadSignals: 0, subscriptions: [] };
          const inbox = subscribeToInbox({
            onInsert: () => {
              window.__privatePlaneProof.inboxSignals += 1;
              if (window.__privatePlaneProof.subscriptions.length === 0) {
                const unread = subscribeToMessageSignals({
                  onSignal: () => { window.__privatePlaneProof.unreadSignals += 1; },
                });
                window.__privatePlaneProof.subscriptions.push(unread);
              }
            },
          });
          window.__privatePlaneProof.inbox = inbox;
        `);
        return;
      }
      next();
    });
  },
};

const vite = await createViteServer({
  root: process.cwd(),
  appType: "custom",
  logLevel: "error",
  plugins: [proofPlugin],
  server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false },
});

let browser;
try {
  await vite.listen();
  const address = vite.httpServer.address();
  const frontendOrigin = `http://127.0.0.1:${address.port}`;
  allowedOrigin = frontendOrigin;

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  await context.addCookies([
    { name: "rora.sid", value: "proof-session", url: backendOrigin, sameSite: "Lax" },
    { name: "XSRF-TOKEN", value: "proof-csrf", url: backendOrigin, sameSite: "Lax" },
  ]);

  const page = await context.newPage();
  const requests = [];
  const sockets = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    requests.push({ origin: url.origin, path: url.pathname, resourceType: request.resourceType() });
  });
  page.on("websocket", (socket) => {
    const url = new URL(socket.url());
    sockets.push({ origin: url.origin, path: url.pathname });
  });

  await page.goto(`${frontendOrigin}/__private-plane-proof`);
  await page.waitForFunction(() => (
    window.__privatePlaneProof?.inboxSignals >= 2
    && window.__privatePlaneProof?.unreadSignals >= 1
    && window.__privatePlaneProof?.subscriptions?.length === 1
  ));
  await page.waitForFunction(() => performance.getEntriesByType("resource")
    .some((entry) => entry.name.includes("/rora/realtime/v1/subscriptions")));

  assert.equal(backendEvidence.streams.length, 2, "409 did not reopen the Rora SSE stream");
  for (const stream of backendEvidence.streams) {
    assert.match(stream.cookie, /rora\.sid=proof-session/);
    assert.equal(stream.authorization, "", "SSE sent a bearer credential");
    assert.equal(stream.apikey, "", "SSE sent a provider API key");
  }
  assert.equal(backendEvidence.streams[0].topics, "inbox");
  assert.deepEqual(backendEvidence.streams[1].topics.split(",").sort(), ["inbox", "messages.unread"]);

  assert.equal(backendEvidence.subscriptions.length, 1, "expected one full-set subscription sync");
  const sync = backendEvidence.subscriptions[0];
  assert.match(sync.cookie, /rora\.sid=proof-session/);
  assert.equal(sync.csrf, "proof-csrf");
  assert.equal(sync.authorization, "", "subscription POST sent a bearer credential");
  assert.equal(sync.apikey, "", "subscription POST sent a provider API key");
  assert.equal(sync.connectionId, "proof-connection-1");
  assert.deepEqual(sync.topics.sort(), ["inbox", "messages.unread"]);
  assert.equal(backendEvidence.affinityConflicts, 1);

  const directProviderRequests = requests.filter(({ origin, path }) => (
    /\.supabase\.co$/i.test(new URL(origin).hostname)
    || /data\.rorasocial\.com$/i.test(new URL(origin).hostname)
    || path.startsWith("/storage/v1/object/")
    || (path.startsWith("/realtime/v1") && origin !== backendOrigin)
  ));
  const providerSockets = sockets.filter(({ origin }) => /\.supabase\.co$/i.test(new URL(origin).hostname));
  const sseRequests = requests.filter(({ origin, path, resourceType }) => (
    origin === backendOrigin
    && path === "/rora/realtime/v1/stream"
    && resourceType === "eventsource"
  ));

  assert.equal(directProviderRequests.length, 0, "browser made a direct provider data-plane request");
  assert.equal(providerSockets.length, 0, "browser opened a provider websocket");
  assert.equal(sseRequests.length, 2, "expected initial and 409-recovery EventSource requests");

  const sanitized = {
    roraEventSources: sseRequests.length,
    roraSubscriptionPosts: requests.filter(({ origin, path }) => (
      origin === backendOrigin && path === "/rora/realtime/v1/subscriptions"
    )).length,
    directProviderRequests: directProviderRequests.length,
    providerWebSockets: providerSockets.length,
    affinity409Recoveries: backendEvidence.affinityConflicts,
    credentials: "session-cookie + CSRF; no bearer/apikey",
  };
  console.log(`Realtime browser network proof passed: ${JSON.stringify(sanitized)}`);
} finally {
  await browser?.close();
  await vite.close();
  await closeHttp(backend);
}
