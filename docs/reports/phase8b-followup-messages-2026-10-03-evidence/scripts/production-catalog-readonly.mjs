// Catalog-only, read-only (BEGIN READ ONLY + rollback): the production definitions the commit-order rehearsal relies on.
import { ro } from "/tmp/claude-1000/-home-iamnaym0ri-projects/02ab30f2-e50d-41e8-9534-c3c376b9d171/scratchpad/roq.mjs";
const sigs = ["public.mark_main_thread_read(bigint,bigint)", "public.mark_dm_thread_read(uuid,bigint)", "public.guard_media_thread_removal_v1()",
  "public.mutate_owned_main_message_v1(bigint,bigint,bigint,text,text,text)", "public.mutate_owned_dm_message_v1(uuid,bigint,text,text,text)", "public.allocate_main_message_id_v1()"];
const out = await ro(async (q) => ({
  at: new Date().toISOString(),
  serverVersion: (await q("select current_setting('server_version') v"))[0].v,
  md5: Object.fromEntries(await Promise.all(sigs.map(async (s) => [s, (await q("select md5(pg_get_functiondef($1::regprocedure)) m", [s]))[0].m]))),
  beforeInsertTriggers: Object.fromEntries(await Promise.all(["main_messages", "dm_messages"].map(async (t) => [t,
    (await q(`select tgname from pg_trigger where tgrelid = $1::regclass and not tgisinternal and (tgtype & 2) <> 0 and (tgtype & 4) <> 0 order by tgname collate "C"`, [`public.${t}`])).map((r) => r.tgname)]))),
  commitOrderFunctionPresent: (await q("select to_regprocedure('public.message_commit_order_v1()') is not null p"))[0].p,
  owners: (await q("select relname, pg_get_userbyid(relowner) owner from pg_class where oid in ('public.main_messages'::regclass,'public.dm_messages'::regclass,'public.main_message_threads'::regclass) order by 1")),
  indexes: (await q("select indexrelid::regclass::text idx, pg_get_indexdef(indexrelid) def from pg_index where indrelid in ('public.main_messages'::regclass,'public.dm_messages'::regclass) order by 1")),
}));
console.log(JSON.stringify(out, null, 1));
