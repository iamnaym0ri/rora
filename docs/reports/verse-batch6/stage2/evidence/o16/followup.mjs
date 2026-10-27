import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  drift: await q("S26 drift values per recipe (booleans and counts)", `
    SELECT DISTINCT ON (ri.recipe_key) ri.recipe_key, e.verse_id,
      e.after_state->>'has_drift' AS has_drift, e.after_state->>'recipe_definition_changed' AS definition_changed,
      jsonb_typeof(e.after_state->'missing_starter') AS missing_type,
      CASE WHEN jsonb_typeof(e.after_state->'missing_starter') = 'array' THEN jsonb_array_length(e.after_state->'missing_starter') END AS missing_n,
      CASE WHEN jsonb_typeof(e.after_state->'missing_starter') = 'object' THEN (SELECT array_agg(k) FROM jsonb_object_keys(e.after_state->'missing_starter') k) END AS missing_keys,
      CASE WHEN jsonb_typeof(e.after_state->'starter_expected') = 'array' THEN jsonb_array_length(e.after_state->'starter_expected') END AS expected_n,
      CASE WHEN jsonb_typeof(e.after_state->'live_starter_present') = 'array' THEN jsonb_array_length(e.after_state->'live_starter_present') END AS present_n,
      CASE WHEN jsonb_typeof(e.after_state->'live_owner_added') = 'array' THEN jsonb_array_length(e.after_state->'live_owner_added') END AS owner_added_n,
      (e.after_state->>'live_recipe_hash') = (e.after_state->>'stored_recipe_hash') AS hash_equal
      FROM verse_owner_audit_events e JOIN verse_recipe_instances ri ON ri.verse_id = e.verse_id AND ri.status = 'active'
     WHERE e.action_type = 'owner.recipe.drift.detected' ORDER BY ri.recipe_key, e.created_at DESC`),
  drift_per_day_195: await q("S26 drift entries per day, Verse 195 (last 7 days)", `
    SELECT date_trunc('day', created_at) AS day, count(*)::int AS n FROM verse_owner_audit_events
     WHERE verse_id = 195 AND action_type = 'owner.recipe.drift.detected' AND created_at > now() - interval '7 days' GROUP BY 1 ORDER BY 1`),
  provenance: await q("S27 provenance kind of the July resources", `
    SELECT res.verse_id, res.resource_type, (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(CASE WHEN jsonb_typeof(res.metadata->'provenance') = 'object' THEN res.metadata->'provenance' ELSE '{}'::jsonb END) k) AS provenance_keys,
           res.metadata->'provenance'->>'kind' AS kind, res.metadata->'provenance'->>'source' AS source, res.metadata->'provenance'->>'packKey' AS pack_key,
           res.metadata->'provenance'->>'starterKey' AS starter_key, res.metadata->'provenance'->>'via' AS via
      FROM verse_resources res WHERE res.verse_id = ANY($1) AND res.created_at < '2026-08-01' ORDER BY res.verse_id, res.created_at`, [[195, 306, 215, 214]]),
}));
fs.writeFileSync("/tmp/b6s2r2/o16/followup.json", JSON.stringify(out, null, 1));
for (const [k, v] of Object.entries(out.result)) { console.log("==", k, v.ok ? "" : `ERROR ${v.code} ${v.message}`); for (const r of v.rows || []) console.log("  ", JSON.stringify(r)); }
console.log("readOnly", out.readOnly, out.startedAt);
