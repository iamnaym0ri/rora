// Compatible live SQL repair; no standalone migration file. Also imported by
// the disposable PostgreSQL proof. The existing ledger records the exact SQL.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import dotenv from 'dotenv';
import pg from 'pg';

export const favouriteSql = `
CREATE OR REPLACE FUNCTION public.set_verse_favourite_v1(
  p_user_id bigint, p_verse_type text, p_verse_id bigint DEFAULT NULL,
  p_favourited boolean DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  doc jsonb; prefs jsonb; ids jsonb; keys jsonb; ordering jsonb;
  token text; wanted boolean; existing boolean; eligible boolean;
BEGIN
  IF p_user_id IS NULL OR p_user_id <= 0 OR coalesce(length(trim(p_verse_type)),0) = 0
     OR (p_verse_id IS NOT NULL AND p_verse_id <= 0) THEN
    RAISE EXCEPTION 'invalid_favourite' USING ERRCODE='22023';
  END IF;
  p_verse_type := lower(trim(p_verse_type));
  -- Lock preference writes for one user, across processes and browser tabs.
  INSERT INTO public.rora_main_settings(user_id,settings) VALUES(p_user_id,'{}')
    ON CONFLICT (user_id) DO NOTHING;
  SELECT settings INTO doc FROM public.rora_main_settings WHERE user_id=p_user_id FOR UPDATE;
  prefs := coalesce(doc->'verses','{}');
  ids := coalesce(prefs->'favouriteVerseIds','[]');
  keys := coalesce(prefs->'favouriteVerses','[]');
  ordering := coalesce(prefs->'favouriteVerseOrder','[]');
  token := CASE WHEN p_verse_id IS NULL THEN p_verse_type ELSE 'verse:'||p_verse_id END;
  existing := CASE WHEN p_verse_id IS NULL THEN keys ? p_verse_type
    ELSE ids @> jsonb_build_array(p_verse_id) END;
  wanted := coalesce(p_favourited,NOT existing); -- legacy toggle remains compatible
  IF wanted THEN
    IF p_verse_id IS NOT NULL THEN
      SELECT EXISTS(SELECT 1 FROM public.verses v WHERE v.verse_id=p_verse_id AND v.status='active'
        AND (v.owner_user_id=p_user_id OR EXISTS(
          SELECT 1 FROM public.verse_memberships m JOIN public.verse_sub_accounts s ON s.id=m.subaccount_id
          WHERE m.verse_id=v.verse_id AND m.user_id=p_user_id AND m.status='active'
          AND s.user_id=p_user_id AND s.deactivated_at IS NULL AND s.purged_at IS NULL))) INTO eligible;
    ELSE
      SELECT EXISTS(SELECT 1 FROM public.verse_sub_accounts s
        JOIN public.verse_memberships m ON m.subaccount_id=s.id
        JOIN public.verses v ON v.verse_id=m.verse_id
        WHERE s.user_id=p_user_id AND m.user_id=p_user_id AND m.status='active'
        AND v.status='active' AND v.is_predefined=true AND lower(s.versetype)=p_verse_type
        AND s.deactivated_at IS NULL AND s.purged_at IS NULL) INTO eligible;
    END IF;
    IF NOT eligible THEN RAISE EXCEPTION 'favourite_not_eligible' USING ERRCODE='42501'; END IF;
  END IF;
  -- Numeric preferences never leak onto another instance of the same template.
  IF p_verse_id IS NULL THEN
    SELECT coalesce(jsonb_agg(value ORDER BY value),'[]') INTO keys FROM
      (SELECT DISTINCT value FROM jsonb_array_elements(keys || CASE WHEN wanted THEN jsonb_build_array(p_verse_type) ELSE '[]' END)
       WHERE wanted OR value <> to_jsonb(p_verse_type)) q;
  ELSE
    SELECT coalesce(jsonb_agg(value ORDER BY value),'[]') INTO ids FROM
      (SELECT DISTINCT value FROM jsonb_array_elements(ids || CASE WHEN wanted THEN jsonb_build_array(p_verse_id) ELSE '[]' END)
       WHERE wanted OR value <> to_jsonb(p_verse_id)) q;
  END IF;
  IF wanted AND NOT existing THEN ordering := jsonb_build_array(token) || ordering;
  ELSIF NOT wanted THEN
    SELECT coalesce(jsonb_agg(value ORDER BY n),'[]') INTO ordering
      FROM jsonb_array_elements(ordering) WITH ORDINALITY q(value,n) WHERE value<>to_jsonb(token);
  END IF;
  prefs := prefs || jsonb_build_object('favouriteVerses',keys,'favouriteVerseIds',ids,'favouriteVerseOrder',ordering);
  UPDATE public.rora_main_settings SET settings=jsonb_set(coalesce(doc,'{}'),'{verses}',prefs),updated_at=clock_timestamp()
    WHERE user_id=p_user_id;
  RETURN jsonb_build_object('favourited',wanted,'favouriteVerses',keys,'favouriteVerseIds',ids,'favouriteVerseOrder',ordering);
END $$;
REVOKE ALL ON FUNCTION public.set_verse_favourite_v1(bigint,text,bigint,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_verse_favourite_v1(bigint,text,bigint,boolean) TO service_role;
`;

// Disconnect clears the identity and derived Discord data at one boundary.
export const disconnectSql = `
CREATE OR REPLACE FUNCTION public.disconnect_oauth_identity_v1(p_user_id bigint,p_provider text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE removed integer;
BEGIN
  IF p_provider NOT IN ('google','discord') THEN RAISE EXCEPTION 'invalid_provider'; END IF;
  DELETE FROM public.oauth_identities WHERE user_id=p_user_id AND provider=p_provider;
  GET DIAGNOSTICS removed=ROW_COUNT;
  DELETE FROM public.user_connectors WHERE user_id=p_user_id AND connector_type='social' AND connector_key=p_provider;
  RETURN removed;
END $$;
REVOKE ALL ON FUNCTION public.disconnect_oauth_identity_v1(bigint,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.disconnect_oauth_identity_v1(bigint,text) TO service_role;
`;

export function repairOwnedTimestamp(definition) {
  const old = "max(case when vm.user_id = p_user_id and vm.role = 'owner' then vm.joined_at end)";
  if (!definition.includes(old) || !definition.includes('group by vers.verse_id,')) throw new Error('get_my_verses_definition_changed');
  return definition.replaceAll(old, 'vers.created_at')
    .replace('group by vers.verse_id,', 'group by vers.created_at, vers.verse_id,');
}

async function main() {
  if (!process.argv.includes('--apply')) throw new Error('explicit_--apply_required');
  const env = dotenv.parse(fs.readFileSync(new URL('../.env', import.meta.url)));
  const target = new URL(env.DATABASE_URL);
  if (target.hostname !== 'rora-data-vps.tail3e8e6b.ts.net' || target.pathname !== '/postgres') throw new Error('unexpected_target');
  const db = new pg.Client({connectionString: env.DATABASE_URL, connectionTimeoutMillis: 8000, application_name: 'rora_verse_hub_repair'});
  try {
    await db.connect();
    await db.query('BEGIN');
    await db.query("SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='15s'; SELECT pg_advisory_xact_lock(hashtextextended('rora-legal-schema-release',0))");
    const id = '2026-09-12:hub-and-discord-contracts-v1';
    const existing = (await db.query('SELECT id,sha256,applied_at FROM public.rora_legal_migrations WHERE id=$1',[id])).rows[0];
    if (existing) { await db.query('ROLLBACK'); process.stdout.write(JSON.stringify({state:'already_applied',...existing})+'\n'); return; }
    const identity = (await db.query('SELECT current_database() db,current_user actor')).rows[0];
    if (identity.db !== 'postgres' || identity.actor !== 'postgres') throw new Error('unexpected_identity');
    const definition = (await db.query("SELECT pg_get_functiondef('public.get_my_verses(bigint)'::regprocedure) definition")).rows[0].definition;
    const sql = repairOwnedTimestamp(definition) + ';\n' + favouriteSql + '\n' + disconnectSql;
    const sha256 = createHash('sha256').update(sql).digest('hex');
    await db.query(sql);
    await db.query('INSERT INTO public.rora_legal_migrations(id,sha256) VALUES($1,$2)',[id,sha256]);
    await db.query("NOTIFY pgrst, 'reload schema'");
    await db.query('COMMIT');
    process.stdout.write(JSON.stringify({state:'committed',id,sha256,identity,appliedAt:new Date().toISOString()})+'\n');
  } catch (e) { await db.query('ROLLBACK'); throw e; } finally { await db.end(); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(e => { process.stderr.write(JSON.stringify({error:e.code || e.message})+'\n'); process.exitCode=1; });
}
