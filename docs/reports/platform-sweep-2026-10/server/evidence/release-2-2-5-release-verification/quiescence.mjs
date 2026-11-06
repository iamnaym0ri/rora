import fs from 'node:fs';
import { withReadOnly } from '../catalog/ro-client.mjs';

process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = '1';
const queries = [{
  label: 'all retained call states',
  sql: "SELECT value,row_count FROM sweep_audit.value_counts('public.call_sessions','status')",
  params: [],
}];
const response = await withReadOnly(async query => {
  const results = [];
  for (const item of queries) {
    const result = await query(item.label, item.sql, item.params);
    results.push(result.ok
      ? { label: item.label, ok: true, rows: result.rows }
      : { label: item.label, ok: false, code: result.code });
  }
  return results;
});
const output = {
  at: new Date().toISOString(), identity: response.sessionRole,
  readOnly: response.readOnly,
  transaction: 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; ROLLBACK',
  queries, results: response.result,
};
fs.writeFileSync(new URL('quiescence.json', import.meta.url), JSON.stringify(output, null, 2) + '\n');
process.stdout.write(JSON.stringify(output) + '\n');
