#!/usr/bin/env node

import assert from "node:assert/strict";
import http from "node:http";
import { readFile } from "node:fs/promises";
import express from "express";
import request from "supertest";
import {
  mapUploadError,
  uploadReliableAttachment,
  uploadVerseGeneration,
} from "../middlewares/multer.js";
import { inspectAttachmentBytes } from "../verseArch/channelHub/attachments/attachmentInspection.js";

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

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function uploadApp() {
  const app = express();
  app.post(
    "/stage",
    (req, res, next) => {
      if (req.headers.authorization !== "Bearer test") {
        return res.status(401).json({ code: "AUTH_REQUIRED" });
      }
      req.authChecked = true;
      return next();
    },
    uploadReliableAttachment.single("attachment"),
    (req, res) => res.status(200).json({
      authChecked: req.authChecked === true,
      fields: Object.keys(req.body).sort(),
      file: req.file && {
        fieldname: req.file.fieldname,
        mimetype: req.file.mimetype,
        size: req.file.size,
      },
    }),
  );
  app.get("/probe", (_req, res) => res.sendStatus(204));
  app.use((error, _req, res, _next) => {
    const mapped = mapUploadError(error);
    if (mapped) return res.status(mapped.status).json(mapped.body);
    return res.status(400).json({ code: "request_failed", message: "Invalid request payload." });
  });
  return app;
}

function validRequest(app) {
  return request(app)
    .post("/stage")
    .set("Authorization", "Bearer test")
    .field("version", "1")
    .field("actionKey", "11111111-1111-4111-8111-111111111111")
    .field("roomId", "7")
    .field("channelId", "9")
    .field("ordinal", "0");
}

function verseGenerationUploadApp() {
  const app = express();
  app.post(
    "/generate",
    (req, res, next) => req.headers.authorization === "Bearer test"
      ? next()
      : res.status(401).json({ code: "AUTH_REQUIRED" }),
    uploadVerseGeneration.fields([
      { name: "heroImage", maxCount: 1 },
      { name: "backgroundImage", maxCount: 1 },
      { name: "searchImage", maxCount: 1 },
    ]),
    (req, res) => res.json({
      fields: Object.keys(req.body).sort(),
      fileFields: Object.keys(req.files || {}).sort(),
    }),
  );
  app.use((error, _req, res, _next) => {
    const mapped = mapUploadError(error);
    return mapped
      ? res.status(mapped.status).json(mapped.body)
      : res.status(400).json({ code: "request_failed" });
  });
  return app;
}

await test("authenticated valid one-file upload preserves the flat multipart contract", async () => {
  const response = await validRequest(uploadApp())
    .attach("attachment", PNG, { filename: "proof.png", contentType: "image/png" });
  assert.equal(response.status, 200);
  assert.equal(response.body.authChecked, true);
  assert.deepEqual(response.body.fields, ["actionKey", "channelId", "ordinal", "roomId", "version"]);
  assert.deepEqual(response.body.file, {
    fieldname: "attachment",
    mimetype: "image/png",
    size: PNG.length,
  });
});

await test("authentication runs before multipart parsing", async () => {
  const response = await request(uploadApp())
    .post("/stage")
    .field("pathological[a][b][c]", "not parsed");
  assert.equal(response.status, 401);
  assert.deepEqual(response.body, { code: "AUTH_REQUIRED" });
});

await test("unsupported MIME is rejected through the stable public mapping", async () => {
  const response = await validRequest(uploadApp())
    .attach("attachment", Buffer.from("unsafe"), {
      filename: "unsafe.bin",
      contentType: "application/octet-stream",
    });
  assert.equal(response.status, 400);
  assert.deepEqual(response.body, {
    code: "unsupported_media_type",
    message: "Unsupported attachment type.",
  });
});

await test("claimed MIME with mismatched bytes still fails the post-parser byte inspection", () => {
  assert.throws(
    () => inspectAttachmentBytes({
      buffer: Buffer.from("not a png"),
      claimedMimeType: "image/png",
      displayName: "proof.png",
    }),
    (error) => error?.code === "CHANNEL_HUB_ATTACHMENT_CONTENT_MISMATCH",
  );
});

await test("oversized memory upload fails closed without exposing parser details", async () => {
  const response = await validRequest(uploadApp())
    .attach("attachment", Buffer.alloc((10 * 1024 * 1024) + 1), {
      filename: "large.png",
      contentType: "image/png",
    });
  assert.equal(response.status, 400);
  assert.deepEqual(response.body, {
    code: "file_too_large",
    message: "Attachment exceeds upload size limit.",
  });
});

await test("a second file is rejected by the one-file route contract", async () => {
  const response = await validRequest(uploadApp())
    .attach("attachment", PNG, { filename: "one.png", contentType: "image/png" })
    .attach("attachment", PNG, { filename: "two.png", contentType: "image/png" });
  assert.equal(response.status, 400);
  assert.equal(["too_many_files", "upload_error"].includes(response.body.code), true);
  const publicBody = JSON.stringify(response.body);
  assert.equal(publicBody.includes("one.png"), false);
  assert.equal(publicBody.includes("two.png"), false);
  assert.equal(publicBody.includes("LIMIT_"), false);
});

await test("Verse generation accepts exactly one optional hero, background, and search image", async () => {
  const response = await request(verseGenerationUploadApp())
    .post("/generate")
    .set("Authorization", "Bearer test")
    .field("name", "Reading Room")
    .attach("heroImage", PNG, { filename: "hero.png", contentType: "image/png" })
    .attach("backgroundImage", PNG, { filename: "background.png", contentType: "image/png" })
    .attach("searchImage", PNG, { filename: "search.png", contentType: "image/png" });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.fields, ["name"]);
  assert.deepEqual(response.body.fileFields, ["backgroundImage", "heroImage", "searchImage"]);
});

await test("Verse generation rejects non-image visuals through the stable upload boundary", async () => {
  const response = await request(verseGenerationUploadApp())
    .post("/generate")
    .set("Authorization", "Bearer test")
    .attach("heroImage", Buffer.from("document"), {
      filename: "hero.pdf",
      contentType: "application/pdf",
    });
  assert.equal(response.status, 400);
  assert.deepEqual(response.body, {
    code: "unsupported_media_type",
    message: "Unsupported attachment type.",
  });
});

await test("excessive fields/parts fail through the generic upload contract", async () => {
  const response = await validRequest(uploadApp())
    .field("extra", "sixth field")
    .attach("attachment", PNG, { filename: "proof.png", contentType: "image/png" });
  assert.equal(response.status, 400);
  assert.deepEqual(response.body, {
    code: "upload_error",
    message: "Invalid upload payload.",
  });
});

await test("nested/pathological field names hit the Multer 2.2 nesting limit quickly", async () => {
  const started = performance.now();
  const response = await request(uploadApp())
    .post("/stage")
    .set("Authorization", "Bearer test")
    .field(`payload${"[x]".repeat(256)}`, "bounded");
  assert.equal(response.status, 400);
  assert.deepEqual(response.body, {
    code: "upload_error",
    message: "Invalid upload payload.",
  });
  assert.equal(performance.now() - started < 1000, true);
});

await test("malformed multipart boundary fails generically and leaves the app responsive", async () => {
  const app = uploadApp();
  const response = await request(app)
    .post("/stage")
    .set("Authorization", "Bearer test")
    .set("Content-Type", "multipart/form-data; boundary=truncated")
    .send("--truncated\r\nContent-Disposition: form-data; name=\"version\"\r\n\r\n1");
  assert.equal(response.status, 400);
  assert.deepEqual(response.body, {
    code: "request_failed",
    message: "Invalid request payload.",
  });
  assert.equal((await request(app).get("/probe")).status, 204);
});

await test("an aborted multipart stream does not poison subsequent requests", async () => {
  const app = uploadApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try {
    await new Promise((resolve) => {
      const client = http.request({
        hostname: "127.0.0.1",
        port: address.port,
        path: "/stage",
        method: "POST",
        headers: {
          Authorization: "Bearer test",
          "Content-Type": "multipart/form-data; boundary=abort",
          "Content-Length": 1024 * 1024,
        },
      });
      client.on("error", resolve);
      client.write("--abort\r\nContent-Disposition: form-data; name=\"attachment\"; filename=\"proof.png\"\r\nContent-Type: image/png\r\n\r\n");
      client.write(PNG);
      client.destroy();
      client.on("close", resolve);
    });
    const response = await request(server).get("/probe");
    assert.equal(response.status, 204);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

await test("body-parser 2.3 enforces JSON size and urlencoded parameter/depth limits", async () => {
  const app = express();
  app.post("/json", express.json({ limit: "64b" }), (req, res) => res.json(req.body));
  app.post(
    "/form",
    express.urlencoded({ extended: true, limit: "64b", parameterLimit: 2, depth: 1 }),
    (req, res) => res.json(req.body),
  );
  app.use((_error, _req, res, _next) => res.status(400).json({ code: "invalid_body" }));

  assert.equal((await request(app).post("/json").send({ ok: true })).status, 200);
  assert.equal((await request(app).post("/json").send({ value: "x".repeat(100) })).status, 400);
  assert.equal((await request(app).post("/form").type("form").send("a=1&b=2")).status, 200);
  assert.equal((await request(app).post("/form").type("form").send("a=1&b=2&c=3")).status, 400);
  assert.equal((await request(app).post("/form").type("form").send("a[b][c]=1")).status, 400);
});

await test("production parser order keeps webhook raw before fixed-limit JSON and mounts no urlencoded parser", async () => {
  const source = await readFile(new URL("../server.js", import.meta.url), "utf8");
  const raw = source.indexOf('app.use("/rora/main/calls/webhook", express.raw({ type: "application/json", limit: "2mb" }));');
  const json = source.indexOf('app.use(express.json({ limit: "2mb" }));');
  assert.equal(raw >= 0 && json > raw, true);
  assert.equal(source.includes("app.use(express.urlencoded("), false);
});

console.log(`Multipart/parser security contract: ${passed} passed, ${failures.length} failed`);
if (failures.length) {
  for (const failure of failures) console.error(failure);
  process.exitCode = 1;
}
