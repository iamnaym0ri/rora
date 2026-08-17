/* Joins the design-spec and production geometry ledgers on
 * (layout, state, target) and writes the machine-readable comparison the audit
 * report cites. Read-only; writes only inside this evidence folder. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const key = (r) => `${r.layout}|${r.state}|${r.target}`;
// A re-captured frame appends a newer row; the last one wins.
const dedupe = (rows) => [...new Map(rows.map((r) => [key(r), r])).values()];
const read = (f) => fs.readFileSync(path.join(HERE, "ledger", f), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
const spec = read("spec-geometry.ndjson");
const prod = dedupe(read(process.env.AFTER === "0" ? "production-geometry-before.ndjson" : "production-geometry-after.ndjson"));
const specBy = new Map(spec.map((r) => [key(r), r]));

const out = [];
for (const p of prod) {
  const s = specBy.get(key(p));
  if (!s) continue;
  out.push({
    layout: p.layout, state: p.state, target: p.target,
    spec: {
      h1: s.h1, h2Count: (s.h2 || []).length,
      header: s.headerText,
      headerH: s.headerBox?.h ?? null,
      buttons: s.buttons,
      empty: s.emptyState ? { w: s.emptyState.w, h: s.emptyState.h } : null,
      verticalScrollers: s.verticalScrollers?.length ?? 0,
      verticallyClipped: s.verticallyClipped ?? [],
    },
    production: {
      h1: p.h1, h2Count: (p.h2 || []).length,
      header: p.headerText,
      headerH: p.headerBox?.h ?? null,
      buttons: p.buttons,
      empty: p.emptyState ? { w: p.emptyState.w, h: p.emptyState.h } : null,
      verticalScrollers: p.verticalScrollers?.length ?? 0,
      verticallyClipped: p.verticallyClipped ?? [],
      scrollOwner: p.scrollOwnerMetrics,
      setupBubble: p.setupBubble,
      identityCollision: p.identityCollision,
    },
    delta: {
      scrollableVerticalPx: p.scrollOwnerMetrics?.lostPx ?? 0,
      ownerOverflowY: p.scrollOwner?.overflowY ?? null,
      unreachablePx: (p.verticallyClipped || []).filter((c) => !/sw-sr|excerpt|SPAN\.t$|SPAN\.$/.test(c.el)).reduce((n, c) => n + c.lost, 0),
      identityCoveredPct: p.identityCollision?.covered ?? null,
      specHasH1: (s.h1 || []).length > 0,
      prodHasH1: (p.h1 || []).length > 0,
      specHeaderH: s.headerBox?.h ?? null,
      prodHeaderH: p.headerBox?.h ?? null,
      specButtonCount: (s.buttons || []).length,
      prodButtonCount: (p.buttons || []).length,
    },
  });
}
fs.writeFileSync(path.join(HERE, "ledger", process.env.AFTER === "0" ? "matched-state-comparison-before.json" : "matched-state-comparison-after.json"), JSON.stringify(out, null, 2));

// ── console summary the report quotes ─────────────────────────────────────
const clip = out.filter((r) => r.delta.unreachablePx > 0);
console.log(`pairs compared: ${out.length}`);
console.log(`\n── UNREACHABLE content (an overflow-y:hidden ancestor that still carries content) ──`);
for (const r of clip.sort((a, b) => b.delta.unreachablePx - a.delta.unreachablePx)) {
  console.log(`  ${r.layout.padEnd(9)} ${r.state.padEnd(13)} ${r.target.padEnd(8)} unreachable ${String(r.delta.unreachablePx).padStart(5)}px  (spec vertical scrollers: ${r.spec.verticalScrollers})`);
}
console.log(`\n  frames losing content: ${clip.length}/${out.length}`);
console.log(`  frames whose scroll owner is not overflow-y:auto: ${out.filter((r) => r.delta.ownerOverflowY !== "auto").length}/${out.length}`);

console.log(`\n── setup indicator ↔ layout identity collision ──`);
for (const r of out.filter((r) => (r.delta.identityCoveredPct ?? 0) > 0)) {
  console.log(`  ${r.layout.padEnd(9)} ${r.state.padEnd(13)} ${r.target.padEnd(8)} identity covered ${r.delta.identityCoveredPct}%  bubble over ${JSON.stringify(r.production.setupBubble?.under?.slice(0, 2))}`);
}

console.log(`\n── heading presence (spec h1 vs production h1) ──`);
for (const r of out.filter((r) => r.delta.specHasH1 !== r.delta.prodHasH1)) {
  console.log(`  ${r.layout.padEnd(9)} ${r.state.padEnd(13)} ${r.target.padEnd(8)} spec h1=${JSON.stringify(r.spec.h1)} production h1=${JSON.stringify(r.production.h1)}`);
}

console.log(`\n── standing-chrome height (spec vs production) ──`);
const seen = new Set();
for (const r of out) {
  const k = `${r.layout}|${r.target}`;
  if (seen.has(k)) continue;
  seen.add(k);
  console.log(`  ${r.layout.padEnd(9)} ${r.target.padEnd(8)} spec ${String(r.delta.specHeaderH).padStart(6)}  production ${String(r.delta.prodHeaderH).padStart(6)}`);
}
