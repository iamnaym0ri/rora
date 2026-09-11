import path from "path";
import { roraApiUrl } from "../mediaArch/mediaProjection.js";
import crypto from "crypto";
import { supabaseAdmin } from "./supabaseAdmin.js";

const BUCKET = process.env.SUPABASE_MEDIA_BUCKET || "rora-media";

export async function uploadToBucket({ file, folder = "posts", ownerId = null, independent = false }) {
  // Folder identifiers here are produced by backend services, never accepted
  // as a caller's ownership declaration. Unrecognized paths need explicit ID.
  const match = /^(?:users\/(\d+)\/|shell\/posts\/(\d+)$|verse\/[^/]+\/(?:posts|boards)\/(\d+)$|main\/messages\/[^/]+\/(\d+)$)/.exec(folder);
  const inferredOwner = match?.slice(1).find(Boolean);
  const owner = Number(ownerId || inferredOwner) || null;
  if (!owner && !independent) throw Object.assign(new Error("Upload ownership is required"), { code: "media_owner_required" });
  if (owner) {
    const { data: hidden, error: lifecycleError } = await supabaseAdmin.rpc("account_is_hidden", { p_user_id: owner });
    if (lifecycleError || hidden) throw Object.assign(new Error("Upload is unavailable"), { code: "media_owner_unavailable" });
  }
  const { data: bucket, error: bucketError } = await supabaseAdmin.storage.getBucket(BUCKET);
  if (bucketError || !bucket || bucket.public !== false) {
    throw Object.assign(new Error("Private media origin is required"), { code: "media_origin_not_private" });
  }
  const mediaId = crypto.randomUUID();
  if (/\/(?:boards|design)\//.test(folder) || /(?:verse[-/]chat|chat[-/])/.test(folder)) {
    throw Object.assign(new Error("This attachment upload is temporarily unavailable."), { code: "media_audience_unavailable" });
  }
  const ext = path.extname(file.originalname || "") || "";
  const safeExt = ext || guessExt(file.mimetype);

  const name = `${Date.now()}-${crypto.randomUUID()}${safeExt}`;
  const objectKey = `${folder}/${name}`;

  // Register before upload so an interrupted upload still has a cleanup key.
  const { error: registerError } = await supabaseAdmin.from("owned_media_objects").insert({
    id: mediaId, bucket: BUCKET, object_key: objectKey, owner_user_id: owner,
    audience: independent ? "independent" : folder.startsWith("users/") ? "profile" : "owner",
    provenance: independent ? "licensed-source-import" : "upload",
  });
  if (registerError) throw registerError;
  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(objectKey, file.buffer, {
      contentType: file.mimetype,
      upsert: false,
    });

  if (error) throw error;

  return {
    publicUrl: roraApiUrl(`/media/owned/${mediaId}`) || `/media/owned/${mediaId}`,
    bucket: BUCKET,
    mediaId,
    objectKey,
  };
}

function guessExt(mime) {
  if (mime === "image/jpeg") return ".jpg";
  if (mime === "image/png") return ".png";
  if (mime === "image/webp") return ".webp";
  return "";
}
