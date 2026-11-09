// Release 2.2.8 verification: why the public function count reads 652 against the operator's 648 (catalog only).
// Audit role, one READ ONLY transaction. Breaks the count down by kind and by extension membership.
import fs from 'node:fs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = '1';
const {withReadOnly} = await import('../catalog/ro-client.mjs');
const out = await withReadOnly(async (q) => ({
  byKind: await q('by kind', `SELECT p.prokind::text kind, count(*)::int n FROM pg_proc p WHERE p.pronamespace='public'::regnamespace GROUP BY 1 ORDER BY 1`),
  extensionMembers: await q('extension members', `SELECT e.extname, count(*)::int n FROM pg_proc p JOIN pg_depend d ON d.objid=p.oid AND d.classid='pg_proc'::regclass AND d.deptype='e' JOIN pg_extension e ON e.oid=d.refobjid WHERE p.pronamespace='public'::regnamespace GROUP BY 1 ORDER BY 1`),
  nonExtensionFunctions: await q('non-extension, prokind f', `SELECT count(*)::int n FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.prokind='f' AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid=p.oid AND d.classid='pg_proc'::regclass AND d.deptype='e')`),
  nonExtensionAll: await q('non-extension, any kind', `SELECT count(*)::int n FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid=p.oid AND d.classid='pg_proc'::regclass AND d.deptype='e')`),
  newestByOid: await q('the 8 newest public functions by oid (names only)', `SELECT p.oid::regprocedure::text sig, p.prokind::text kind FROM pg_proc p WHERE p.pronamespace='public'::regnamespace ORDER BY p.oid DESC LIMIT 8`),
}));
fs.writeFileSync(new URL('fncount.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log(JSON.stringify(out.result, null, 1));
