#!/usr/bin/env node
// PAID. Live proof that a candidate OpenAI model can serve Rora's real schemas.
//
// Usage:  node scripts/intelligence/openaiLiveProof.mjs <model-id> [...]
//
// This is the gate Phase 7 could not pass without a credential. It makes ONE
// real call per schema per model, using Rora's ACTUAL schemas copied from
// source — not simplified stand-ins, because the whole reason this gate exists
// is that three separate provider-subset mismatches in this repository were
// invisible to contract tests and only a real call found them.
//
// Proves, per model: strict structured output on all four translation schemas,
// the naming schema WITH vision, the required-nullable Observer canonical form,
// store:false, and reasoning effort.

import dotenv from "dotenv"; dotenv.config({ path: "./.env" });
import OpenAI from "openai";
import { ANALYSIS_SCHEMA } from "./controlPlaneArch/intelligence.js";

const c = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, maxRetries: 0, timeout: 120000 });

// Rora's REAL schemas, copied from source.
const shapeSchema = { type:"object", additionalProperties:false,
  required:["layoutId","tone","heroPalette","presetKey","rationale"],
  properties:{ layoutId:{type:"string"},tone:{type:"string"},heroPalette:{type:"string"},
    presetKey:{type:"string"},rationale:{type:"string"} } };
const recipeSchema = { type:"object", additionalProperties:false,
  required:["outcome","recipeId","missing","rationale"],
  properties:{ outcome:{type:"string"},recipeId:{type:"string"},missing:{type:"string"},rationale:{type:"string"} } };
const contentSchema = { type:"object", additionalProperties:false,
  required:["tagline","description","identity","scaffold"],
  properties:{ tagline:{type:"string"}, description:{type:"string"},
    identity:{type:"object",additionalProperties:false,required:["displayName","bio"],
      properties:{displayName:{type:"string"},bio:{type:"string"}}},
    scaffold:{type:"array",items:{type:"object",additionalProperties:false,required:["label"],
      properties:{label:{type:"string"}}}} } };
const overrideSchema = { type:"object", additionalProperties:false,
  required:["overrides","rationale"],
  properties:{ overrides:{type:"array",items:{type:"object",additionalProperties:false,
      required:["surfaceKey","propertyKey","value"],
      properties:{surfaceKey:{type:"string"},propertyKey:{type:"string"},
        value:{anyOf:[{type:"string"},{type:"number"},
          {type:"object",additionalProperties:false,required:["mode","color"],
           properties:{mode:{type:"string"},color:{type:"string"}}}]}}}},
    rationale:{type:"string"} } };
const namingSchema = { type:"object", required:["title","subtitle","tags"], additionalProperties:false,
  properties:{ title:{type:"string"}, subtitle:{type:"string"},
    tags:{type:"array", minItems:1, items:{type:"string"}} } };
// Observer canonical: all 10 required, 6 nullable — proven on Anthropic already.
const OPTIONAL = ["correlatedSystems","evidenceRefs","hypothesis","recommendedInspection",
                  "recommendedOperationId","escalationRequested"];
const observerCanonical = { type:"object", additionalProperties:false,
  required: Object.keys(ANALYSIS_SCHEMA.properties),
  properties: Object.fromEntries(Object.entries(ANALYSIS_SCHEMA.properties).map(([k,v]) =>
    [k, OPTIONAL.includes(k) ? {...v, type: Array.isArray(v.type)?v.type:[v.type,"null"]} : v])) };

// 1x1 red PNG as a data URL — vision without depending on an external host.
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const SCHEMAS = { recipe:recipeSchema, shape:shapeSchema, content:contentSchema,
                  override:overrideSchema, naming:namingSchema, observer:observerCanonical };

async function probe(model, name, schema, { image=false, effort="low", max=600 } = {}) {
  const content = [{ type:"input_text", text: image
    ? "Describe this image as an aesthetic. Fill every field."
    : "Telemetry: an API host returned 12 consecutive 503s then recovered. Fill every field plausibly; leave unknowable fields null where allowed." }];
  if (image) content.push({ type:"input_image", image_url: PNG });
  const t = Date.now();
  try {
    const r = await c.responses.create({
      model, instructions: "Answer only with the JSON object.",
      input: [{ role:"user", content }],
      text: { format: { type:"json_schema", name:"probe", strict:true, schema } },
      reasoning: { effort },
      max_output_tokens: max,
      store: false,
    });
    const u = r.usage || {};
    return { ok:true, ms:Date.now()-t, status:r.status,
             in:u.input_tokens, out:u.output_tokens,
             reasoning:u.output_tokens_details?.reasoning_tokens ?? null,
             cached:u.input_tokens_details?.cached_tokens ?? null };
  } catch (e) {
    return { ok:false, ms:Date.now()-t, status:e?.status ?? null,
             msg:String(e?.message||e).replace(/\s+/g," ").slice(0,120) };
  }
}

const CANDIDATES = process.argv.slice(2);
for (const model of CANDIDATES) {
  console.log(`\n=== ${model} ===`);
  for (const [name, schema] of Object.entries(SCHEMAS)) {
    const withImage = name === "naming";
    const r = await probe(model, name, schema, { image: withImage });
    const tag = withImage ? `${name}+vision` : name;
    console.log(r.ok
      ? `  ${tag.padEnd(16)} OK   ${String(r.ms).padStart(6)}ms  status=${r.status} in=${r.in} out=${r.out} reasoning=${r.reasoning}`
      : `  ${tag.padEnd(16)} FAIL ${String(r.ms).padStart(6)}ms  ${r.status ?? ""} ${r.msg}`);
  }
}
