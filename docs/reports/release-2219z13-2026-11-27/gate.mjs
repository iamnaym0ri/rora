// Read-only, in-container (2.2.19z.13). Creates nothing, reads no user row.
// 1. The RUNNING API's GET /auth/signup/mode per Cloudflare country header (origin-lock header from this container's
//    own environment, never printed). 2. The DEPLOYED gate modules (the files the running process loaded) with synthetic
//    requests: sign-up refusal by birthday band, and the sign-in decision with a stubbed age read (no database read).
import fs from "node:fs";
const port = process.env.PORT || 8080;
const out = { nodeEnvProduction: String(process.env.NODE_ENV || "").trim().toLowerCase() === "production" };
out.mode = [];
for (const country of ["KE", "MY", "PH", "NZ", "GB", "XX", "T1", null]) {
  const headers = { "x-rora-origin-auth": process.env.RORA_ORIGIN_LOCK_SECRET || "" };
  if (country) headers["cf-ipcountry"] = country;
  const r = await fetch(`http://127.0.0.1:${port}/rora/main/auth/signup/mode`, { headers });
  const b = await r.json().catch(() => ({}));
  out.mode.push({ header: country ?? "(absent)", status: r.status, available: b.available, code: b.code ?? null });
}
const data = JSON.parse(fs.readFileSync("/app/backend-logic/roraArch/contracts/signupRegions.json", "utf8"));
out.data = { version: data.version, countries: data.countries.length, hasMY: data.countries.includes("MY"), hasKE: data.countries.includes("KE"), hasPH: data.countries.includes("PH"),
  adultOnlyCountries: data.adultOnlyCountries, basisKeys: Object.keys(data.adultOnlyCountriesBasis || {}), gatedUsStates: data.gatedUsStates,
  parentLinkRegions: data.parentLinkRegions, enforceStateGates: data.enforceStateGates, enforceCountryGate: data.enforceCountryGate };
const { signupRegionRefusal, signInRegionDecision } = await import("/app/backend-logic/roraArch/services/regionGateService.js");
const yearsAgo = (y, d = 0) => { const t = new Date(); t.setUTCFullYear(t.getUTCFullYear() - y); t.setUTCDate(t.getUTCDate() - d); return t.toISOString().slice(0, 10); };
const MINOR = yearsAgo(17, 10), ADULT = "2000-02-29";
const req = (country, state, body = {}) => ({ headers: { ...(country ? { "cf-ipcountry": country } : {}), ...(state ? { "cf-region-code": state } : {}) }, body });
const code = (x) => (x ? `${x.status} ${x.body.code}` : "allowed");
out.signUp = {
  "KE 16-17": code(signupRegionRefusal(req("KE"), { birthDate: MINOR })),
  "KE 16-17 declaring NY": code(signupRegionRefusal(req("KE", null, { region: "NY" }), { birthDate: MINOR })),
  "KE adult": code(signupRegionRefusal(req("KE"), { birthDate: ADULT })),
  "MY 16-17": code(signupRegionRefusal(req("MY"), { birthDate: MINOR })),
  "MY 16-17 declaring NY": code(signupRegionRefusal(req("MY", null, { region: "NY" }), { birthDate: MINOR })),
  "MY adult": code(signupRegionRefusal(req("MY"), { birthDate: ADULT })),
  "PH 16-17": code(signupRegionRefusal(req("PH"), { birthDate: MINOR })),
  "US-TX 16-17": code(signupRegionRefusal(req("US", "TX"), { birthDate: MINOR })),
  "US-MS 16-17": code(signupRegionRefusal(req("US", "MS"), { birthDate: MINOR })),
  "US-NY 16-17": code(signupRegionRefusal(req("US", "NY"), { birthDate: MINOR })),
  "US (no state) 16-17": code(signupRegionRefusal(req("US"), { birthDate: MINOR })),
  "US-TX adult": code(signupRegionRefusal(req("US", "TX"), { birthDate: ADULT })),
};
const minor = async () => ({ band: "16_17" }), adult = async () => ({ band: "adult" });
const sig = async (r, readStatus) => { const d = await signInRegionDecision(r, 0, { readStatus }); return d.outcome + (d.body ? ` ${d.status} ${d.body.code}` : ""); };
out.signIn = {
  "KE 16-17": await sig(req("KE"), minor),
  "KE adult": await sig(req("KE"), adult),
  "MY 16-17": await sig(req("MY"), minor),
  "MY adult": await sig(req("MY"), adult),
  "PH 16-17": await sig(req("PH"), minor),
  "US-TX 16-17": await sig(req("US", "TX"), minor),
  "US-TX adult": await sig(req("US", "TX"), adult),
};
console.log(JSON.stringify(out, null, 1));
