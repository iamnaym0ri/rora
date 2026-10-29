// CHILD-SAFETY-L1: storage bucket catalog (names, public flag, size limit, MIME
// list length) and object COUNTS per bucket. No object names or contents.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  bucketCols: await q("storage.buckets columns", `SELECT column_name FROM information_schema.columns WHERE table_schema='storage' AND table_name='buckets' ORDER BY ordinal_position`),
  buckets: await q("buckets", `SELECT id, public, file_size_limit, coalesce(array_length(allowed_mime_types,1),0) mime_types FROM storage.buckets ORDER BY id`),
  objectCounts: await q("object counts", `SELECT bucket_id, count(*) objects FROM storage.objects GROUP BY 1 ORDER BY 1`),
  storagePolicies: await q("storage.objects policies", `SELECT policyname, cmd, roles::text FROM pg_policies WHERE schemaname='storage' AND tablename='objects' ORDER BY 1`),
  guardFns: await q("account cleanup functions", `SELECT p.proname, pg_get_function_identity_arguments(p.oid) args FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND (p.proname ILIKE '%copy_review%' OR p.proname ILIKE '%cleanup_prereq%' OR p.proname ILIKE '%revoke_user_sessions%') ORDER BY 1`),
}));
fs.writeFileSync(new URL("./l1-storage-catalog-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
