#!/usr/bin/env node
// Rewrite the two routing revisions so each says what it actually means.
//
// The first drafts were written before the deployed environment was inspected,
// when the tier table had no Anthropic mid model. Seq 1 claimed to mirror
// current behaviour and would have moved five of eight routes; seq 2 would have
// pulled observability.reasoning off the model the operator configured.
//
// Usage: node scripts/intelligence/writeRoutingRevisions.mjs
import dotenv from "dotenv"; dotenv.config({ path: "./.env" });
import pg from "pg";
import { validateRevision } from "../../intelligenceArch/policy/routingPolicy.mjs";

// Every route named explicitly. A workload wildcard is convenient and, here,
// wrong: it silently applies one tier to calls that do different jobs.
const SEQ1 = [
  ["translation", "recipe",    "anthropic", "fast"],      // matches TRANSLATION_MODEL_RECIPE
  ["translation", "structure", "anthropic", "balanced"],  // matches TRANSLATION_MODEL_STRUCTURE
  ["translation", "overrides", "anthropic", "balanced"],  // shared STRUCTURE var
  ["translation", "framing",   "anthropic", "balanced"],  // matches TRANSLATION_MODEL_FRAMING
  ["aesthetic_naming", "name", "anthropic", "fast"],
  ["observability", "fast",      "anthropic", "fast"],
  ["observability", "reasoning", "anthropic", "balanced"], // matches _MODEL_REASONING
  ["observability", "critical",  "anthropic", "deep"],     // matches _MODEL_CRITICAL
];

const SEQ2 = [
  // Translation to OpenAI at the DEEP tier — the configuration the bake-off
  // actually ran, 3/3 accepted with identical recipe classification. recipe
  // stays DEEP deliberately: the fast tier agreed with shipped classification
  // only 5/6 and 4/6, and recipe choice decides the whole Verse.
  ["translation", "recipe",    "openai", "deep"],
  ["translation", "structure", "openai", "deep"],
  ["translation", "overrides", "openai", "deep"],
  ["translation", "framing",   "openai", "deep"],
  // Proven end to end on OpenAI, with a ledgered attempt.
  ["aesthetic_naming", "name", "openai", "fast"],
  // Observability stays Anthropic, on exactly the models the operator set.
  ["observability", "fast",      "anthropic", "fast"],
  ["observability", "reasoning", "anthropic", "balanced"],
  ["observability", "critical",  "anthropic", "deep"],
];

const NOTES = {
  1: "Seq 1 — no-op rehearsal. Reproduces the effective production routing exactly, "
   + "including the operator's TRANSLATION_MODEL_* and RORA_INTELLIGENCE_MODEL_* overrides, "
   + "so activation proves the policy path without changing a single model.",
  2: "Seq 2 — target routing. Translation and aesthetic naming to OpenAI; observability stays "
   + "Anthropic on the operator's configured tier models. translation.recipe is kept at the DEEP "
   + "tier: the bake-off found the fast tier agreed with shipped classification only 5/6 "
   + "(Anthropic) and 4/6 (OpenAI), and recipe choice decides the entire Verse.",
};

const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();
for (const [seq, rows] of [[1, SEQ1], [2, SEQ2]]) {
  const rules = rows.map(([workload, call_role, provider_id, model_policy_key]) =>
    ({ workload, call_role, provider_id, model_policy_key, enabled: true }));
  const problems = validateRevision({ rules, env: process.env });
  if (problems.length) { console.error(`seq ${seq} REFUSED:`, problems); process.exit(1); }

  const rev = (await c.query(
    `select id, status from public.intelligence_routing_revisions where revision_seq=$1`, [seq])).rows[0];
  if (!rev) { console.error(`seq ${seq} not found`); process.exit(1); }
  if (rev.status === "active") { console.log(`seq ${seq} is ACTIVE — not rewriting`); continue; }

  await c.query("BEGIN");
  await c.query(`delete from public.intelligence_routing_rules where revision_id=$1`, [rev.id]);
  for (const r of rules) {
    await c.query(`insert into public.intelligence_routing_rules
      (revision_id, workload, call_role, provider_id, model_policy_key, enabled)
      values ($1,$2,$3,$4,$5,true)`, [rev.id, r.workload, r.call_role, r.provider_id, r.model_policy_key]);
  }
  await c.query(`update public.intelligence_routing_revisions set note=$2 where id=$1`, [rev.id, NOTES[seq]]);
  await c.query("COMMIT");
  console.log(`seq ${seq}: rewrote ${rules.length} rules, validated clean`);
}
await c.end();
