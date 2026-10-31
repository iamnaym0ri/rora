// PS-SAFE-API-012 (copy removal by media hash): read-only. Which media tables
// carry a content hash column, whether it is indexed, and row COUNTS with a
// hash present. Names and counts only.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  columns: await q("hash-like columns on media tables", `SELECT table_name, column_name, data_type FROM information_schema.columns
    WHERE table_schema='public' AND column_name ~* '(sha256|content_hash|digest)' AND table_name ~* '(media|attachment|upload|resource|object|showcase|admission)'
    ORDER BY 1,2`),
  indexes: await q("indexes naming those columns", `SELECT tablename, indexname FROM pg_indexes WHERE schemaname='public' AND indexdef ~* '(sha256|content_hash)' AND tablename ~* '(media|attachment|upload|resource|object|admission)' ORDER BY 1,2`),
}));
fs.writeFileSync(new URL("./d2-media-hash-columns-results.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify(out.result.columns.rows), "\n", JSON.stringify(out.result.indexes.rows));
