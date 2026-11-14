// Generates migration 54 (release 2.2.18a: the Discord picture imported through media admission) from the LIVE
// definitions read read-only on 14 Nov (diag/live-fns, md5 of pg_get_functiondef recorded), with minimal edits.
// The forward step refuses to run unless each live function still has the fingerprint these edits were made against.
//   node docs/reports/release-2218a-2026-11-14/sql/migration-54.gen.mjs .   (from the repo root)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const wt = process.argv[2];
// The live definitions read read-only on 14 Nov (pg_get_functiondef), kept beside this generator.
const live = path.join(path.dirname(new URL(import.meta.url).pathname), 'live-definitions');
const read = (f) => fs.readFileSync(path.join(live, f), 'utf8').replace(/\n+$/, '') + '\n';
const md5 = (t) => crypto.createHash('md5').update(t).digest('hex');
const FNS = {
  slot: { file: 'media_safety_slot_target_check_v1.sql', name: 'media_safety_slot_target_check_v1', md5: 'bcc3b53275dd4b2348bbb5e4c7f4836c' },
  install: { file: 'media_safety_install_slot_v1.clean.sql', name: 'media_safety_install_slot_v1', md5: '1c3accc8f0f3e7e1c887bf2ad38d676b' },
  guard: { file: 'media_safety_admission_write_guard_v1.sql', name: 'media_safety_admission_write_guard_v1', md5: '48e02fa463eacf1b54258b3112ddc2e7' },
  authorize: { file: 'authorize_owned_media_v4.sql', name: 'authorize_owned_media_v4', md5: '0f1a1d8cc0bf1190472b7b4988d2e0ab' },
};
const CONSTRAINT_MD5 = '228e434ff94a9609f48c54636e75efbe';
const OLD_SUBJECTS = ['post', 'comment', 'seed_asset', 'main_dm_message', 'verse_dm_message', 'verse_chat_message', 'user_profile', 'verse_profile', 'board_cover', 'verse_visual', 'verse_resource', 'main_group_avatar'];
const NEW_SUBJECTS = [...OLD_SUBJECTS, 'connector_avatar'];

let authorize = null; // set below
const list = (xs) => xs.map((x) => `'${x}'::text`).join(', ');
const constraint = (xs) => `CHECK ((subject_type = ANY (ARRAY[${list(xs)}])))`;
if (md5(constraint(OLD_SUBJECTS)) !== CONSTRAINT_MD5) throw new Error('the live constraint text differs from the list');
const src = {};
for (const [k, f] of Object.entries(FNS)) {
  src[k] = read(f.file);
  if (md5(src[k]) !== f.md5) throw new Error(`live dump changed: ${f.file}`);
}
function edit(text, from, to, label) {
  if (text.split(from).length !== 2) throw new Error(`edit anchor not unique: ${label}`);
  return text.replace(from, to);
}
let slot = src.slot;
slot = edit(slot, `('verse_resource','verse_resources'), ('main_group_avatar','main_message_threads')) THEN`,
  `('verse_resource','verse_resources'), ('main_group_avatar','main_message_threads'),\n       ('connector_avatar','user_connectors')) THEN`, 'slot pairs');
slot = edit(slot, `THEN 'slot_target_invalid' ELSE 'slot_target_unsupported' END;`, `THEN 'slot_target_invalid' ELSE 'slot_target_unsupported' END;`, 'noop');
slot = edit(slot, `RETURN CASE WHEN tbl IN ('user_profiles','verse_sub_accounts','verse_boards','verses','verse_resources','main_message_threads','verse_engagement_settings')`,
  `RETURN CASE WHEN tbl IN ('user_profiles','verse_sub_accounts','verse_boards','verses','verse_resources','main_message_threads','verse_engagement_settings','user_connectors')`, 'slot tables');
slot = edit(slot, `    ELSE
      ok := false;
    END CASE;`, `    WHEN 'user_connectors' THEN
      -- Release 2.2.18a (migration 54): the Discord picture, imported through admission, installed on the owner's own
      -- Discord connector row at metadata.identity.avatarMedia ({ url, avatarHash, ... }).
      ok := path = ARRAY['identity','avatarMedia'] AND jsonb_typeof(v) = 'object' AND (v ->> 'url') IS NOT NULL
            AND EXISTS (SELECT 1 FROM public.user_connectors c WHERE c.id = key_text::bigint AND c.user_id = p_owner
                         AND c.connector_type = 'social' AND c.connector_key = 'discord');
    ELSE
      ok := false;
    END CASE;`, 'slot case');

let install = src.install;
install = edit(install, `  END CASE;
  IF n <> 1 THEN RAISE EXCEPTION 'slot_target_missing'; END IF;`, `  WHEN 'user_connectors' THEN
    -- Release 2.2.18a (migration 54): the owner's own Discord connector row, under metadata.
    UPDATE public.user_connectors SET metadata = public.media_safety_jsonb_set_path_v1(coalesce(metadata, '{}'::jsonb), path, v), updated_at = now()
     WHERE id = key_text::bigint AND user_id = owner AND connector_type = 'social' AND connector_key = 'discord';
    GET DIAGNOSTICS n = ROW_COUNT;
  END CASE;
  IF n <> 1 THEN RAISE EXCEPTION 'slot_target_missing'; END IF;`, 'install case');

authorize = src.authorize;
authorize = edit(authorize, ` main_privacy jsonb; profile_privacy jsonb; profile_scope text; friend boolean; scope text; author_private boolean;`,
  ` main_privacy jsonb; profile_privacy jsonb; profile_scope text; friend boolean; scope text; author_private boolean; linked_scope text;`, 'authorize declare');
authorize = edit(authorize, ` IF allowed OR (NOT bound AND p_viewer=o.owner_user_id AND o.provenance='upload' AND o.created_at>now()-interval '1 hour') THEN RETURN NEXT o; END IF;`,
  ` -- Release 2.2.18a (migration 54): the Discord picture on the owner's own linked Discord connector card, to whoever the
 -- owner's Linked accounts setting lets see linked accounts (within the profile's own visibility); the owner always.
 FOR r IN SELECT c.id FROM user_connectors c WHERE c.user_id=o.owner_user_id AND c.connector_type='social' AND c.connector_key='discord'
   AND c.status='linked' AND media_value_references_v1(c.metadata #> '{identity,avatarMedia}',o) LOOP
  bound:=true;
  IF copyright_use_restricted_v1('user_connectors',r.id::text,o.id) THEN CONTINUE; END IF;
  linked_scope:=coalesce(main_privacy->>'linkedAccountsVisibility',profile_privacy->>'linked_accounts_visibility','self');
  allowed:=allowed OR p_viewer=o.owner_user_id OR ((profile_scope IN ('public','everyone') OR (profile_scope IN ('friends','followers') AND friend))
    AND (linked_scope='public' OR (linked_scope='friends' AND friend)));
 END LOOP;
 IF allowed OR (NOT bound AND p_viewer=o.owner_user_id AND o.provenance='upload' AND o.created_at>now()-interval '1 hour') THEN RETURN NEXT o; END IF;`, 'authorize branch');

let guard = src.guard;
guard = edit(guard, `IF NEW.subject_type IN ('user_profile','verse_profile','board_cover','verse_visual','verse_resource','main_group_avatar') THEN`,
  `IF NEW.subject_type IN ('user_profile','verse_profile','board_cover','verse_visual','verse_resource','main_group_avatar','connector_avatar') THEN`, 'guard slots');

const header = `-- Migration 54 (release 2.2.18a, owner 14 Nov 2026: "could you do the import if I approved it"; the Discord picture
-- shown on the connector card). Applied only with the owner's approval in the 2.2.18a grant, BEFORE the API.
--
-- A new media-admission subject, connector_avatar: a copy of the person's Discord picture, fetched by the API from
-- Discord's CDN, staged like any upload (layer 1: known-content and child-safety matching, before it is stored), admitted
-- exactly like Main's profile picture (layer 2: SafeSearch under the 8 Nov rule) and released by the database into the
-- person's own Discord connector row at metadata.identity.avatarMedia. Until it is released the card shows the Discord
-- mark. Never a person's review queue, as Main's.
--
-- Changes, each from the LIVE definition (read 14 Nov; the forward step refuses to run if any live definition changed):
--   media_admissions_subject_type_check     + 'connector_avatar'
--   media_safety_admission_write_guard_v1   connector_avatar is a slot subject (a pending target is required)
--   media_safety_slot_target_check_v1       ('connector_avatar','user_connectors'): the owner's own social/discord
--                                           row, path exactly identity.avatarMedia, an object value with a url
--   media_safety_install_slot_v1            installs it under user_connectors.metadata
--   authorize_owned_media_v4                serves it to whoever the owner's Linked accounts setting allows (within
--                                           the profile's visibility; blocks and account state as for every object)
-- Nothing else: the hold (slot subjects have no state row), the release, the decision writer and the worker are
-- unchanged. Verify: ..._54_connector_avatar_admission.verify.sql. Rollback: ..._54_connector_avatar_admission.rollback.sql.
`;
const precondition = `DO $$
BEGIN
${Object.values(FNS).map((f) => `  IF md5(pg_get_functiondef('public.${f.name}'::regproc)) IS DISTINCT FROM '${f.md5}' THEN RAISE EXCEPTION 'migration_54_live_definition_changed: ${f.name}'; END IF;`).join('\n')}
  -- The live list, or the same list NOT VALID (as this migration's rollback leaves it).
  IF (SELECT md5(pg_get_constraintdef(oid)) FROM pg_constraint WHERE conname = 'media_admissions_subject_type_check' AND conrelid = 'public.media_admissions'::regclass)
     NOT IN ('${CONSTRAINT_MD5}', '${md5(constraint(OLD_SUBJECTS) + ' NOT VALID')}') THEN RAISE EXCEPTION 'migration_54_live_constraint_changed'; END IF;
END $$;`;
const forward = `${header}BEGIN;
SET LOCAL lock_timeout = '5s';
${precondition}
ALTER TABLE public.media_admissions DROP CONSTRAINT media_admissions_subject_type_check;
ALTER TABLE public.media_admissions ADD CONSTRAINT media_admissions_subject_type_check ${constraint(NEW_SUBJECTS)};
${slot.trimEnd()};

${install.trimEnd()};

${guard.trimEnd()};

${authorize.trimEnd()};
COMMIT;
`;
const rollback = `-- Rollback of migration 54 (release 2.2.18a): the three functions back to their live definitions of 14 Nov (byte for
-- byte), and the subject list without connector_avatar (NOT VALID, so connector_avatar admissions already recorded stay
-- as history; none can be written or released after this). Run after the API is back on 2.2.18 (which never writes
-- connector_avatar). An avatar already installed stays on the connector row; the 2.2.18 card shows it as before.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE public.media_admissions DROP CONSTRAINT media_admissions_subject_type_check;
ALTER TABLE public.media_admissions ADD CONSTRAINT media_admissions_subject_type_check ${constraint(OLD_SUBJECTS)} NOT VALID;
${src.slot.trimEnd()};

${src.install.trimEnd()};

${src.guard.trimEnd()};

${src.authorize.trimEnd()};
COMMIT;
`;
const fwdFns = { slot, install, guard, authorize };
const verify = `-- Post-apply check for migration 54. Fails CLOSED. Read-only catalog checks, then the runtime identity: a fixture
-- connector_avatar admission inserted and installed inside a transaction that is rolled back.
BEGIN TRANSACTION READ ONLY;
DO $$
BEGIN
${Object.entries(FNS).map(([k, f]) => `  IF md5(pg_get_functiondef('public.${f.name}'::regproc)) IS DISTINCT FROM '${md5(fwdFns[k].trimEnd() + '\n')}' THEN RAISE EXCEPTION 'migration_54_verify_${k}'; END IF;`).join('\n')}
  IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'media_admissions_subject_type_check' AND conrelid = 'public.media_admissions'::regclass)
     IS DISTINCT FROM $c$${constraint(NEW_SUBJECTS)}$c$ THEN RAISE EXCEPTION 'migration_54_verify_constraint'; END IF;
END $$;
COMMIT;
BEGIN;
DO $$
DECLARE conn record; other record; t jsonb; refused text;
BEGIN
  SELECT id, user_id INTO conn FROM public.user_connectors WHERE connector_type = 'social' AND connector_key = 'discord' ORDER BY id LIMIT 1;
  IF conn.id IS NULL THEN
    RAISE NOTICE 'migration_54_verify_ok (catalog only: no Discord connector row to exercise yet)';
    RETURN;
  END IF;
  t := jsonb_build_object('table', 'user_connectors', 'key', jsonb_build_object('id', conn.id), 'path', '["identity","avatarMedia"]'::jsonb,
         'value', jsonb_build_object('url', '/media/owned/00000000-0000-4000-8000-000000000054', 'avatarHash', repeat('a', 32)));
  IF public.media_safety_slot_target_check_v1('connector_avatar', conn.id || ':avatarMedia', t, conn.user_id) IS NOT NULL THEN RAISE EXCEPTION 'migration_54_verify_target_refused'; END IF;
  IF public.media_safety_slot_target_check_v1('connector_avatar', conn.id || ':avatarMedia', t, conn.user_id + 1) IS NULL THEN RAISE EXCEPTION 'migration_54_verify_other_owner_accepted'; END IF;
  IF public.media_safety_slot_target_check_v1('connector_avatar', conn.id || ':avatarMedia', jsonb_set(t, '{path}', '["identity","displayName"]'), conn.user_id) IS NULL THEN RAISE EXCEPTION 'migration_54_verify_other_path_accepted'; END IF;
  IF public.media_safety_slot_target_check_v1('user_profile', conn.id || ':avatarMedia', t, conn.user_id) IS NULL THEN RAISE EXCEPTION 'migration_54_verify_wrong_subject_accepted'; END IF;
  RAISE NOTICE 'migration_54_verify_ok';
END $$;
ROLLBACK;
`;
const dir = path.join(wt, 'backend-logic/scripts/sql');
const base = 'PLATFORM_SWEEP_2026-11-14_54_connector_avatar_admission';
fs.writeFileSync(path.join(dir, `${base}.sql`), forward);
fs.writeFileSync(path.join(dir, `${base}.rollback.sql`), rollback);
fs.writeFileSync(path.join(dir, `${base}.verify.sql`), verify);
for (const f of ['', '.rollback', '.verify']) {
  const t = fs.readFileSync(path.join(dir, `${base}${f}.sql`));
  console.log(`${base}${f}.sql  sha256 ${crypto.createHash('sha256').update(t).digest('hex').slice(0, 16)}  ${t.length} bytes`);
}
