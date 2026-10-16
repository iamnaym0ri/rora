/**
 * Main DM and Look Into attachments: the routes accept exactly what multer's
 * chat limits support — 3 files of up to 12 MB, chat MIME types only — and the
 * public error codes stay stable whichever check refuses a request first.
 *
 * Phase 8B round 2: the routes declared `array("attachments", 4)` while
 * `uploadChat` allowed 3 files, so the declaration promised a fourth file the
 * parser always refused. Both now say 3.
 *
 * Run: node --test tests/chatAttachmentLimits.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import express from "express";
import request from "supertest";
import { uploadChat, mapUploadError, CHAT_ATTACHMENT_LIMITS } from "../middlewares/multer.js";

const verseController = readFileSync(new URL("../verseArch/verseController.js", import.meta.url), "utf8");
const controller = readFileSync(new URL("../roraArch/mainController.js", import.meta.url), "utf8");

function app() {
  const server = express();
  server.post("/send", uploadChat.array("attachments", CHAT_ATTACHMENT_LIMITS.files), (req, res) => res.json({ files: req.files.length }));
  server.use((err, _req, res, _next) => {
    const mapped = mapUploadError(err);
    if (mapped) return res.status(mapped.status).json(mapped.body);
    return res.status(500).json({ code: "unexpected" });
  });
  return server;
}

const png = (bytes = 64) => Buffer.alloc(bytes, 7);

test("chat stays 3 files of 12 MB; Main wraps it and native routes retain the original parser", () => {
  assert.deepEqual(CHAT_ATTACHMENT_LIMITS, { files: 3, fileSize: 12 * 1024 * 1024 });
  for (const [source, route] of [[controller, '"/messages/send"'], [controller, '"/messages/look-into/send"'], [verseController, '"/dm/message"'], [verseController, '"/chat/send"']]) {
    const line = source.split("\n").find((l) => l.includes(`router.post(${route}`));
    assert.ok(line, route);
    assert.match(line, source === controller ? /messageUploadTransport\.chat.*messageUploadTransport\.run\(/ : /uploadChat\.array\("attachments", CHAT_ATTACHMENT_LIMITS\.files\)/, route);
  }
});

test("three attachments are accepted", async () => {
  const res = await request(app()).post("/send")
    .attach("attachments", png(), { filename: "a.png", contentType: "image/png" })
    .attach("attachments", png(), { filename: "b.png", contentType: "image/png" })
    .attach("attachments", png(), { filename: "c.png", contentType: "image/png" });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { files: 3 });
});

test("a fourth attachment is refused as too_many_files", async () => {
  const res = await request(app()).post("/send")
    .attach("attachments", png(), { filename: "a.png", contentType: "image/png" })
    .attach("attachments", png(), { filename: "b.png", contentType: "image/png" })
    .attach("attachments", png(), { filename: "c.png", contentType: "image/png" })
    .attach("attachments", png(), { filename: "d.png", contentType: "image/png" });
  assert.equal(res.status, 400);
  assert.equal(res.body.code, "too_many_files");
});

test("an attachment over 12 MB is refused as file_too_large; exactly 12 MB is accepted", async () => {
  const over = await request(app()).post("/send")
    .attach("attachments", png(12 * 1024 * 1024 + 1), { filename: "big.png", contentType: "image/png" });
  assert.equal(over.status, 400);
  assert.equal(over.body.code, "file_too_large");
  const exact = await request(app()).post("/send")
    .attach("attachments", png(12 * 1024 * 1024), { filename: "ok.png", contentType: "image/png" });
  assert.equal(exact.status, 200);
});

test("the MIME allowlist is unchanged: an executable is refused", async () => {
  const res = await request(app()).post("/send")
    .attach("attachments", png(), { filename: "x.exe", contentType: "application/x-msdownload" });
  assert.equal(res.status, 400);
  assert.equal(res.body.code, "unsupported_media_type");
});


const allowed = [
  "image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif",
  "video/mp4", "video/webm", "video/quicktime",
];
// D-010 (media safety): audio, PDF and plain text are refused at the parser for
// DMs and Verse chat. The private bucket never accepted them (they never
// worked) and no automated screening exists for them; enabling them is a
// deliberate owner decision, not a side effect.
for (const mime of ["audio/mpeg", "audio/mp3", "audio/wav", "audio/ogg", "application/pdf", "text/plain"]) {
  test(`chat parser refuses ${mime} with a typed, definite answer (D-010)`, async () => {
    const res = await request(app()).post("/send")
      .attach("attachments", png(), { filename: "no-extension", contentType: mime });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, "unsupported_media_type");
  });
}
for (const mime of allowed) {
  test(`chat parser accepts ${mime} independently of the original filename extension`, async () => {
    const res = await request(app()).post("/send")
      .attach("attachments", png(), { filename: "no-extension", contentType: mime });
    assert.equal(res.status, 200, JSON.stringify(res.body));
  });
}
for (const mime of ["image/heic", "image/avif", "image/svg+xml", "audio/mp4", "audio/aac", "video/x-matroska", "application/zip", "application/msword", "application/json", "text/markdown", "text/csv", "application/octet-stream"]) {
  test(`chat parser rejects ${mime} even when the filename looks like an accepted extension`, async () => {
    const res = await request(app()).post("/send")
      .attach("attachments", png(), { filename: "misleading.jpg", contentType: mime });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, "unsupported_media_type");
  });
}
