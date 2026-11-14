// Release 2.2.19 (owner item 19): generates migration 55 (learning for every account) from the LIVE definitions
// saved read-only on 14 Nov 2026 (live-definitions/, pg_get_functiondef). Each change is an exact, single-occurrence
// edit of the live text, so the forward installs the live function with only that change, and the rollback restores
// the live text byte for byte. Run: node docs/reports/release-2219-2026-11-14/sql/migration-55.gen.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const out = path.join(root, 'backend-logic/scripts/sql');
const BASE = 'PLATFORM_SWEEP_2026-11-14_55_learning_for_every_account';
const live = (name) => { const s = fs.readFileSync(path.join(here, 'live-definitions', `${name}.sql`), 'utf8'); return s.endsWith('\n') ? s.slice(0, -1) : s; };
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
const once = (text, a, b, label) => {
  const n = text.split(a).length - 1;
  if (n !== 1) throw new Error(`${label}: expected one occurrence, found ${n}`);
  return text.replace(a, () => b);
};

const LIVE = { guard: live('guard_age_settings_v1'), baseline: live('protective_settings_v1'), optional: live('guard_optional_learning_v1') };
const MD5 = Object.fromEntries(Object.entries(LIVE).map(([k, v]) => [k, md5(v)]));

// 1. The age guard keeps minor mode's privacy defaults and no longer protects the learning switches.
let guard = once(LIVE.guard,
  ` FOREACH p IN ARRAY ARRAY['privacy.profileVisibility','privacy.linkedAccountsVisibility','privacy.directMessagePolicy','privacy.friendRequestPolicy',\n 'verseSystem.data.allowPersonalization','verseSystem.data.allowTasteLearning','verseSystem.data.allowCooccurrenceLearning'] LOOP`,
  ` -- Release 2.2.19 (migration 55): the learning switches are no longer protected by age; minor mode keeps these.\n FOREACH p IN ARRAY ARRAY['privacy.profileVisibility','privacy.linkedAccountsVisibility','privacy.directMessagePolicy','privacy.friendRequestPolicy'] LOOP`,
  'guard paths');
guard = once(guard,
  `   IF parts[1]='privacy' THEN NEW.settings:=NEW.settings||jsonb_build_object('privacy',coalesce(NEW.settings->'privacy','{}')||jsonb_build_object(parts[2],baseline #> parts));\n   ELSE NEW.settings:=NEW.settings||jsonb_build_object('verseSystem',coalesce(NEW.settings->'verseSystem','{}')||jsonb_build_object('data',coalesce(NEW.settings #> '{verseSystem,data}','{}')||jsonb_build_object(parts[3],false))); END IF;`,
  `   NEW.settings:=NEW.settings||jsonb_build_object('privacy',coalesce(NEW.settings->'privacy','{}')||jsonb_build_object(parts[2],baseline #> parts));`,
  'guard baseline write');

// 2. The protective baseline no longer writes the learning switches false.
const baseline = once(LIVE.baseline,
  ` 'friendRequestPolicy',CASE WHEN doc #>> '{privacy,friendRequestPolicy}'='none' THEN 'none' ELSE 'friends_of_friends' END),\n 'verseSystem',coalesce(doc->'verseSystem','{}')||jsonb_build_object('data',coalesce(doc #> '{verseSystem,data}','{}')||\n '{"allowPersonalization":false,"allowTasteLearning":false,"allowCooccurrenceLearning":false}'::jsonb))`,
  ` 'friendRequestPolicy',CASE WHEN doc #>> '{privacy,friendRequestPolicy}'='none' THEN 'none' ELSE 'friends_of_friends' END))\n -- Release 2.2.19 (migration 55): learning starts on at every age; the baseline leaves verseSystem as it is.`,
  'baseline learning');

// 3. "No settings row" means the defaults (learning on), as account_learning_allowed already reads it.
const optional = once(LIVE.optional,
  ` IF doc IS NULL OR doc #>> '{verseSystem,data,allowPersonalization}'='false' OR doc #>> '{verseSystem,data,allowTasteLearning}'='false'`,
  ` -- Release 2.2.19 (migration 55): no settings row is the defaults (learning on), as account_learning_allowed reads it.\n IF doc #>> '{verseSystem,data,allowPersonalization}'='false' OR doc #>> '{verseSystem,data,allowTasteLearning}'='false'`,
  'optional no-row');

const NEW = { guard, baseline, optional };
const NEWMD5 = Object.fromEntries(Object.entries(NEW).map(([k, v]) => [k, md5(v)]));
const FN = { guard: 'guard_age_settings_v1', baseline: 'protective_settings_v1', optional: 'guard_optional_learning_v1' };
const fp = (k) => `md5(pg_get_functiondef('public.${FN[k]}'::regproc))`;

// The accounts whose learning off the age guard wrote: all three switches false, cleaned up by the 13 Sep 2026
// rollout (its batch requested every cleanup between 00:41 and 00:48Z) and never since, with no recorded learning
// choice (an explicit save records one, settings_explicit_v1 or parent_link_v1) and no parent link.
const ROWS = `SELECT s.user_id FROM public.rora_main_settings s JOIN public.learning_cleanup_state c ON c.user_id = s.user_id
 WHERE s.settings #>> '{verseSystem,data,allowPersonalization}' = 'false'
   AND s.settings #>> '{verseSystem,data,allowTasteLearning}' = 'false'
   AND s.settings #>> '{verseSystem,data,allowCooccurrenceLearning}' = 'false'
   AND c.requested_at >= '2026-09-13 00:41:00+00' AND c.requested_at < '2026-09-13 00:48:00+00' AND NOT c.pending
   AND NOT EXISTS (SELECT 1 FROM public.privacy_choices pc WHERE pc.user_id = s.user_id AND pc.path LIKE 'verseSystem.data.%')
   AND NOT EXISTS (SELECT 1 FROM public.parent_link_controls pl WHERE pl.teen_user_id = s.user_id)`;
const ANY_OFF = `(s.settings #>> '{verseSystem,data,allowPersonalization}' = 'false' OR s.settings #>> '{verseSystem,data,allowTasteLearning}' = 'false' OR s.settings #>> '{verseSystem,data,allowCooccurrenceLearning}' = 'false')`;

const header = (kind) => `-- Release 2.2.19 (owner item 19), migration 55: learning for every account (${kind}).
--
-- Owner decision, 14 Nov 2026: "We should change the policy, its not like we are sending the data anywhere outside of
-- rora plus we already have the parental controls so no need to be too uptight, can be change and allow taste learning
-- for all accounts" and "also no notice". Taste learning is allowed on every account, minor mode included; the person
-- can turn it off (Verse Settings > Data & Learning) and a linked parent can turn it off for a teen. Minor mode keeps
-- its privacy defaults and its chronological, following-based feeds (personalised ordering is an API rule, unchanged).
--
--   guard_age_settings_v1       no longer protects (or writes false into) the three verseSystem.data learning switches
--   protective_settings_v1      the protective baseline leaves verseSystem as it is
--   guard_optional_learning_v1  no settings row means the defaults (learning on), as account_learning_allowed reads it
--   rows: the learning offs the age guard wrote (the 13 Sep 2026 rollout) become the default: the three keys are removed
--         (the API's default is on). An off a person or a linked parent chose stays. Counted, and refused unless the
--         count is the expected one:  psql -v ON_ERROR_STOP=1 -v expected=<n> -f ${BASE}.sql
--
-- Generated by docs/reports/release-2219-2026-11-14/sql/migration-55.gen.mjs from the live definitions (md5
-- preconditions). Verify: ${BASE}.verify.sql. Rollback: ${BASE}.rollback.sql.
`;

const forward = `${header('forward')}BEGIN;
SET LOCAL lock_timeout = '5s';
SELECT set_config('m55.expected', :'expected', true);
DO $m55$ BEGIN
  IF ${fp('guard')} <> '${MD5.guard}' THEN RAISE EXCEPTION 'm55_precondition: guard_age_settings_v1 is not the live definition this was generated from'; END IF;
  IF ${fp('baseline')} <> '${MD5.baseline}' THEN RAISE EXCEPTION 'm55_precondition: protective_settings_v1 is not the live definition this was generated from'; END IF;
  IF ${fp('optional')} <> '${MD5.optional}' THEN RAISE EXCEPTION 'm55_precondition: guard_optional_learning_v1 is not the live definition this was generated from'; END IF;
END $m55$;
CREATE TEMP TABLE m55_rows ON COMMIT DROP AS
${ROWS};
DO $m55$ DECLARE n int := (SELECT count(*) FROM m55_rows); expected int := current_setting('m55.expected')::int; kept int;
BEGIN
  IF n <> expected THEN RAISE EXCEPTION 'm55_unexpected_rows: % (expected %)', n, expected; END IF;
  SELECT count(*) INTO kept FROM public.rora_main_settings s WHERE ${ANY_OFF} AND s.user_id NOT IN (SELECT user_id FROM m55_rows);
  RAISE NOTICE 'm55: % account(s) to the default, % account(s) keep an off that is not the age guard''s', n, kept;
END $m55$;
-- The definitions first: under the old guard the rewrite below would be written back to false.
${NEW.baseline};
${NEW.guard};
${NEW.optional};
UPDATE public.rora_main_settings s
   SET settings = s.settings #- '{verseSystem,data,allowPersonalization}' #- '{verseSystem,data,allowTasteLearning}' #- '{verseSystem,data,allowCooccurrenceLearning}',
       updated_at = clock_timestamp()
 WHERE s.user_id IN (SELECT user_id FROM m55_rows);
DO $m55$ DECLARE n int := (SELECT count(*) FROM m55_rows); still_off int; not_allowed int; queued int;
BEGIN
  SELECT count(*) INTO still_off FROM public.rora_main_settings s WHERE s.user_id IN (SELECT user_id FROM m55_rows) AND ${ANY_OFF};
  SELECT count(*) INTO not_allowed FROM m55_rows r WHERE NOT public.account_learning_allowed(r.user_id, NULL) AND NOT public.account_is_hidden(r.user_id);
  SELECT count(*) INTO queued FROM public.learning_cleanup_state c WHERE c.user_id IN (SELECT user_id FROM m55_rows) AND c.pending;
  IF still_off <> 0 OR not_allowed <> 0 OR queued <> 0 THEN
    RAISE EXCEPTION 'm55_postcondition: still off %, not allowed %, cleanup queued %', still_off, not_allowed, queued;
  END IF;
  IF ${fp('guard')} <> '${NEWMD5.guard}' OR ${fp('baseline')} <> '${NEWMD5.baseline}' OR ${fp('optional')} <> '${NEWMD5.optional}' THEN
    RAISE EXCEPTION 'm55_postcondition: a definition is not the generated one';
  END IF;
  RAISE NOTICE 'm55_ok: % account(s) on the default (learning on)', n;
END $m55$;
COMMIT;
`;

const rollback = `${header('rollback')}--
-- Restores the three live definitions byte for byte, then the 13 Sep 2026 regime for minor mode: its learning
-- switches false again (the old protective baseline; the old guard then keeps them so). Adults keep their values. The
-- trigger durable_learning_withdrawal queues the Hub learning cleanup for those accounts, as the old rules did.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m55r$ BEGIN
  IF ${fp('guard')} <> '${NEWMD5.guard}' OR ${fp('baseline')} <> '${NEWMD5.baseline}' OR ${fp('optional')} <> '${NEWMD5.optional}' THEN
    RAISE EXCEPTION 'm55_rollback_precondition: migration 55 is not the installed definition';
  END IF;
END $m55r$;
${LIVE.baseline};
${LIVE.guard};
${LIVE.optional};
UPDATE public.rora_main_settings s
   SET settings = s.settings || jsonb_build_object('verseSystem', coalesce(s.settings->'verseSystem','{}') || jsonb_build_object('data',
         coalesce(s.settings #> '{verseSystem,data}','{}') || '{"allowPersonalization":false,"allowTasteLearning":false,"allowCooccurrenceLearning":false}'::jsonb)),
       updated_at = clock_timestamp()
  FROM public.rora r
 WHERE r.id = s.user_id AND coalesce(public.protective_age_v2(r.is_minor, r.birth_date), true)
   AND NOT EXISTS (SELECT 1 FROM public.privacy_choices pc WHERE pc.user_id = s.user_id AND pc.path LIKE 'verseSystem.data.%' AND pc.value = 'true'::jsonb);
DO $m55r$ BEGIN
  IF ${fp('guard')} <> '${MD5.guard}' OR ${fp('baseline')} <> '${MD5.baseline}' OR ${fp('optional')} <> '${MD5.optional}' THEN
    RAISE EXCEPTION 'm55_rollback_postcondition: a definition is not the live one';
  END IF;
  RAISE NOTICE 'm55_rollback_ok';
END $m55r$;
COMMIT;
`;

const verify = `-- Release 2.2.19, migration 55 verify: the installed definitions and their runtime behaviour (in a transaction that
-- is rolled back: nothing it writes stays). Expect NOTICE migration_55_verify_ok.
BEGIN;
DO $m55v$ BEGIN
  IF ${fp('guard')} <> '${NEWMD5.guard}' OR ${fp('baseline')} <> '${NEWMD5.baseline}' OR ${fp('optional')} <> '${NEWMD5.optional}' THEN
    RAISE EXCEPTION 'migration_55_verify: a definition is not migration 55''s';
  END IF;
  IF public.protective_settings_v1('{"verseSystem":{"data":{"allowTasteLearning":true}}}'::jsonb) #>> '{verseSystem,data,allowTasteLearning}' <> 'true' THEN
    RAISE EXCEPTION 'migration_55_verify: the baseline still writes learning';
  END IF;
  IF public.protective_settings_v1('{"privacy":{"profileVisibility":"public"}}'::jsonb) #>> '{privacy,profileVisibility}' <> 'friends' THEN
    RAISE EXCEPTION 'migration_55_verify: the baseline lost its privacy defaults';
  END IF;
END $m55v$;
DO $m55v$ DECLARE u bigint; got jsonb;
BEGIN
  -- A minor-mode account may now save learning on without a recorded choice (rolled back below).
  SELECT s.user_id INTO u FROM public.rora_main_settings s JOIN public.rora r ON r.id = s.user_id
   WHERE coalesce(public.protective_age_v2(r.is_minor, r.birth_date), true) ORDER BY s.user_id LIMIT 1;
  IF u IS NOT NULL THEN
    UPDATE public.rora_main_settings SET settings = jsonb_set(coalesce(settings,'{}'), '{verseSystem}', coalesce(settings->'verseSystem','{}') || '{"data":{"allowPersonalization":true,"allowTasteLearning":true,"allowCooccurrenceLearning":true}}'::jsonb) WHERE user_id = u RETURNING settings INTO got;
    IF got #>> '{verseSystem,data,allowTasteLearning}' <> 'true' THEN RAISE EXCEPTION 'migration_55_verify: the guard wrote learning back'; END IF;
  END IF;
END $m55v$;
ROLLBACK;
DO $m55v$ BEGIN RAISE NOTICE 'migration_55_verify_ok'; END $m55v$;
`;

fs.writeFileSync(path.join(out, `${BASE}.sql`), forward);
fs.writeFileSync(path.join(out, `${BASE}.rollback.sql`), rollback);
fs.writeFileSync(path.join(out, `${BASE}.verify.sql`), verify);
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(out, f))).digest('hex').slice(0, 16);
console.log(JSON.stringify({ live: MD5, generated: NEWMD5, sha256: { forward: sha(`${BASE}.sql`), rollback: sha(`${BASE}.rollback.sql`), verify: sha(`${BASE}.verify.sql`) } }, null, 1));
