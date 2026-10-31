import { readFileSync } from "node:fs";
const { storeAgeSignalSchema, bandFromSignal } = await import("/home/iamnaym0ri/projects/rora-main-b4/backend-logic/roraArch/contracts/storeAgeSignal.js");
const raw = JSON.parse(readFileSync(process.argv[2], "utf8"));
const signals = Array.isArray(raw) ? raw : raw.signals;
let ok = 0; const out = [];
for (const s of signals) {
  const r = storeAgeSignalSchema.safeParse(s);
  if (r.success) ok += 1;
  out.push({ status: s.status, lower: s.lowerBound ?? null, upper: s.upperBound ?? null, valid: r.success, band: r.success ? bandFromSignal(r.data) : null, issue: r.success ? null : r.error.issues.map((i) => i.message).join("; ") });
}
console.log(JSON.stringify({ total: signals.length, accepted: ok, results: out }, null, 1));
