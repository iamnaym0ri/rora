// OWNER-APPLIED DATA PROPOSAL ONLY. No production execution CLI.
// MAIN-B4 decision 2026-10-17. Exact identities confirmed read-only in
// docs/reports/main-batch4/server/evidence/catalog-owner-policy-before.json.
import { createHash } from 'node:crypto';
import { FIRST_GENERATION_VERSES } from '../verseArch/shared/legacyVerseCatalog.js';

export const firstGenerationBefore = Object.freeze(FIRST_GENERATION_VERSES.map(row => Object.freeze({
  ...row,
  visibility: [1,2,3,4,13].includes(row.verseId) ? 'public' : row.verseId === 139 ? 'unlisted' : 'invite_only',
  builderPrivacy: row.verseId <= 4 ? null : row.verseId === 13 ? 'public' : row.verseId === 139 ? 'unlisted' : 'invite_only',
})));
const value = text => text == null ? 'NULL' : `'${text.replaceAll("'", "''")}'`;
const tuples = firstGenerationBefore.map(row => `(${row.verseId},${value(row.slug)},${value(row.visibility)},${value(row.builderPrivacy)})`).join(',\n');

export const batch4FirstGenerationDataSql = `
DO $b4$
DECLARE v record; expected record; changed integer := 0;
BEGIN
  -- Fixed scope, transactional preconditions; no discovery based on missing metadata.
  FOR expected IN SELECT * FROM (VALUES ${tuples}) AS x(id,slug,visibility,privacy)
  LOOP
    SELECT * INTO v FROM public.verses WHERE verse_id=expected.id FOR UPDATE;
    IF NOT FOUND OR v.slug IS DISTINCT FROM expected.slug OR v.status IS DISTINCT FROM 'active'
      OR v.is_predefined IS DISTINCT FROM (expected.id <= 4)
      OR v.compiled_payload->'manifest'->'recipe'->>'key' IS NOT NULL
      OR v.compiled_payload->'manifest'->>'configAuthority' = 'canonical'
      OR EXISTS(SELECT 1 FROM public.verse_recipe_instances WHERE verse_id=expected.id)
    THEN RAISE EXCEPTION 'B4 first-generation identity drift at %', expected.id; END IF;
    IF NOT ((v.visibility IS NOT DISTINCT FROM expected.visibility
        AND v.builder_config->>'privacy' IS NOT DISTINCT FROM expected.privacy)
      OR (v.visibility = 'invite_only'
        AND v.builder_config->>'privacy' IS NOT DISTINCT FROM CASE WHEN expected.id <= 4 THEN NULL ELSE 'invite_only' END))
    THEN RAISE EXCEPTION 'B4 first-generation visibility drift at %', expected.id; END IF;
    -- Predefined rows have no builder privacy field; keep their configuration intact.
    IF v.visibility <> 'invite_only' THEN
      UPDATE public.verses SET visibility='invite_only',
        builder_config=CASE WHEN expected.id <= 4 THEN builder_config
          ELSE jsonb_set(coalesce(builder_config,'{}'::jsonb),'{privacy}','"invite_only"'::jsonb) END
        WHERE verse_id=expected.id;
      changed := changed + 1;
    END IF;
  END LOOP;
  RAISE NOTICE 'B4 first-generation rows changed: % (expected initial 6; replay 0)', changed;
END $b4$;
`;


// Current deployed authority, read-only pinned before changing admission.
// Preserve all post tiers, author privacy, moderation, copyright and contact gates.
export const firstGenerationMediaBeforeSha256 = 'e03159ad06c0333e53fdae60697a14616345f3272ba1ff397c8d841e2d3f423e';
export function buildBatch4FirstGenerationSql(currentMediaDefinition) {
  if (createHash('sha256').update(currentMediaDefinition).digest('hex') !== firstGenerationMediaBeforeSha256)
    throw new Error('B4 media authority drift; review current function before applying');
  const legacyPersona = coordinate => `EXISTS(SELECT 1 FROM public.verses fg JOIN public.verse_sub_accounts seat
    ON seat.user_id=p_viewer AND (seat.verse_id IS NULL OR seat.verse_id=fg.verse_id)
    AND media_canonical_verse_type_v1(seat.versetype)=media_canonical_verse_type_v1(fg.template_key)
    WHERE fg.verse_id=${coordinate} AND fg.verse_id IN (1,2,3,4) AND fg.is_predefined
      AND fg.status='active' AND seat.deactivated_at IS NULL AND seat.purged_at IS NULL)`;
  let definition=currentMediaDefinition;
  for (const [prefix, coordinate, count] of [
    ["r.verse_visibility='public' OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.resolved_verse_id", 'r.resolved_verse_id', 2],
    ["r.verse_visibility='public' OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.verse_id", 'r.verse_id', 1],
    ["r.visibility='public' OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.verse_id", 'r.verse_id', 1],
  ]) {
    if (definition.split(prefix).length - 1 !== count) throw new Error('B4 media audience guard shape drift');
    definition=definition.replaceAll(prefix, prefix.replace(' OR EXISTS(', ` OR ${legacyPersona(coordinate)} OR EXISTS(`));
  }
  const fingerprint = createHash('md5').update(currentMediaDefinition).digest('hex');
  const preflight = `DO $b4_media$ BEGIN
    IF md5(pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure)) <> '${fingerprint}'
    THEN RAISE EXCEPTION 'B4 media authority drift; review before applying'; END IF;
  END $b4_media$;\n`;
  return preflight + definition + ';\n' + batch4FirstGenerationDataSql;
}
