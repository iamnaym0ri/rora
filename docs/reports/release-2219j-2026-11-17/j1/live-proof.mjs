// Inside the API container (2.2.19j J1 live proof): two real Verse setups through the production planner and model
// provider, about 90 s apart. Records per step the model, effort, time and the usage meters (uncached input, cache
// reads, 5-minute and 1-hour cache writes, output), prices each step from those meters, and reads back the ledger rows
// the Core wrote. Prints no description text beyond the two fixed test briefs, and no ids.
//
// Prices (per million tokens; Claude API reference, 17 Nov 2026): Opus 5.5 $4 in / $20 out, Sonnet 5.5 $2 / $10.
// Cache reads 0.05x input on both; cache writes 1.25x (5 minutes) and 2x (1 hour).
const PRICE = { 'claude-opus-5-5': { in: 4, out: 20 }, 'claude-sonnet-5-5': { in: 2, out: 10 } };
const t0 = new Date();
const planner = await import(process.cwd() + '/verseArch/translation/core/planner.mjs');
const mp = await import(process.cwd() + '/verseArch/translation/core/modelProvider.mjs');
const { supabase } = await import(process.cwd() + '/shared/db.js');
const calls = [];
const dollars = (model, u) => {
  const p = PRICE[model];
  if (!p) return null;
  const n = (v) => Number(v) || 0;
  return (n(u.in) * p.in + n(u.cacheRead) * p.in * 0.05 + n(u.cacheWrite5m) * p.in * 1.25 + n(u.cacheWrite1h) * p.in * 2
    + n(u.out) * p.out) / 1e6;
};
const provider = {
  isConfigured: () => mp.isModelProviderConfigured(),
  activeModel: () => mp.activeModel(),
  async generateStructured(args) {
    const started = Date.now();
    const result = await mp.generateStructured(args);
    const usage = { in: result.usage?.inputTokens ?? null, cacheRead: result.usage?.cacheReadTokens ?? null,
      cacheWrite5m: result.usage?.cacheWrite5mTokens ?? null, cacheWrite1h: result.usage?.cacheWrite1hTokens ?? null,
      out: result.usage?.outputTokens ?? null };
    const cost = dollars(result.model, usage);
    calls.push({ step: args.callRole || args.callKind, effort: args.effort, model: result.model, wallMs: Date.now() - started,
      fellBack: Boolean(result.declined?.length), usage, dollars: cost == null ? null : Number(cost.toFixed(5)) });
    return result;
  },
};
const briefs = ['Field notes from a tidal river, walks and birds, written up for the people who walk it with me.',
  'a small chat community for people restoring vintage synths'];
for (const [i, description] of briefs.entries()) {
  if (i > 0) await new Promise((r) => setTimeout(r, 90_000));
  calls.length = 0;
  const s = Date.now();
  const started = new Date().toISOString();
  const r = await planner.generatePlan({ description, provider });
  const total = calls.reduce((sum, c) => sum + (c.dollars || 0), 0);
  console.log(JSON.stringify({ assembly: i + 1, started, ok: r.ok, code: r.code || null, kind: r.adapter?.id || null,
    totalMs: Date.now() - s, steps: calls.length, dollars: Number(total.toFixed(4)),
    everyStepRead: calls.every((c) => Number(c.usage.cacheRead) > 0),
    anyWrite5m: calls.some((c) => Number(c.usage.cacheWrite5m) > 0), anyWrite1h: calls.some((c) => Number(c.usage.cacheWrite1h) > 0) }));
  for (const c of calls) console.log('  ' + JSON.stringify(c));
}
await new Promise((r) => setTimeout(r, 4000)); // the ledger writes are buffered briefly
const { data, error } = await supabase.from('intelligence_calls')
  .select('call_role, model, routing_revision, outcome, wall_ms, started_at').eq('workload', 'translation')
  .gte('started_at', t0.toISOString()).order('started_at', { ascending: true });
console.log(JSON.stringify({ ledger: error ? { error: error.code } : data.map((d) => ({ role: d.call_role, model: d.model, revision: d.routing_revision, outcome: d.outcome, ms: d.wall_ms })) }));
