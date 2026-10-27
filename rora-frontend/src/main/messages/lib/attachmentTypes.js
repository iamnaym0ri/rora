/**
 * What each Messages send surface takes as an attachment, as its server parser
 * decides it (backend-logic/middlewares/multer.js), so the composer offers and
 * keeps only files the send can carry, and says why it left one out, instead
 * of letting a picked file be refused after the send (8B Main acceptance:
 * the picker offered .doc/.zip/any application/*, text/*, audio/*, video/*).
 *
 *  - "chat": Main and native Look Into DMs use per-file staging and one
 *    canonical commit (C-8.2a/c, B5-11.6): 5 files of 50,000,000 bytes.
 *  - "channelHub": a Look Into reply into a Channel Hub channel, staged through
 *    `uploadReliableAttachment` (POST /verses/:id/channel-hub/attachments/stage):
 *    CHANNEL_HUB_ATTACHMENT_RELEASE.maxFiles (1 until the server takes 5) of
 *    50,000,000 bytes, CHANNEL_HUB_ATTACHMENT_ALLOWED_MIME (bytes re-verified).
 * Legacy rollback caps remain 12 MiB / 10 MiB; MIME lists and counts are unchanged.
 *
 * The server checks the part's declared type, nothing wider. So does this: a
 * specific type decides on its own (a ".jpg" declared as a zip is refused).
 * Only a missing or generic type (an Android provider that does not know the
 * file) falls back to the file's extension, and then only to one of this
 * surface's own types, which is what the file is declared as when it is sent.
 * A few spellings of the same formats are sent in the server's spelling
 * (image/jpg, audio/mp3, audio/x-wav: Android reports WAV as audio/x-wav).
 * Nothing here accepts a format the server does not list.
 */

import { MESSAGE_ATTACHMENT_RELEASE, MESSAGE_ATTACHMENT_BYTES } from './attachmentRelease.js';
import { CHANNEL_HUB_ATTACHMENT_RELEASE } from './channelHubAttachmentRelease.js';
const MiB = 1024 * 1024;

// The server's lists, verbatim (attachmentTypes.test.mjs reads multer.js and
// fails if they drift).
const CHAT_MIME = Object.freeze([
  "image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif",
  "video/mp4", "video/webm", "video/quicktime",
]);
// Audio, PDF and plain text are not offered for DMs (server D-010: the private
// media bucket never accepted them, so they never sent). Channel Hub keeps PDF
// and text in its own list.
const CHANNEL_HUB_MIME = Object.freeze([
  "image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf", "text/plain",
]);

const LEGACY_RULES = Object.freeze({
  chat: Object.freeze({ maxFiles: 3, maxBytes: 12 * MiB, mimes: CHAT_MIME }),
  channelHub: Object.freeze({ maxFiles: 1, maxBytes: 10 * MiB, mimes: CHANNEL_HUB_MIME }),
});

export function attachmentRules(surface = 'chat', { released = MESSAGE_ATTACHMENT_RELEASE.enabled } = {}) {
  const rule = LEGACY_RULES[surface] || LEGACY_RULES.chat;
  const maxFiles = surface === 'chat' ? 5 : surface === 'channelHub' ? CHANNEL_HUB_ATTACHMENT_RELEASE.maxFiles : rule.maxFiles;
  return released ? { ...rule, maxFiles, maxBytes: MESSAGE_ATTACHMENT_BYTES } : rule;
}
export const ATTACHMENT_RULES = Object.freeze({ chat: attachmentRules('chat'), channelHub: attachmentRules('channelHub') });

// The same format under another name: sent in the name the server lists.
const MIME_SPELLINGS = Object.freeze({
  "image/jpg": "image/jpeg",
  "audio/mp3": "audio/mpeg",
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/vnd.wave": "audio/wav",
});
const GENERIC_MIME = new Set(["", "application/octet-stream", "binary/octet-stream", "application/unknown"]);
const EXTENSION_MIME = Object.freeze({
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
  mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime",
  mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", oga: "audio/ogg",
  pdf: "application/pdf", txt: "text/plain",
});
// The picker's extensions per type, for browsers that filter by extension.
const MIME_EXTENSIONS = Object.freeze(Object.entries(EXTENSION_MIME).reduce((all, [ext, mime]) => {
  (all[mime] ||= []).push(`.${ext}`);
  return all;
}, {}));

function rulesFor(surface) {
  return ATTACHMENT_RULES[surface] || ATTACHMENT_RULES.chat;
}

function normalizeMime(type) {
  return String(type || "").split(";")[0].trim().toLowerCase();
}

function extensionOf(name) {
  const match = /\.([a-z0-9]{1,8})$/i.exec(String(name || ""));
  return match ? match[1].toLowerCase() : "";
}

/** The type this surface takes the file as, or null when it does not take it. */
function acceptedType(file, rules) {
  const declared = normalizeMime(file?.type);
  const allowed = (mime) => rules.mimes.includes(mime);
  if (!GENERIC_MIME.has(declared)) {
    if (allowed(declared)) return declared;
    const spelled = MIME_SPELLINGS[declared];
    return spelled && allowed(spelled) ? spelled : null;
  }
  const byExtension = EXTENSION_MIME[extensionOf(file?.name)];
  return byExtension && allowed(byExtension) ? byExtension : null;
}

/**
 * One picked file against a surface: `{ ok: true, file }` (the same File, or
 * the same bytes re-declared with the type the surface takes), or
 * `{ ok: false, reason }` with reason "heic", "empty", "size" or "type".
 */
export function checkAttachment(file, surface = "chat", options) {
  const rules = attachmentRules(surface, options);
  const name = String(file?.name || "");
  if (/\.(?:heic|heif)$/i.test(name) || /^image\/hei[cf]/i.test(normalizeMime(file?.type))) return { ok: false, reason: "heic", name };
  const size = Number(file?.size);
  if (!Number.isFinite(size) || size <= 0) return { ok: false, reason: "empty", name };
  if (size > rules.maxBytes) return { ok: false, reason: "size", name };
  const type = acceptedType(file, rules);
  if (!type) return { ok: false, reason: "type", name };
  if (type === normalizeMime(file.type)) return { ok: true, file };
  return { ok: true, file: new File([file], name || "attachment", { type, lastModified: file.lastModified }) };
}

/** The picker's `accept`: this surface's types and their extensions, nothing wider. */
export function attachmentAccept(surface = "chat") {
  const rules = rulesFor(surface);
  const canonical = rules.mimes.filter((mime) => !MIME_SPELLINGS[mime]);
  return [...canonical, ...canonical.flatMap((mime) => MIME_EXTENSIONS[mime] || [])].join(",");
}

const KINDS = Object.freeze({
  chat: "photos (JPEG, PNG, WebP, GIF) and videos (MP4, WebM, MOV)",
  channelHub: "photos (JPEG, PNG, WebP, GIF), PDF and text files",
});

/**
 * The composer's line for what was left out of a pick: refused files first
 * (their reason, in the surface's own limits), then the count limit.
 */
export function attachmentNotice(refused = [], surface = "chat", { overLimit = false } = {}) {
  const rules = rulesFor(surface);
  const one = refused.length === 1;
  const reasons = new Set(refused.map((row) => row.reason));
  const parts = [];
  if (reasons.has("heic")) parts.push("Choose JPEG, PNG, WebP or GIF instead of HEIC. The camera option creates a JPEG.");
  if (reasons.has("type")) parts.push(`${one ? "That file type" : "Some file types"} can't be sent here. You can send ${KINDS[surface] || KINDS.chat}.`);
  if (reasons.has("size")) parts.push(`${one ? "That file is" : "Some files are"} over the ${rules.maxBytes === MESSAGE_ATTACHMENT_BYTES ? '50 MB (50,000,000 bytes)' : `${Math.round(rules.maxBytes / MiB)} MiB`} limit.`);
  if (reasons.has("empty")) parts.push(`${one ? "That file is" : "Some files are"} empty.`);
  if (overLimit) parts.push(`Up to ${rules.maxFiles} ${rules.maxFiles === 1 ? "attachment" : "attachments"} per message.`);
  return parts.join(" ");
}
