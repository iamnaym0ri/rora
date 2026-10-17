import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ATTACHMENT_RULES, attachmentRules, attachmentAccept, attachmentNotice, checkAttachment } from "../messages/lib/attachmentTypes.js";

/**
 * Messages attachments against what the server takes (attachmentTypes.js;
 * backend-logic/middlewares/multer.js). The picker offered .doc/.docx/.xls/
 * .ppt/.zip/.rar, any application/*, text/*, audio/* and video/*, and the
 * composer kept them: the send was then refused (400 unsupported_media_type).
 * A Look Into reply into a Channel Hub channel kept 12 MB files of any type
 * while its server takes 10 MB of images, PDF or text.
 *
 * Run: node --test src/main/contracts/attachmentTypes.test.mjs
 */

import { MESSAGE_ATTACHMENT_RELEASE, MESSAGE_ATTACHMENT_BYTES, MESSAGE_UPLOAD_TIMEOUT_MS } from '../messages/lib/attachmentRelease.js';

const MiB = 1024 * 1024;
const file = (name, type, size = 1024) => new File([new Uint8Array(Math.min(size, 16))], name, { type, lastModified: 1 });
// A File whose size is reported without allocating it (size is all the check reads).
const sized = (name, type, size) => Object.defineProperty(file(name, type), "size", { value: size });

test("the client's lists are the server's, verbatim (reads multer.js, or the server's media table)", async () => {
  const multer = readFileSync(new URL("../../../../backend-logic/middlewares/multer.js", import.meta.url), "utf8");
  // The media-safety server keeps one MIME table (shared/mediaClasses.js) that
  // multer.js reads; an older server lists the sets inline in multer.js.
  const tableUrl = new URL("../../../../backend-logic/shared/mediaClasses.js", import.meta.url);
  const table = /SURFACE_MIME\.chat/.test(multer) ? await import(tableUrl.href) : null;
  const setOf = (name) => {
    const body = multer.match(new RegExp(`const ${name} = new Set\\(\\[([\\s\\S]*?)\\]\\);`))?.[1];
    assert.ok(body, `${name} found in multer.js`);
    return [...body.matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort();
  };
  const serverSet = (name, surface) => (table ? [...table.SURFACE_MIME[surface]].sort() : setOf(name));
  // The client never offers a type the server refuses. It may leave out types
  // an older server still lists but that never sent (audio, PDF and plain text
  // in DMs: server D-010), so the same client works against both.
  const NOT_OFFERED_FOR_DMS = new Set(["audio/mpeg", "audio/mp3", "audio/wav", "audio/ogg", "application/pdf", "text/plain"]);
  const serverChat = serverSet("CHAT_ALLOWED_MIME", "chat");
  for (const mime of ATTACHMENT_RULES.chat.mimes) assert.ok(serverChat.includes(mime), `${mime} is accepted by the server`);
  for (const mime of serverChat) assert.ok(ATTACHMENT_RULES.chat.mimes.includes(mime) || NOT_OFFERED_FOR_DMS.has(mime), `${mime} is offered or deliberately not offered`);
  assert.deepEqual([...ATTACHMENT_RULES.channelHub.mimes].sort(), serverSet("CHANNEL_HUB_ATTACHMENT_ALLOWED_MIME", "channelHub"));
  assert.match(multer, /CHAT_ATTACHMENT_LIMITS = Object\.freeze\(\{ files: 3, fileSize: 12 \* 1024 \* 1024 \}\)/);
  assert.deepEqual([attachmentRules('chat', { released: false }).maxFiles, attachmentRules('chat', { released: false }).maxBytes], [3, 12 * MiB]);
  const reliable = multer.slice(multer.indexOf("export const uploadReliableAttachment"));
  assert.match(reliable, /fileSize: 10 \* 1024 \* 1024,\s*files: 1,/);
  assert.deepEqual([attachmentRules('channelHub', { released: false }).maxFiles, attachmentRules('channelHub', { released: false }).maxBytes], [1, 10 * MiB]);
});

test("a DM takes the server's types and refuses the rest at the pick", () => {
  for (const [name, type] of [["a.jpg", "image/jpeg"], ["a.png", "image/png"], ["a.webp", "image/webp"], ["a.gif", "image/gif"],
    ["a.mp4", "video/mp4"], ["a.webm", "video/webm"], ["a.mov", "video/quicktime"]]) {
    const checked = checkAttachment(file(name, type), "chat");
    assert.equal(checked.ok, true, name);
    assert.equal(checked.file.type, type, `${name} keeps its type`);
  }
  for (const [name, type] of [["a.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"], ["a.doc", "application/msword"],
    ["a.zip", "application/zip"], ["a.rar", "application/vnd.rar"], ["a.csv", "text/csv"], ["a.html", "text/html"], ["a.3gp", "video/3gpp"],
    ["a.m4a", "audio/mp4"], ["a.aac", "audio/aac"], ["a.svg", "image/svg+xml"], ["a.json", "application/json"],
    // Not offered for DMs (server D-010): they never sent.
    ["a.mp3", "audio/mpeg"], ["a.wav", "audio/wav"], ["a.ogg", "audio/ogg"], ["a.pdf", "application/pdf"], ["a.txt", "text/plain"]]) {
    assert.deepEqual(checkAttachment(file(name, type), "chat"), { ok: false, reason: "type", name }, name);
  }
});

test("a specific type decides; only a missing or generic one falls back to the extension", () => {
  // Disagreement: declared zip, named .jpg: refused, as the server would.
  assert.equal(checkAttachment(file("photo.jpg", "application/zip"), "chat").ok, false);
  // No type from the picker: the extension decides, within the surface's own list, and the file is sent as that type.
  for (const generic of ["", "application/octet-stream", "binary/octet-stream"]) {
    const pdf = checkAttachment(file("notes.pdf", generic), "channelHub");
    assert.equal(pdf.ok, true, generic);
    assert.equal(pdf.file.type, "application/pdf");
    assert.equal(pdf.file.name, "notes.pdf");
    assert.equal(checkAttachment(file("deck.pptx", generic), "channelHub").ok, false, "never wider than the server");
    const clip = checkAttachment(file("clip.mov", generic), "chat");
    assert.equal(clip.ok, true, generic);
    assert.equal(clip.file.type, "video/quicktime");
    assert.equal(checkAttachment(file("noextension", generic), "chat").ok, false);
  }
  assert.equal(checkAttachment(file("song.mp3", ""), "chat").ok, false, "audio is not offered for DMs (D-010)");
  assert.equal(checkAttachment(file("clip.mp4", ""), "channelHub").ok, false, "Channel Hub takes no video");
});

test("the server's spelling of the same formats", () => {
  // Audio is not offered for DMs (D-010), in any spelling.
  assert.equal(checkAttachment(file("a.wav", "audio/x-wav"), "chat").ok, false);
  // The DM list has image/jpg itself; the Channel Hub list only image/jpeg.
  assert.equal(checkAttachment(file("a.jpg", "image/jpg"), "chat").file.type, "image/jpg");
  assert.equal(checkAttachment(file("a.jpg", "image/jpg"), "channelHub").file.type, "image/jpeg");
  // A parameter does not change the type.
  assert.equal(checkAttachment(file("a.txt", "text/plain; charset=utf-8"), "channelHub").ok, true);
});

test("HEIC, empty and oversized files are left out with their own reason", () => {
  assert.equal(checkAttachment(file("IMG_1.HEIC", "image/heic"), "chat").reason, "heic");
  assert.equal(checkAttachment(file("IMG_1.heif", ""), "chat").reason, "heic");
  assert.equal(checkAttachment(sized("empty.jpg", "image/jpeg", 0), "chat").reason, "empty");
  assert.equal(checkAttachment(sized("big.mp4", "video/mp4", 50_000_000), "chat").ok, true, "exactly the limit");
  assert.equal(checkAttachment(sized("big.mp4", "video/mp4", 50_000_001), "chat").reason, "size");
  assert.equal(checkAttachment(sized("scan.pdf", "application/pdf", 50_000_001), "channelHub").reason, "size");
  assert.equal(checkAttachment(sized("photo.png", "image/png", 10 * MiB + 1), "chat").ok, true, "a DM retains support for older files");
});

test("the picker offers the surface's types and extensions, nothing wider", () => {
  const chat = attachmentAccept("chat").split(",");
  const hub = attachmentAccept("channelHub").split(",");
  for (const wide of ["image/*", "video/*", "audio/*", "application/*", "text/*", ".doc", ".docx", ".zip", ".rar"]) {
    assert.equal(chat.includes(wide), false, wide);
  }
  for (const type of ["image/jpeg", "video/quicktime", ".jpg", ".mov"]) {
    assert.ok(chat.includes(type), type);
  }
  for (const type of ["audio/mpeg", "audio/wav", "application/pdf", "text/plain", ".mp3", ".wav", ".pdf", ".txt"]) {
    assert.equal(chat.includes(type), false, `${type} is not offered for DMs (D-010)`);
  }
  assert.equal(chat.includes("image/jpg"), false, "aliases are not offered twice");
  assert.ok(hub.includes("image/png") && hub.includes("application/pdf") && hub.includes(".txt"));
  assert.equal(hub.some((part) => /^(video|audio)\//.test(part) || [".mp4", ".mov", ".mp3"].includes(part)), false);
  // The camera option needs a JPEG to be acceptable (devicePicker.acceptsJpeg).
  assert.ok(chat.includes("image/jpeg") && hub.includes("image/jpeg"));
});

test("the composer's line says why each file was left out, in the surface's limits", () => {
  assert.equal(attachmentNotice([{ reason: "type" }], "chat"),
    "That file type can't be sent here. You can send photos (JPEG, PNG, WebP, GIF) and videos (MP4, WebM, MOV).");
  assert.equal(attachmentNotice([{ reason: "size" }, { reason: "size" }], "channelHub"), "Some files are over the 50 MB (50,000,000 bytes) limit.");
  assert.equal(attachmentNotice([], "chat", { overLimit: true }), "Up to 3 attachments per message.");
  assert.equal(attachmentNotice([], "channelHub", { overLimit: true }), "Up to 1 attachment per message.");
  assert.equal(attachmentNotice([], "chat"), "");
  assert.match(attachmentNotice([{ reason: "heic" }], "chat"), /instead of HEIC/);
});

// The wiring lives in components; these stop a later edit quietly undoing it.
const composer = readFileSync(new URL("../messages/components/MessageComposer.jsx", import.meta.url), "utf8");
const section = readFileSync(new URL("../messages/MessagesSection.jsx", import.meta.url), "utf8");
const pick = section.slice(section.indexOf("const onPickComposerFiles = useCallback("), section.indexOf("const removeComposerFile = useCallback("));

test("the composer's picker takes the surface's list, not the old wide one", () => {
  assert.doesNotMatch(composer, /application\/\*|text\/\*|\.zip|\.rar/);
  assert.match(composer, /accept=\{attachmentAccept\}/);
  assert.match(section, /attachmentAccept=\{attachmentAccept\(composerUsesSingleNativeMedia \? "channelHub" : "chat"\)\}/);
});

test("a pick is checked file by file against its surface, in place (no toast)", () => {
  assert.match(pick, /const surface = composerUsesSingleNativeMedia \? "channelHub" : "chat";/);
  assert.match(pick, /checkAttachment\(file, surface\)/);
  assert.match(pick, /setAttachmentsNotice\(attachmentNotice\(refused, surface, \{ overLimit: next\.length > limit \}\)\);/);
  assert.doesNotMatch(pick, /toast\./);
});

test("default release enables the authorized threshold, aggregate bounds and timeout", () => {
  assert.equal(MESSAGE_ATTACHMENT_RELEASE.enabled, true);
  assert.equal(MESSAGE_ATTACHMENT_RELEASE.receipt, 'MAIN-B4:cf711940-b3ab-408f-8d78-737ab1906e96:B4-08.5-ACT');
  assert.equal(MESSAGE_ATTACHMENT_BYTES, 50_000_000);
  assert.equal(MESSAGE_UPLOAD_TIMEOUT_MS, 240_000);
  assert.deepEqual([ATTACHMENT_RULES.chat.maxFiles * ATTACHMENT_RULES.chat.maxBytes,
    ATTACHMENT_RULES.channelHub.maxFiles * ATTACHMENT_RULES.channelHub.maxBytes], [150_000_000, 50_000_000]);
});

test("released surfaces have one inclusive decimal threshold without widening counts or types", () => {
  for (const [surface, name, type] of [["chat", "clip.mp4", "video/mp4"], ["channelHub", "notes.pdf", "application/pdf"]]) {
    assert.equal(checkAttachment(sized(name, type, 50_000_000), surface).ok, true);
    assert.equal(checkAttachment(sized(name, type, 50_000_001), surface).reason, "size");
  }
  assert.equal(checkAttachment(file("clip.mp4", "video/mp4"), "channelHub", { released: true }).reason, "type");
  assert.deepEqual([ATTACHMENT_RULES.chat.maxFiles, ATTACHMENT_RULES.channelHub.maxFiles], [3, 1]);
});

test("Hub receipt parsing keeps valid 50 MB receipts readable after the local gate closes", async () => {
  const { parseHubAttachmentStageReceipt } = await import('../../blocks/features/channel-hub/contracts/sendRetryContract.js');
  const receipt = { version: 1, stageId: '11111111-1111-4111-8111-111111111111', actionKey: '22222222-2222-4222-8222-222222222222', target: { verseId: 41, roomId: 7, channelId: 9 }, ordinal: 0,
    attachment: { name: 'original.pdf', mediaClass: 'document', mimeType: 'application/pdf', sizeBytes: 50_000_000 }, status: 'verified', expiresAt: '2026-10-18T00:00:00Z', replayed: true };
  assert.equal(parseHubAttachmentStageReceipt(receipt).attachment.sizeBytes, 50_000_000);
  assert.throws(() => parseHubAttachmentStageReceipt({ ...receipt, attachment: { ...receipt.attachment, sizeBytes: 50_000_001 } }));
});
