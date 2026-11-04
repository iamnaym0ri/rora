import { supabase } from '../../shared/db.js';
import { hasExistingFirstGenerationAccess } from '../shared/firstGenerationAdmission.js';
import { contentPolicyCapabilities } from './contentPolicyProjection.js';

const fail = (status, code) => Object.assign(new Error(code), { httpStatus: status, code });
function positiveId(value) {
  if (!/^[1-9]\d*$/.test(String(value)) || !Number.isSafeInteger(Number(value))) throw fail(400, 'invalid_content_policy');
  return Number(value);
}
export function validateContentPolicy(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some(k => !['allowImageSave', 'expectedRevision'].includes(k))
    || typeof body.allowImageSave !== 'boolean' || !Number.isSafeInteger(body.expectedRevision)
    || body.expectedRevision < 0) throw fail(400, 'invalid_content_policy');
  return body;
}
function project(verse, userId) {
  const revision = Number(verse?.content_policy_revision);
  if (typeof verse?.allow_image_save !== 'boolean' || verse?.content_policy_revision == null
    || !Number.isSafeInteger(revision) || revision < 0) throw fail(503, 'content_policy_unavailable');
  return { verseId: Number(verse.verse_id), allowImageSave: verse.allow_image_save, revision,
    capabilities: { canManageContentPolicy: contentPolicyCapabilities(verse, userId).canManageContentPolicy } };
}
export function createContentPolicyService(db = supabase) {
  async function authority(verseId, userId, write) {
    const id = positiveId(verseId), actor = positiveId(userId);
    const { data: verse, error } = await db.from('verses')
      .select('verse_id,owner_user_id,status,is_predefined,template_key,allow_image_save,content_policy_revision')
      .eq('verse_id', id).maybeSingle();
    if (error) throw error;
    if (!verse || verse.status !== 'active') throw fail(404, 'verse_not_found');
    const containment = await db.from('verse_platform_containment').select('state').eq('verse_id', id).maybeSingle();
    if (containment.error) throw containment.error;
    if (containment.data?.state === 'quarantined') throw fail(404, 'verse_not_found');
    // Actual ownership, never a delegated role label. No owner settings are
    // disclosed to an outsider; existing members/predefined personas may read.
    if (write && Number(verse.owner_user_id) !== actor) throw fail(403, 'NOT_VERSE_OWNER');
    if (!write && !await hasExistingFirstGenerationAccess(verse, actor, { db })) throw fail(404, 'verse_not_found');
    return { verse, actor, id };
  }
  return {
    async read({ verseId, userId }) {
      const { verse, actor } = await authority(verseId, userId, false);
      return project(verse, actor);
    },
    async write({ verseId, userId, body }) {
      validateContentPolicy(body);
      const { actor, id } = await authority(verseId, userId, true);
      const { data, error } = await db.rpc('set_verse_content_policy_v1', {
        p_verse_id: id, p_actor: actor, p_allow: body.allowImageSave, p_revision: body.expectedRevision,
      });
      if (error) throw error;
      if (!data || typeof data !== 'object') throw fail(503, 'content_policy_unavailable');
      if (data.code) throw fail({ NOT_VERSE_OWNER:403, verse_not_found:404, content_policy_conflict:409,
        invalid_content_policy:400 }[data.code] || 503, data.code);
      return project(data, actor);
    },
  };
}
export const contentPolicyService = createContentPolicyService();
