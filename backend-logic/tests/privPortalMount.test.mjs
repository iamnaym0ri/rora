/**
 * R0 / F-02 — isolated integration test of the portal mount.
 *
 * This exercises the PRODUCTION wiring (`attachPrivPortal`, the same function
 * `routes.js` calls) over a real Express app and real HTTP, with:
 *   · a stub privilege router — no session store, no Supabase, no assertCan
 *   · a temporary dist directory — no dependency on a build having been run
 *   · no server.js, so no observer, no automation cycle, no workers
 *
 * It answers the question the unit test cannot: does the ORDER of the three
 * mounts actually deliver each classification to the right handler, and does a
 * missing asset really 404 rather than falling through to the SPA shell.
 */

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { attachPrivPortal } from "../moderationArch/privilege/privPortalMount.js";

const TOKEN = "test-portal-token";
const BASE = `/p/${TOKEN}`;

let server;
let origin;
let distDir;
/** Every path the stub privilege router was handed, in order. */
const routerHits = [];

before(async () => {
  distDir = fs.mkdtempSync(path.join(os.tmpdir(), "priv-portal-dist-"));
  fs.mkdirSync(path.join(distDir, "assets"));
  fs.writeFileSync(
    path.join(distDir, "index.html"),
    '<!doctype html><html><head><base data-portal-base="true" href="/" /><title>Privileged Access</title></head><body><div id="root"></div></body></html>',
  );
  fs.writeFileSync(path.join(distDir, "assets", "index-abc123.js"), "console.log('bundle');\n");

  const app = express();
  attachPrivPortal(app, {
    portalBasePath: BASE,
    distDir,
    // Stub: records the hit and answers, so a 200 here proves the request was
    // classified as `api` and handed to the router — nothing more.
    router: (req, res) => {
      routerHits.push(`${req.method} ${req.path}`);
      res.status(200).json({ routedToPrivilegeRouter: true, path: req.path });
    },
  });
  app.use("/p", (_req, res) => res.status(404).json({ error: "Not found" }));

  await new Promise((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(distDir, { recursive: true, force: true });
});

const NAV_HEADERS = { accept: "text/html,application/xhtml+xml", "sec-fetch-dest": "document", "sec-fetch-mode": "navigate" };
const XHR_HEADERS = { accept: "application/json", "x-requested-with": "XMLHttpRequest" };

async function get(pathname, headers = NAV_HEADERS) {
  const res = await fetch(`${origin}${pathname}`, { headers, redirect: "manual" });
  return { status: res.status, type: res.headers.get("content-type") || "", cacheControl: res.headers.get("cache-control"), body: await res.text() };
}

describe("dotted system ids reach their handlers over real HTTP (F-02)", () => {
  const DOTTED = ["postgres.primary", "supabase.postgrest", "redis.rate_limit", "worker.embed", "deploy.environment"];

  test("the document request serves the SPA shell", async () => {
    for (const id of DOTTED) {
      const res = await get(`${BASE}/control-plane/systems/${id}`);
      assert.equal(res.status, 200, `${id}: expected the shell, got ${res.status}`);
      assert.match(res.type, /text\/html/);
      assert.equal(res.cacheControl, "private, no-store");
      assert.match(res.body, /<div id="root">/);
      // The base href must be rewritten to the concealed portal path.
      assert.match(res.body, new RegExp(`href="${BASE}/"`));
    }
  });

  test("the API request reaches the privilege router", async () => {
    for (const id of DOTTED) {
      const res = await get(`${BASE}/control-plane/systems/${id}`, XHR_HEADERS);
      assert.equal(res.status, 200, `${id}: expected the router, got ${res.status}`);
      assert.match(res.type, /application\/json/);
      assert.equal(JSON.parse(res.body).routedToPrivilegeRouter, true);
    }
  });
});

describe("static assets", () => {
  test("a real asset is served from disk, not by the router or the shell", async () => {
    const before = routerHits.length;
    const res = await get(`${BASE}/assets/index-abc123.js`, { accept: "*/*" });
    assert.equal(res.status, 200);
    assert.match(res.body, /console\.log/);
    assert.equal(routerHits.length, before, "a static asset must not reach the privilege router");
  });

  test("a MISSING asset 404s and is never answered with the shell", async () => {
    for (const asset of ["/assets/does-not-exist.js", "/assets/missing.css", "/nope.js"]) {
      const res = await get(`${BASE}${asset}`, NAV_HEADERS);
      assert.equal(res.status, 404, `${asset}: expected 404, got ${res.status}`);
      assert.doesNotMatch(res.body, /<div id="root">/, `${asset}: received the SPA shell`);
    }
  });
});

describe("boundaries that must hold", () => {
  // `fetch` normalises `.` and `..` out of a URL before it leaves the client, so
  // a normalised request is indistinguishable from the plain path and proves
  // nothing. An attacker sends the raw bytes; so does this.
  test("raw traversal never escapes the dist directory or reaches the router", async () => {
    const rawGet = (rawPath) => new Promise((resolve, reject) => {
      const socket = net.connect(server.address().port, "127.0.0.1", () => {
        socket.write(
          `GET ${rawPath} HTTP/1.1\r\nHost: 127.0.0.1\r\n`
          + "Accept: text/html\r\nSec-Fetch-Dest: document\r\nConnection: close\r\n\r\n",
        );
      });
      let data = "";
      socket.setTimeout(5000, () => { socket.destroy(); reject(new Error("timeout")); });
      socket.on("data", (chunk) => { data += chunk.toString("utf8"); });
      socket.on("end", () => resolve(data));
      socket.on("error", reject);
    });

    const before = routerHits.length;
    for (const rawPath of [
      `${BASE}/assets/../../../etc/passwd`,
      `${BASE}/../../etc/passwd`,
      `${BASE}/./dashboard`,
      `${BASE}/assets/%2e%2e%2f%2e%2e%2fetc%2fpasswd`,
      `${BASE}/control-plane/../../../etc/passwd`,
    ]) {
      const raw = await rawGet(rawPath);
      assert.doesNotMatch(raw, /root:x:/, `${rawPath}: served a system file`);
      assert.doesNotMatch(raw, /<div id="root">/, `${rawPath}: served the SPA shell`);
      assert.match(raw, /^HTTP\/1\.1 (301|400|403|404|500)/, `${rawPath}: unexpected status line`);
    }
    assert.equal(routerHits.length, before, "a traversal path reached the privilege router");
  });

  test("a path outside the allowlist never reaches the privilege router", async () => {
    const before = routerHits.length;
    for (const p of ["/users/5101/nuke", "/control-plane/operations/x/delete", "/not-a-route"]) {
      await get(`${BASE}${p}`, XHR_HEADERS);
    }
    assert.equal(routerHits.length, before, "an unallowlisted path reached the privilege router");
  });

  test("a mutating call on an allowlisted path reaches the router", async () => {
    const res = await fetch(`${origin}${BASE}/actions/remove`, {
      method: "POST", headers: { "content-type": "application/json", ...XHR_HEADERS }, body: "{}",
    });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).routedToPrivilegeRouter, true);
  });

  test("an ordinary SPA route still serves the shell", async () => {
    for (const p of ["/dashboard", "/queue", "/users/5101", "/control-plane/intelligence/economics"]) {
      const res = await get(`${BASE}${p}`);
      assert.equal(res.status, 200, `${p}: expected the shell, got ${res.status}`);
      assert.match(res.body, /<div id="root">/);
    }
  });

  test("a request to a different token is not served by this mount", async () => {
    const res = await get("/p/some-other-token/dashboard");
    assert.equal(res.status, 404);
    assert.doesNotMatch(res.body, /<div id="root">/);
  });

  test("a non-GET navigation to an unallowlisted path is not given the shell", async () => {
    const res = await fetch(`${origin}${BASE}/dashboard`, { method: "POST", headers: NAV_HEADERS });
    assert.equal(res.status, 404);
    assert.doesNotMatch(await res.text(), /<div id="root">/);
  });
});
