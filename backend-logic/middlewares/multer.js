import multer from "multer";
import { randomUUID } from "node:crypto";
import { SURFACE_MIME, surfaceAllows } from "../shared/mediaClasses.js";

// CHILD-SAFETY-L1: the request facts a known-content match must preserve
// (brief §4.2: address, user agent, time). They ride on the parsed file to the
// admission stage, which seals them into the evidence envelope on a match and
// otherwise discards them; nothing stores or logs them here.
export function attachUploadContext(req, file) {
  if (!file || file.roraUploadContext) return;
  file.roraUploadContext = Object.freeze({
    ip: typeof req?.ip === "string" ? req.ip.slice(0, 64) : null,
    userAgent: String(req?.get?.("user-agent") || "").slice(0, 400) || null,
    receivedAt: new Date().toISOString(),
  });
}

function recordUploadAttempt(req, file) {
  attachUploadContext(req, file);
  const supplied = String(req.get?.("Idempotency-Key") || "");
  req.roraUploadAttempt ||= /^[a-zA-Z0-9_-]{8,128}$/.test(supplied) ? supplied : randomUUID();
  req.roraUploadOrdinal = (req.roraUploadOrdinal || 0) + 1;
  file.roraUploadAttempt = `${req.roraUploadAttempt}:${file.fieldname}:${req.roraUploadOrdinal}`;
}

const storage = multer.memoryStorage();

// Every parser reads the shared media-class table (shared/mediaClasses.js), so
// the parser, the byte validator, the staging path and media admission agree
// on what a type is. The per-surface sets below are views of that one table.
const ALLOWED = SURFACE_MIME.post;
const CHAT_ALLOWED_MIME = SURFACE_MIME.chat;
// Verse Resources (R1) — dedicated upload config. Resources get their OWN
// limit + MIME set; they do NOT silently reuse the post (`upload`) or chat
// (`uploadChat`) middleware (brief §6.6). Public-safe file types only: images,
// pdf, and a constrained safe text/data set. Kept in sync with
// resourceTypeRegistry's allowed MIME union (the service re-checks per-type).
const RESOURCE_ALLOWED_MIME = SURFACE_MIME.resource;
// Channel Hub R4A2 — intentionally narrower than the legacy chat uploader.
// A second byte-level verifier runs after parsing and again after private
// storage upload; this header check only bounds what multer retains in memory.
const CHANNEL_HUB_ATTACHMENT_ALLOWED_MIME = SURFACE_MIME.channelHub;

function makeUnsupportedMimeError() {
  const error = new Error("Unsupported attachment type.");
  error.status = 400;
  error.code = "unsupported_media_type";
  return error;
}

// Keep parser-specific error details at the middleware boundary. Callers get a
// stable public contract and never receive Busboy/Multer internals, field names,
// multipart boundaries, or raw error messages.
export function mapUploadError(error) {
  if (error?.code === "unsupported_media_type") {
    return {
      status: 400,
      body: {
        code: "unsupported_media_type",
        message: "Unsupported attachment type.",
      },
    };
  }
  if (error?.name !== "MulterError") return null;
  if (error.code === "LIMIT_FILE_SIZE") {
    return {
      status: 400,
      body: {
        code: "file_too_large",
        message: "Attachment exceeds upload size limit.",
      },
    };
  }
  if (error.code === "LIMIT_FILE_COUNT") {
    return {
      status: 400,
      body: {
        code: "too_many_files",
        message: "Too many attachments uploaded.",
      },
    };
  }
  return {
    status: 400,
    body: {
      code: "upload_error",
      message: "Invalid upload payload.",
    },
  };
}

function isAllowedChatMime(mime) {
  return surfaceAllows("chat", mime);
}

function isAllowedResourceMime(mime) {
  return surfaceAllows("resource", mime);
}

export const upload = multer({
  storage,
  limits: {
    fileSize: 8 * 1024 * 1024, // 8MB
    files: 6,
    fields: 32,
    parts: 38,
    fieldNestingDepth: 0,
  },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED.has(String(file.mimetype || ""))) {
      return cb(makeUnsupportedMimeError());
    }
    recordUploadAttempt(req, file);
    cb(null, true);
  },
});

// Main DM and Look Into attachments: what the parser supports is what the
// routes declare (mainController.js uses CHAT_ATTACHMENT_LIMITS.files), so a
// route can never promise a file the parser refuses.
export const CHAT_ATTACHMENT_LIMITS = Object.freeze({ files: 3, fileSize: 12 * 1024 * 1024 });

// Multer 2.3 supplies Busboy's one-byte headroom internally. Pass the accepted
// maximum itself: adding another byte here would admit N + 1 before the shared
// byte validator rejects it. This keeps the parser and byte ceiling identical.

export const uploadChat = multer({
  storage,
  limits: {
    fileSize: CHAT_ATTACHMENT_LIMITS.fileSize, // 12 MiB each, inclusive
    files: CHAT_ATTACHMENT_LIMITS.files,
    fields: 24,
    parts: 30,
    fieldNestingDepth: 0,
  },
  fileFilter: (req, file, cb) => {
    if (!isAllowedChatMime(file?.mimetype)) {
      return cb(makeUnsupportedMimeError());
    }
    recordUploadAttempt(req, file);
    cb(null, true);
  },
});

// Verse Resources (R1) — single public-safe file per create. 12MB ceiling
// mirrors resourceTypeRegistry.RESOURCE_MAX_SIZE_BYTES.
export const uploadResource = multer({
  storage,
  limits: {
    fileSize: 12 * 1024 * 1024, // 12MB
    files: 1,
    fields: 24,
    parts: 26,
    fieldNestingDepth: 0,
  },
  fileFilter: (req, file, cb) => {
    if (!isAllowedResourceMime(file?.mimetype)) {
      return cb(makeUnsupportedMimeError());
    }
    recordUploadAttempt(req, file);
    cb(null, true);
  },
});

// Describe-first Verse creation accepts three optional presentation images in a
// single multipart request. The route still hands the bytes to Resource Core;
// this parser only applies the same public-image MIME and size boundary before
// any generation work begins.
export const uploadVerseGeneration = multer({
  storage,
  limits: {
    fileSize: 12 * 1024 * 1024,
    files: 3,
    fields: 18,
    parts: 22,
    fieldNestingDepth: 0,
  },
  fileFilter: (req, file, cb) => {
    if (!surfaceAllows("verseGeneration", file?.mimetype)) {
      return cb(makeUnsupportedMimeError());
    }
    recordUploadAttempt(req, file);
    cb(null, true);
  },
});

export const uploadReliableAttachment = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1,
    fields: 5,
    // Five schema fields plus one file; Busboy's parts-limit event fires at the
    // configured boundary, so retain one slot of headroom for the valid maximum.
    parts: 7,
    fieldNestingDepth: 0,
  },
  fileFilter: (req, file, cb) => {
    const mime = String(file?.mimetype || "").trim().toLowerCase();
    if (!CHANNEL_HUB_ATTACHMENT_ALLOWED_MIME.has(mime)) {
      return cb(makeUnsupportedMimeError());
    }
    recordUploadAttempt(req, file);
    cb(null, true);
  },
});

// Profile picture, banner and background (POST /updateProfile): still images
// only, at the post parser's 8 MB / 3 field limits. Video on a profile field is
// refused at the parser with the stable unsupported_media_type answer (M04.4).
export const uploadProfileImages = multer({
  storage,
  limits: {
    fileSize: 8 * 1024 * 1024,
    files: 3,
    fields: 32,
    parts: 35,
    fieldNestingDepth: 0,
  },
  fileFilter: (req, file, cb) => {
    if (!surfaceAllows("profileImage", file?.mimetype)) {
      return cb(makeUnsupportedMimeError());
    }
    recordUploadAttempt(req, file);
    cb(null, true);
  },
});

// Group avatar (POST /messages/group, PATCH /messages/threads/:id/group): one
// still image. The chat parser it replaces accepted video, audio and PDF.
export const uploadGroupAvatar = multer({
  storage,
  limits: {
    fileSize: CHAT_ATTACHMENT_LIMITS.fileSize,
    files: 1,
    fields: 24,
    parts: 26,
    fieldNestingDepth: 0,
  },
  fileFilter: (req, file, cb) => {
    if (!surfaceAllows("profileImage", file?.mimetype)) {
      return cb(makeUnsupportedMimeError());
    }
    recordUploadAttempt(req, file);
    cb(null, true);
  },
});
