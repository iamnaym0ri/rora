// Round 2.2.8: what migration 48's functions need from the API identity, read from the live catalog (no row read).
// Audit role, one READ ONLY transaction. Also captures create_verse_post's signature and account_is_hidden's body for
// the PostgreSQL 17 proof (tests/pexelsAsPosts.pgproof.mjs).
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const { withReadOnly } = await import('../catalog/ro-client.mjs');
const TABLES = ['rora_post_likes', 'rora_posts', 'verse_seed_assets', 'verse_seed_asset_events', 'verse_sub_accounts'];
const out = await withReadOnly(async (q) => {
  const r = {};
  r.serviceRole = await q('service_role attributes', `select rolname, rolbypassrls, rolinherit from pg_roles where rolname in ('service_role','anon','authenticated') order by 1`);
  r.tablePrivileges = await q('service_role table privileges', `select t, p, has_table_privilege('service_role', ('public.'||t)::regclass, p) ok
    from unnest($1::text[]) t cross join unnest(array['SELECT','INSERT','UPDATE','DELETE']) p order by 1,2`, [TABLES]);
  r.functionPrivileges = await q('service_role EXECUTE', `select f, has_function_privilege('service_role', f, 'EXECUTE') ok
    from unnest(array['public.account_is_hidden(bigint)','public.toggle_like(bigint,bigint)','public.promote_seed_asset_to_post(uuid,bigint,bigint,text,text,jsonb,text[],jsonb)']) f`);
  r.createVersePost = await q('create_verse_post signature', `select p.oid::regprocedure::text sig, pg_get_function_arguments(p.oid) args,
    pg_get_function_result(p.oid) result, p.prosecdef secdef from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='create_verse_post'`);
  r.accountIsHidden = await q('account_is_hidden definition', `select pg_get_functiondef('public.account_is_hidden(bigint)'::regprocedure) def`);
  r.publicDefaultExec = await q('default privileges for functions in public', `select pg_get_userbyid(defaclrole) owner, defaclacl::text acl
    from pg_default_acl d join pg_namespace n on n.oid=d.defaclnamespace where n.nspname='public' and defaclobjtype='f'`);
  return r;
});
const def = out.result.accountIsHidden.rows?.[0]?.def || '';
writeFileSync(new URL(`./live-fn-account_is_hidden-${createHash('md5').update(def).digest('hex').slice(0, 8)}.sql`, import.meta.url), def + '\n');
const { accountIsHidden, ...rest } = out.result;
writeFileSync(new URL('./live-runtime.json', import.meta.url), JSON.stringify({ identity: out.identity, sessionRole: out.sessionRole, readOnly: out.readOnly, startedAt: out.startedAt, ...rest, accountIsHiddenMd5: createHash('md5').update(def).digest('hex') }, null, 1) + '\n');
console.log(JSON.stringify(rest, null, 1));
