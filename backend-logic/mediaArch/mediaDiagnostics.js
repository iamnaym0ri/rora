// Internal operator diagnosis only. Never send these distinctions through the
// public 404 boundary: private existence/audiences are not public information.
export async function diagnoseMedia(db, { id, viewerId = null }) {
  const { rows: [object] } = await db.query('SELECT * FROM owned_media_objects WHERE id=$1', [id]);
  if (!object) return { code: 'missing_technical_registration' };
  const params=[object.bucket,object.object_key];
  const {rows:[state]}=await db.query(`SELECT
    EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id=$1 AND name=$2) bytes_present,
    EXISTS(SELECT 1 FROM media_storage_references WHERE bucket=$1 AND object_key=$2 AND active) has_parent,
    EXISTS(SELECT 1 FROM media_storage_fences WHERE bucket=$1 AND object_key=$2 AND state<>'live') removed`,params);
  if(object.deleted_at||state.removed)return {code:'removal_or_erasure'};
  if(object.audience==='independent'){
    const {rows:[review]}=await db.query('SELECT public_delivery AND review_until>now() eligible FROM media_delivery_reviews WHERE object_id=$1',[id]);
    if(!review?.eligible)return {code:'operator_rights_review_gate'};
  }
  if(!state.bytes_present)return {code:'missing_bytes'};
  const {rows}=await db.query('SELECT id FROM authorize_owned_media($1,$2)',[id,viewerId]);
  if(rows.length)return {code:'authorized'};
  const {rows:[restriction]}=await db.query(`SELECT EXISTS(SELECT 1 FROM copyright_use_restrictions c WHERE c.active AND
    ((c.source_table='owned_media_objects' AND c.source_id=$1::text) OR EXISTS(SELECT 1 FROM media_storage_references r WHERE r.bucket=$2 AND r.object_key=$3 AND r.source_table=c.source_table AND r.source_id=c.source_id))) copyright,
    EXISTS(SELECT 1 FROM media_storage_references r JOIN moderation_subject_state m ON m.subject_id=r.source_id
      AND m.subject_type=CASE r.source_table WHEN 'rora_posts' THEN 'post' WHEN 'main_messages' THEN 'main_dm_message' WHEN 'dm_messages' THEN 'verse_dm_message' WHEN 'verse_chat_messages' THEN 'verse_chat_message' WHEN 'verse_resources' THEN 'resource' END
      WHERE r.bucket=$2 AND r.object_key=$3 AND m.visibility_state<>'visible') moderated`,[id,...params]);
  if(restriction.copyright)return {code:'copyright_use_restricted'};
  if(restriction.moderated)return {code:'moderation_restricted'};
  if (!state.has_parent) return {code:'invalid_or_missing_parent'};
  const owner = await db.query('SELECT id FROM authorize_owned_media($1,$2)',[id,object.owner_user_id]);
  return {code:owner.rowCount?'audience_restricted':'parent_or_account_unavailable'};
}
