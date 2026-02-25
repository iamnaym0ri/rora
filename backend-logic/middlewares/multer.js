import multer from "multer";

const storage = multer.memoryStorage();

const ALLOWED = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/webm",
]);

const CHAT_ALLOWED_APPS = new Set([
  "application/pdf",
  "application/zip",
  "application/x-zip-compressed",
  "application/x-rar-compressed",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/json",
  "application/octet-stream",
]);

function isAllowedChatMime(mime) {
  const normalized = String(mime || "").toLowerCase().trim();
  if (!normalized) return true;
  if (normalized.startsWith("image/")) return true;
  if (normalized.startsWith("video/")) return true;
  if (normalized.startsWith("audio/")) return true;
  if (normalized.startsWith("text/")) return true;
  if (normalized.startsWith("application/")) return true;
  return CHAT_ALLOWED_APPS.has(normalized);
}

export const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    if (!ALLOWED.has(file.mimetype)) {
      return cb(new Error(`Invalid mime type: ${file.mimetype}`));
    }
    cb(null, true);
  },
});

export const uploadChat = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024, files: 4 }, // 50MB each, 4 files max
  fileFilter: (req, file, cb) => {
    if (!isAllowedChatMime(file?.mimetype)) {
      return cb(new Error(`Invalid chat attachment mime type: ${file?.mimetype}`));
    }
    cb(null, true);
  },
});
