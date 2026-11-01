import { projectStorageObject } from "../mediaArch/mediaProjection.js";
import { roraApiUrl } from "../mediaArch/mediaReference.js";
import { stageMediaUpload } from "./stagedMediaUpload.js";
import { uploadOperatorMedia } from "./operatorMediaUpload.js";
import { supabaseAdmin } from "./supabaseAdmin.js";
import { mediaError } from "./mediaErrors.js";

const BUCKET = process.env.SUPABASE_MEDIA_BUCKET || "rora-media";

export async function uploadToBucket({ file, folder = "posts", ownerId = null, independent = false, requestKey, forwardCopy = null, intendedUse }) {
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
  const staged = await stageMediaUpload({
    file, bucket: BUCKET, folder, ownerId: owner, requestKey,
    audience: folder.startsWith("users/") ? "profile" : "owner",
    // CS-6 item 4: set only by the Main DM forward, after verifiedForwardSource (never from a request).
    ...(forwardCopy ? { forwardCopy } : {}),
    // PS-FUNC-API-066: set only by the composer stage (shared/composerStagedMedia.js), never from a request.
    ...(intendedUse ? { intendedUse } : {}),
  });
  const { mediaId, objectKey } = staged;

  const projected = projectStorageObject({ bucket: BUCKET, objectKey });
  if (projected) {
    let aliasError = null;
    try {
      ({ error: aliasError } = await supabaseAdmin.rpc('register_media_upload_alias_v1', { p_object: mediaId, p_owner: owner, p_url: projected }));
    } catch (cause) {
      aliasError = cause;
    }
    // Retrying the same request key reuses the stored stage and object.
    if (aliasError) throw mediaError('media_upload_transient', { cause: aliasError, reason: 'alias_registration_failed' });
  }
  return {
    publicUrl: projected || roraApiUrl(`/media/owned/${mediaId}`) || `/media/owned/${mediaId}`,
    bucket: BUCKET,
    mediaId,
    objectKey,
    // Admission evidence (additive): the digest of the exact stored bytes, the
    // normalized MIME, the size and the media class from shared/mediaClasses.js.
    sha256: staged.sha256,
    mime: staged.mime,
    bytes: staged.bytes,
    mediaClass: staged.mediaClass,
  };
}
