import {ageSql} from './riskAgeSql.mjs';
const saved=ageSql.slice(ageSql.indexOf('CREATE FUNCTION public.save_main_settings_choices_v1'),ageSql.indexOf('CREATE FUNCTION public.reapply_age_privacy_v1'))
 .replace('CREATE FUNCTION','CREATE OR REPLACE FUNCTION')
 .replace("  IF p_settings #> parts IS NOT NULL AND p_settings #> parts IS DISTINCT FROM r.settings #> parts THEN", "  IF p_settings #> parts IS NOT NULL THEN")
 .replace(' UPDATE public.rora_main_settings SET settings=p_settings,',` IF 'privacy.linkedAccountsVisibility'=ANY(p_choices) THEN
  UPDATE public.user_connectors SET metadata=jsonb_set(coalesce(metadata,'{}'),'{importAudience}',p_settings #> '{privacy,linkedAccountsVisibility}')
   WHERE user_id=p_user AND connector_type='social' AND connector_key='discord';
 END IF;
 UPDATE public.rora_main_settings SET settings=p_settings,`);
export const discordSql=`
-- A bounded correction of unexplained inherited import visibility. No identities
-- or tokens are removed. An evidenced explicit sharing choice survives.
DO $$ BEGIN
 IF (SELECT count(*) FROM public.user_connectors WHERE connector_type='social' AND connector_key='discord')>1000 THEN RAISE EXCEPTION 'discord_backfill_requires_batches'; END IF;
 UPDATE public.user_connectors c SET metadata=coalesce(metadata,'{}')||jsonb_build_object('importAudience',
  coalesce((SELECT value #>> '{}' FROM public.privacy_choices p WHERE p.user_id=c.user_id AND p.path='privacy.linkedAccountsVisibility'),'self'))
 WHERE connector_type='social' AND connector_key='discord' AND metadata->>'importAudience' IS NULL;
 UPDATE public.rora_main_settings s SET settings=jsonb_set(settings,'{privacy}',coalesce(settings->'privacy','{}')||'{"linkedAccountsVisibility":"self"}'),updated_at=clock_timestamp()
 WHERE EXISTS(SELECT 1 FROM public.user_connectors c WHERE c.user_id=s.user_id AND c.connector_key='discord')
 AND NOT EXISTS(SELECT 1 FROM public.privacy_choices p WHERE p.user_id=s.user_id AND p.path='privacy.linkedAccountsVisibility');
 INSERT INTO public.rora_main_settings(user_id,settings,updated_at) SELECT id,'{}',clock_timestamp() FROM public.rora r
 WHERE NOT EXISTS(SELECT 1 FROM public.rora_main_settings s WHERE s.user_id=r.id) ON CONFLICT DO NOTHING;
END $$;
`+saved;
