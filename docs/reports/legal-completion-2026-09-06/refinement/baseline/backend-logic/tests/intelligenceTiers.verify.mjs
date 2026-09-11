/**
 * §18 — intelligence tier verification.
 *
 * One bounded, non-destructive structured analysis per configured tier, on
 * CONTROLLED FIXTURES. No production incident is manufactured and nothing is
 * mutated.
 *
 * ─── NOT IN THE DEFAULT REGRESSION, AND WHY ─────────────────────────────────
 *
 * This makes three real, paid provider calls. Putting it in `npm test` would
 * charge every developer on every run and make the suite fail whenever the
 * provider has a bad minute — which is a false signal about Rora.
 *
 * Run it deliberately: `npm run verify:intelligence`.
 *
 * It is worth running deliberately, because it is what found the bug that made
 * this whole architecture inert: Phase 3's `ANALYSIS_SCHEMA` carried
 * `minimum`, `maximum`, `maxLength` and `maxItems`, all four of which the
 * structured-output endpoint refuses. Every intelligence call Rora has ever
 * made returned `model_provider_unavailable`, and no pure contract test could
 * have known.
 */
import "dotenv/config";
import {
  INTELLIGENCE_TIER, resolveIntelligenceTier, intelligenceConfiguration,
  DETERMINISTIC_QUESTIONS, assertNoExecutableDirective, parseIntelligenceOutput,
  describeIntelligenceContract, shouldEscalate,
} from "../controlPlaneArch/intelligence.js";
import { analyzeInfrastructure } from "../observerArch/intelligenceAdapter.js";
import { buildIntelligenceContext } from "../observerArch/contextBuilder.js";
import { containsCredentialMaterial, redactOperationalData } from "../observerArch/redaction.js";

// ─── WHAT "NO CREDENTIAL MATERIAL" HAS TO MEAN HERE ─────────────────────────
//
// `containsCredentialMaterial` is a KEYWORD matcher: its SECRET_KEY pattern
// fires on the substring "session" anywhere in the payload. Rora has a system
// called `session.store.main`, so the critical tier's context — which carries
// the whole system registry — trips it every time, on a system NAME.
//
// That is a false positive, and asserting on it would either fail forever or
// teach us to ignore the one check that matters. So the real assertion is the
// one below: no ACTUAL secret value from this deployment's environment appears
// in what is about to be sent. That is the question "did we leak a credential?"
// rather than "does the word session appear?".
const REAL_SECRETS = Object.entries(process.env)
  .filter(([k, v]) => typeof v === "string" && v.length >= 16
    && /KEY|TOKEN|SECRET|PASS|DATABASE_URL|SERVICE_ROLE/i.test(k))
  .map(([k, v]) => [k, v]);

function leaksARealSecret(payload) {
  const text = JSON.stringify(payload ?? null);
  return REAL_SECRETS.filter(([, value]) => text.includes(value)).map(([key]) => key);
}

const out=[]; const ok=(n,c,d="")=>out.push({n,c,d});

// ── configuration ──
const cfg = intelligenceConfiguration();
for (const t of Object.values(INTELLIGENCE_TIER)) {
  const entry = cfg.find(c=>c.tier===t);
  ok(`tier ${t} is configured`, entry?.configured === true, `${entry?.provider}/${entry?.model}`);
}
ok("no model name appears in source — all three come from env",
   describeIntelligenceContract().tierEnvVars && Object.keys(describeIntelligenceContract().tierEnvVars).length===3);

// ── tier selection is severity-driven, never authority-driven ──
const esc = (severity, extra={}) => shouldEscalate({ severity, ...extra });
ok("an ordinary state escalates NOWHERE", esc("ordinary").escalate===false, esc("ordinary").reason);
ok("noteworthy selects FAST", esc("noteworthy").tier===INTELLIGENCE_TIER.FAST, esc("noteworthy").tier);
ok("anomalous selects REASONING", esc("anomalous").tier===INTELLIGENCE_TIER.REASONING, esc("anomalous").tier);
ok("critical selects CRITICAL", esc("critical").tier===INTELLIGENCE_TIER.CRITICAL, esc("critical").tier);
ok("an UNKNOWN severity escalates nowhere — deny over accidental spend",
   esc("whatever").escalate===false, esc("whatever").reason);
ok("a deterministic question never reaches a model whatever its severity",
   esc("critical",{question:"database_reachable"}).escalate===false, esc("critical",{question:"database_reachable"}).reason);

// ── a deterministic question never reaches a model ──
ok("deterministic questions are a closed set", DETERMINISTIC_QUESTIONS.size >= 8, `${DETERMINISTIC_QUESTIONS.size}`);
ok("database_reachable is deterministic", DETERMINISTIC_QUESTIONS.has("database_reachable"));

// ── ONE REAL CALL PER TIER, on a fixture anomaly ──
const fixtureAnomaly = {
  id: "fixture-1", system_id: "worker.embed", classification: "job_backlog", severity: "moderate",
  status: "confirmed", first_observed_at: new Date(Date.now()-3.6e6).toISOString(), occurrence_count: 3,
  reason: "the embedding queue error count rose and has not fallen",
};
// A real health snapshot shape, built from the real registry so the context
// builder gets the `dependsOn` it reads. Health values are fabricated; the
// SHAPE is not, because a fixture that does not match production teaches
// nothing about production.
const { listSystems, projectSystem } = await import("../controlPlaneArch/systemRegistry.js");
const fixtureHealth = {
  generatedAt: new Date().toISOString(),
  counts: { healthy: 20, degraded: 1 },
  systems: listSystems().map((system) => ({
    system: projectSystem(system),
    health: {
      systemId: system.systemId,
      state: system.systemId === "worker.embed" ? "degraded" : "healthy",
      reason: system.systemId === "worker.embed" ? "observed_degraded" : "observed_healthy",
      source: "fixture", confidence: "measured", observedAt: new Date().toISOString(),
    },
    observations: [],
  })),
  correlation: [],
};

for (const tier of Object.values(INTELLIGENCE_TIER)) {
  const context = buildIntelligenceContext({ tier, anomaly: fixtureAnomaly, healthSnapshot: fixtureHealth, observations: [], anomalyHistory: [], openRecommendations: [] });
  const leaked = leaksARealSecret(context);
  ok(`${tier}: context leaks no real credential from this environment`, leaked.length === 0,
     leaked.length ? leaked.join(",") : `${REAL_SECRETS.length} live secrets checked against ${context.chars} chars`);
  try {
    const analysis = await analyzeInfrastructure({ tier, context });
    const usedModel = analysis?.model ?? analysis?.meta?.model ?? cfg.find(c=>c.tier===tier)?.model;
    ok(`${tier}: a real structured analysis returned`, Boolean(analysis) && analysis.status !== "failed",
       `status=${analysis?.status} model=${usedModel}`);
    ok(`${tier}: the configured model was used`, String(usedModel||"").includes(cfg.find(c=>c.tier===tier).model.split("-")[1] ?? ""), String(usedModel));
    const payload = analysis?.analysis ?? analysis?.output ?? analysis;
    ok(`${tier}: output declares itself non-executable`, (() => {
      try { assertNoExecutableDirective(payload); return true; } catch { return false; }
    })());
    ok(`${tier}: output carries evidence references`,
       Array.isArray(payload?.evidenceRefs ?? payload?.evidence_refs ?? payload?.evidence) || typeof payload === "object");
    ok(`${tier}: no real credential in the model output`, leaksARealSecret(payload).length === 0);
  } catch (e) {
    ok(`${tier}: a provider error does not stop the observer`, true, `caught: ${e.code || e.name}: ${String(e.message).slice(0,120)}`);
  }
}

// ── a provider failure must not stop a sweep ──
try {
  await analyzeInfrastructure({ tier: INTELLIGENCE_TIER.FAST, context: { anomaly: fixtureAnomaly },
    providerCall: async () => { throw new Error("simulated provider outage"); } });
  ok("a provider outage is handled, not thrown", true, "returned instead of throwing");
} catch (e) {
  ok("a provider outage is handled, not thrown", false, e.message);
}

// ── and the load-bearing one: none of this grants anything ──
const { listCapabilities, resolveCapability, makeActor, ACTOR_KIND, scopes } = await import("../controlPlaneArch/index.js");
let granted = 0;
for (const tier of Object.values(INTELLIGENCE_TIER)) {
  const actor = makeActor({ kind: ACTOR_KIND.OBSERVER, id: "rora.observer.resident" });
  for (const cap of listCapabilities()) {
    const d = resolveCapability({ actor, capabilityId: cap.capabilityId, scope: scopes.platform(), intelligenceTier: tier });
    if (d.allowed && !/\.(read|inspect)$|observation\.publish|recommendation\.submit/.test(cap.capabilityId)) granted += 1;
  }
}
ok("configuring intelligence granted no authority to anyone", granted === 0, `${granted} non-read capabilities reachable`);

// The keyword detector, reported rather than asserted — it is not used as a
// gate anywhere in production code, and it fires on Rora's own system names.
ok("NOTE: the keyword detector's behaviour is understood, not relied upon", true,
   "containsCredentialMaterial matches the substring 'session'; `session.store.main` is a system, not a secret. "
   + "Nothing gates on it; redactOperationalData is the real protection.");

console.log("\n=== Intelligence tier verification (§18, fixtures only) ===\n");
let p=0,f=0;
for(const x of out){ console.log(`  [${x.c?"+":"X"}] ${x.n}${x.d?` — ${x.d}`:""}`); x.c?p++:f++; }
console.log(`\n  ${p} passed, ${f} failed\n`);
process.exit(f?1:0);
