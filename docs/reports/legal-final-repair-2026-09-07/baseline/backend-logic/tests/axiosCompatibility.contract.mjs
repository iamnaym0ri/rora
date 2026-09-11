#!/usr/bin/env node

import assert from "node:assert/strict";
import http from "node:http";
import axios from "axios";

let passed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
  } catch (error) {
    failures.push(`${name}: ${error?.stack || error}`);
  }
}

const server = http.createServer((req, res) => {
  if (req.url === "/headers") {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({
      authorization: req.headers.authorization,
      csrf: req.headers["x-csrf-token"],
      cookie: req.headers.cookie,
    }));
    return;
  }
  if (req.url === "/retry") {
    res.statusCode = 429;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Retry-After", "7");
    res.end(JSON.stringify({ code: "RATE_LIMITED" }));
    return;
  }
  if (req.url === "/redirect") {
    res.statusCode = 302;
    res.setHeader("Location", "/target");
    res.end();
    return;
  }
  if (req.url === "/target") {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ redirected: true }));
    return;
  }
  if (req.url === "/large") {
    res.end("x".repeat(128));
    return;
  }
  if (req.url === "/slow") {
    setTimeout(() => {
      if (!res.destroyed) res.end("late");
    }, 100);
    return;
  }
  res.statusCode = 404;
  res.end();
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
const client = axios.create({
  baseURL: `http://127.0.0.1:${address.port}`,
  timeout: 1000,
  maxRedirects: 2,
});

try {
  await test("Node adapter preserves authorization, CSRF, and cookie headers", async () => {
    const response = await client.get("/headers", {
      headers: {
        Authorization: "Bearer proof",
        "X-CSRF-Token": "csrf-proof",
        Cookie: "session=proof",
      },
    });
    assert.deepEqual(response.data, {
      authorization: "Bearer proof",
      csrf: "csrf-proof",
      cookie: "session=proof",
    });
  });

  await test("same-origin redirect remains compatible", async () => {
    const response = await client.get("/redirect");
    assert.equal(response.status, 200);
    assert.deepEqual(response.data, { redirected: true });
  });

  await test("429 error shape and Retry-After header remain browser-compatible", async () => {
    await assert.rejects(
      client.get("/retry"),
      (error) => (
        axios.isAxiosError(error)
        && error.response?.status === 429
        && error.response?.headers?.["retry-after"] === "7"
        && error.response?.data?.code === "RATE_LIMITED"
      ),
    );
  });

  await test("AbortSignal cancellation remains typed and prompt", async () => {
    const controller = new AbortController();
    const pending = client.get("/slow", { signal: controller.signal });
    controller.abort();
    await assert.rejects(
      pending,
      (error) => axios.isCancel(error) && error.code === "ERR_CANCELED",
    );
  });

  await test("maxContentLength is enforced by the Node HTTP adapter", async () => {
    await assert.rejects(
      client.get("/large", { maxContentLength: 16 }),
      (error) => axios.isAxiosError(error) && error.code === "ERR_BAD_RESPONSE",
    );
  });
} finally {
  await new Promise((resolve) => server.close(resolve));
}

console.log(`Axios compatibility contract: ${passed} passed, ${failures.length} failed`);
if (failures.length) {
  for (const failure of failures) console.error(failure);
  process.exitCode = 1;
}
