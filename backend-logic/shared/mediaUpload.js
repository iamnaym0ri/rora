import { projectStorageObject } from "../mediaArch/mediaProjection.js";
import { roraApiUrl } from "../mediaArch/mediaReference.js";
import { stageMediaUpload } from "./stagedMediaUpload.js";
import { uploadOperatorMedia } from "./operatorMediaUpload.js";
import { supabaseAdmin } from "./supabaseAdmin.js";

const BUCKET = process.env.SUPABASE_MEDIA_BUCKET || "rora-media";

export async function uploadToBucket({ file, folder = "posts", ownerId = null, independent = false, requestKey }) {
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
  // Only the existing server-side source importer supplies this flag. Ordinary
  // account upload routes never read it from a request or infer it from a role.
  if (independent) return uploadOperatorMedia({ file, bucket: BUCKET, folder, ownerId: owner });
  const { mediaId, objectKey } = await stageMediaUpload({
    file, bucket: BUCKET, folder, ownerId: owner, requestKey,
    audience: folder.startsWith("users/") ? "profile" : "owner",
  });

  const projected = projectStorageObject({ bucket: BUCKET, objectKey });
  if (projected) {
    const { error } = await supabaseAdmin.rpc('register_media_upload_alias_v1', { p_object: mediaId, p_owner: owner, p_url: projected });
    if (error) throw Object.assign(new Error('Could not finalize the image URL. Please retry.'), { code: 'media_upload_incomplete', status: 503 });
  }
  return {
    publicUrl: projected || roraApiUrl(`/media/owned/${mediaId}`) || `/media/owned/${mediaId}`,
    bucket: BUCKET,
    mediaId,
    objectKey,
  };
}
