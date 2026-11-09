// Round 2.2.8: the live trigger definitions on rora_posts and rora_post_likes (catalog only), to show what a
// like_count-only UPDATE (the shape toggle_like already writes) fires. Audit role, one READ ONLY transaction.
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const { withReadOnly } = await import('../catalog/ro-client.mjs');
const out = await withReadOnly(async (q) => ({
  triggers: await q('trigger definitions', `select t.tgrelid::regclass::text tbl, t.tgname, pg_get_triggerdef(t.oid) def,
    p.oid::regprocedure::text fn, md5(pg_get_functiondef(p.oid)) fn_md5, pg_get_functiondef(p.oid) fn_def
    from pg_trigger t join pg_proc p on p.oid=t.tgfoid where not t.tgisinternal
    and t.tgrelid in ('public.rora_posts'::regclass, 'public.rora_post_likes'::regclass) order by 1,2`),
}));
const rows = out.result.triggers.rows || [];
writeFileSync(new URL('./live-triggers.json', import.meta.url), JSON.stringify({ identity: out.identity, sessionRole: out.sessionRole,
  readOnly: out.readOnly, startedAt: out.startedAt, triggers: rows.map(({ fn_def, ...r }) => r) }, null, 1) + '\n');
writeFileSync('/tmp/r228-trigger-fns.sql', rows.map(r => `-- ${r.tgname}\n${r.fn_def}`).join('\n\n'));
for (const r of rows) console.log(r.def);
