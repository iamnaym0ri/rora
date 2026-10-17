import crypto from "node:crypto";
import path from "node:path";

import { MESSAGE_ATTACHMENT_MAX_BYTES } from '../../../shared/uploadByteLimits.js';
export const CHANNEL_HUB_ATTACHMENT_MAX_BYTES = MESSAGE_ATTACHMENT_MAX_BYTES;

const TYPE_RULES = Object.freeze({
  "image/jpeg": { mediaClass: "image", extensions: new Set([".jpg", ".jpeg"]), matches: isJpeg },
  "image/png": { mediaClass: "image", extensions: new Set([".png"]), matches: isPng },
  "image/webp": { mediaClass: "image", extensions: new Set([".webp"]), matches: isWebp },
  "image/gif": { mediaClass: "image", extensions: new Set([".gif"]), matches: isGif },
  "application/pdf": { mediaClass: "document", extensions: new Set([".pdf"]), matches: isPdf },
  "text/plain": { mediaClass: "document", extensions: new Set([".txt"]), matches: isSafeText },
});

export const CHANNEL_HUB_ATTACHMENT_ALLOWED_MIME = Object.freeze(Object.keys(TYPE_RULES));

export class AttachmentInspectionError extends Error {
  constructor(code, publicMessage) {
    super(publicMessage || code);
    this.name = "AttachmentInspectionError";
    this.code = code;
    this.httpStatus = 400;
    this.publicMessage = publicMessage || "Invalid attachment";
  }
}

function isJpeg(bytes) {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

function isPng(bytes) {
  return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
}

function isWebp(bytes) {
  return bytes.length >= 12
    && bytes.subarray(0, 4).toString("ascii") === "RIFF"
    && bytes.subarray(8, 12).toString("ascii") === "WEBP";
}

function isGif(bytes) {
  if (bytes.length < 6) return false;
  const header = bytes.subarray(0, 6).toString("ascii");
  return header === "GIF87a" || header === "GIF89a";
}

function isPdf(bytes) {
  return bytes.length >= 5 && bytes.subarray(0, 5).toString("ascii") === "%PDF-";
}

function isSafeText(bytes) {
  if (bytes.length === 0 || bytes.includes(0)) return false;
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return false;
  }
  for (const character of text) {
    const code = character.codePointAt(0);
    if (code < 0x20 && ![0x09, 0x0a, 0x0d, 0x0c].includes(code)) return false;
  }
  return true;
}

export function normalizeAttachmentMime(value) {
  const normalized = String(value || "").split(";", 1)[0].trim().toLowerCase();
  return TYPE_RULES[normalized] ? normalized : null;
}

export function normalizeAttachmentDisplayName(value) {
  const leaf = path.basename(String(value || "").replaceAll("\\", "/"));
  const clean = leaf.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 255);
  if (!clean || clean === "." || clean === "..") {
    throw new AttachmentInspectionError("CHANNEL_HUB_ATTACHMENT_NAME_INVALID", "Invalid attachment name");
  }
  return clean;
}

export function inspectAttachmentBytes({ buffer, claimedMimeType, displayName, maxBytes = CHANNEL_HUB_ATTACHMENT_MAX_BYTES } = {}) {
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || []);
  if (bytes.length === 0 || bytes.length > maxBytes) {
    throw new AttachmentInspectionError(
      bytes.length > maxBytes ? "CHANNEL_HUB_ATTACHMENT_TOO_LARGE" : "CHANNEL_HUB_ATTACHMENT_EMPTY",
      bytes.length > maxBytes ? "Attachment exceeds the 50 MB limit" : "Attachment is empty",
    );
  }
  const mimeType = normalizeAttachmentMime(claimedMimeType);
  if (!mimeType) {
    throw new AttachmentInspectionError("CHANNEL_HUB_ATTACHMENT_TYPE_UNSUPPORTED", "Unsupported attachment type");
  }
  const name = normalizeAttachmentDisplayName(displayName);
  const rule = TYPE_RULES[mimeType];
  const extension = path.extname(name).toLowerCase();
  if (!rule.extensions.has(extension) || !rule.matches(bytes)) {
    throw new AttachmentInspectionError("CHANNEL_HUB_ATTACHMENT_CONTENT_MISMATCH", "Attachment content does not match its declared type");
  }
  return Object.freeze({
    displayName: name,
    mimeType,
    mediaClass: rule.mediaClass,
    sizeBytes: bytes.length,
    sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
  });
}

export const __test = Object.freeze({ isGif, isJpeg, isPdf, isPng, isSafeText, isWebp });
