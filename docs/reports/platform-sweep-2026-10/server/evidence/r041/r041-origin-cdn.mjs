// PS-LEGAL-API-041 `origin_and_cdn` (read-only, O-7 token): the zone's effective cache rules compared with the
// repository's desired rules (infra/cloudflare/cache-rules.json), plus what can be read of transform rules, Workers
// routes and the zone settings the README names. GET requests only. The token is read from
// ~/.config/rora-sweep/cloudflare.env at use and never printed. Transform rules can carry the G-0 origin-lock secret
// in their action parameters, so only their count, description, expression and action TYPE are reported.
import fs from "node:fs";
import os from "node:os";
const env = Object.fromEntries(fs.readFileSync(`${os.homedir()}/.config/rora-sweep/cloudflare.env`, "utf8").split("\n")
  .map((l) => l.trim()).filter((l) => l && !l.startsWith("#") && l.includes("=")).map((l) => { const i = l.indexOf("="); return [l.slice(0, i).replace(/^export\s+/, ""), l.slice(i + 1).replace(/^["']|["']$/g, "")]; }));
const api = async (path) => {
  const r = await fetch(`https://api.cloudflare.com/client/v4${path}`, { headers: { authorization: `Bearer ${env.CF_API_TOKEN}` }, signal: AbortSignal.timeout(30000) });
  const b = await r.json().catch(() => ({}));
  return { ok: r.ok && b.success !== false, status: r.status, errors: (b.errors || []).map((e) => e.code), result: b.result };
};
const zones = await api(`/zones?name=${encodeURIComponent(env.CF_ZONE)}`);
const zone = zones.result?.[0]?.id;
const out = { zoneResolved: Boolean(zone) };
if (zone) {
  const desired = JSON.parse(fs.readFileSync(new URL("../../../../../../infra/cloudflare/cache-rules.json", import.meta.url), "utf8")).rules
    .map(({ description, expression, action, action_parameters, enabled }) => ({ description, expression, action, action_parameters, enabled }));
  const cache = await api(`/zones/${zone}/rulesets/phases/http_request_cache_settings/entrypoint`);
  const live = (cache.result?.rules || []).map(({ description, expression, action, action_parameters, enabled }) => ({ description, expression, action, action_parameters, enabled }));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  out.cacheRules = cache.ok ? {
    liveCount: live.length, desiredCount: desired.length,
    exactMatchInOrder: same(live, desired),
    perRule: desired.map((d, i) => ({ description: d.description, presentAt: live.findIndex((l) => l.description === d.description), sameAsDesired: same(live.find((l) => l.description === d.description) || null, d), sameIndex: same(live[i] || null, d) })),
    extraLive: live.filter((l) => !desired.some((d) => d.description === l.description)).map((l) => ({ description: l.description, expression: l.expression, action: l.action })),
  } : { readable: false, status: cache.status, errors: cache.errors };
  for (const phase of ["http_request_transform", "http_request_late_transform", "http_response_headers_transform"]) {
    const t = await api(`/zones/${zone}/rulesets/phases/${phase}/entrypoint`);
    out[phase] = t.ok ? { rules: (t.result?.rules || []).map((r) => ({ description: r.description, expression: r.expression, action: r.action, enabled: r.enabled })) }
      : { readable: t.status === 404 ? "no entrypoint" : false, status: t.status, errors: t.errors };
  }
  const workers = await api(`/zones/${zone}/workers/routes`);
  out.workerRoutes = workers.ok ? { count: (workers.result || []).length, patterns: (workers.result || []).map((w) => w.pattern) } : { readable: false, status: workers.status, errors: workers.errors };
  for (const setting of ["ssl", "min_tls_version", "always_use_https", "browser_cache_ttl", "tiered_caching"]) {
    const s = await api(`/zones/${zone}/settings/${setting}`);
    out[`setting_${setting}`] = s.ok ? s.result?.value : { readable: false, status: s.status, errors: s.errors };
  }
}
console.log(JSON.stringify({ at: new Date().toISOString(), ...out }, null, 1));
