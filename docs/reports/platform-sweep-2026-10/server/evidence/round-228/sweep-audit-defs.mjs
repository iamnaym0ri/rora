// Round 2.2.8 (PLATFORM-SWEEP §1.3): read the audit helpers' own definitions, so the live reads below use them as built.
// Audit role, one READ ONLY transaction, catalog only.
const { withReadOnly } = await import('../catalog/ro-client.mjs');
const out = await withReadOnly(async (q) => ({
  defs: await q('sweep_audit functions', `select p.oid::regprocedure::text sig, pg_get_functiondef(p.oid) def
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='sweep_audit' order by 1`),
}));
process.stdout.write(JSON.stringify({ identity: out.identity, sessionRole: out.sessionRole, readOnly: out.readOnly, defs: out.result.defs.rows?.map(r => r.sig) }, null, 1) + '\n');
for (const r of out.result.defs.rows || []) process.stdout.write(`\n==== ${r.sig}\n${r.def}\n`);
