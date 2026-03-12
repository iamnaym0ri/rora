import multer from "multer";

const storage = multer.memoryStorage();

const ALLOWED = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/webm",
]);

const CHAT_ALLOWED_MIME = new Set([
  // Images
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",

  // Video
  "video/mp4",
  "video/webm",
  "video/quicktime",

  // Audio
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/ogg",

  // Documents
  "application/pdf",
  "text/plain",
]);

function makeUnsupportedMimeError() {
  const error = new Error("Unsupported attachment type.");
  error.status = 400;
  error.code = "unsupported_media_type";
  return error;
}

function isAllowedChatMime(mime) {
  const normalized = String(mime || "").toLowerCase().trim();
  if (!normalized) return false;
  return CHAT_ALLOWED_MIME.has(normalized);
}

export const upload = multer({
  storage,
  limits: {
    fileSize: 8 * 1024 * 1024, // 8MB
    files: 6,
    fields: 32,
    parts: 38,
  },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED.has(file.mimetype)) {
      return cb(makeUnsupportedMimeError());
    }
    cb(null, true);
  },
});

export const uploadChat = multer({
  storage,
  limits: {
    fileSize: 12 * 1024 * 1024, // 12MB each
    files: 3,
    fields: 24,
    parts: 30,
  },
  fileFilter: (req, file, cb) => {
    if (!isAllowedChatMime(file?.mimetype)) {
      return cb(makeUnsupportedMimeError());
    }
    cb(null, true);
  },
});
