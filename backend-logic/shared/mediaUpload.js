import path from "path";
import crypto from "crypto";
import { supabaseAdmin } from "./supabaseAdmin.js";

const BUCKET = process.env.SUPABASE_MEDIA_BUCKET || "rora-media";

export async function uploadToBucket({ file, folder = "posts" }) {
  const ext = path.extname(file.originalname || "") || "";
  const safeExt = ext || guessExt(file.mimetype);

  const name = `${Date.now()}-${crypto.randomUUID()}${safeExt}`;
  const objectKey = `${folder}/${name}`;

  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(objectKey, file.buffer, {
      contentType: file.mimetype,
      upsert: false,
    });

  if (error) throw error;

  const { data } = supabaseAdmin.storage.from(BUCKET).getPublicUrl(objectKey);
  return {
    publicUrl: data.publicUrl,
    objectKey,
  };
}

function guessExt(mime) {
  if (mime === "image/jpeg") return ".jpg";
  if (mime === "image/png") return ".png";
  if (mime === "image/webp") return ".webp";
  return "";
}
