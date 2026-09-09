import fs from "node:fs";
import path from "node:path";

const R = "/home/iamnaym0ri/projects/rora/docs/reports/admin-portal-recon-2026-09-06";
const inv = JSON.parse(fs.readFileSync(path.join(R, "admin-inventory.json"), "utf8"));
const byShot = Object.fromEntries(inv.surfaces.filter((s) => s.screenshot).map((s) => [path.basename(s.screenshot), s]));

const PROBE = {
  "root-1440x900--queue-flagged.png": ["/queue?tab=flagged", "root", "flagged tab", "Section coverage — the flagged queue is the same table with a different server filter"],
  "probe--transparency-distribution-as-cardinality.png": ["/transparency", "root", "report generated", "F-30 — by_reason_code is fetched with 7 named counts and rendered as the integer 7"],
  "probe--economics-categorical-data-as-line-chart.png": ["/control-plane/intelligence/economics", "root", "24h window", "F-31 — the portal's only chart draws a line between unordered model names"],
  "probe--intel-arm-button-renders-as-bare-text.png": ["/control-plane/intelligence/routing", "root", "default", "F-34 — Preview & arm carries no variant class: measured border 0px none, background transparent"],
  "mod-1440x900--dashboard-nav.png": ["/dashboard", "mod", "authenticated, fixtures", "F-14 — the sidebar shows 9 of 26 destinations for a mod; nav filter and AccessGate agree"],
  "mod-1440x900--control-plane-denied.png": ["/control-plane", "mod", "permission-limited", "F-14 — AccessGate refusal; the screen never says which tier would be required"],
  "admin-1440x900--emergency-denied.png": ["/emergency", "admin", "permission-limited", "F-14 — AccessGate refusal for an admin"],
  "probe--queue-scrolled-column-headers-lost.png": ["/queue", "root", "scrolled 2500px", "F-03 — .table-scroll is never a vertical scroller, so the sticky <th> never engages; 3 rows on screen with no headers"],
  "probe--queue-row-confirm-inflation.png": ["/queue", "root", "row confirm open", "F-05 — one row grows 202px → 940px and injects 13 reason-code checkboxes into a table cell"],
  "probe--batch-bar-confirm-covers-78pct.png": ["/queue", "root", "5 selected, batch Remove armed", "F-04 — the fixed batch bar grows to 701px (78% of a 900px viewport), overflow-y: visible, max-height: none"],
  "probe--tablet-1024-batch-bar-offset.png": ["/queue", "root", "1024x768 coarse pointer, drawer mode", "F-06 — .batch-bar keeps left: 220px while the sidebar is an off-canvas drawer"],
  "probe--gate-460px-submit-unreachable.png": ["/ (gate)", "unauthenticated", "1280x460", "F-07 — the Enter button sits at y=476 and #root is overflow:hidden, so it cannot be reached"],
  "probe--gate-520px-baseline.png": ["/ (gate)", "unauthenticated", "1280x520", "F-07 — the paired baseline: at 520px the same form is fully usable"],
  "probe--user-detail-action-bar-scrolled-away.png": ["/users/:userId", "root", "scrolled 2000px", "F-08 — sticky is on the 4318px history rail; the 311px action column scrolls away entirely"],
  "probe--bug-report-detail-blank-crash.png": ["/bug-reports/:reportId", "root", "report assigned to a known admin", "F-01 — blank page: getAccountLabel receives an id→object map and returns an object to React"],
  "probe--queue-1024x768.png": ["/queue", "root", "1024x768", "F-16 — table demands 928px in a 711px scrollport"],
  "probe--queue-1920x1080.png": ["/queue", "root", "1920x1080", "F-16 — at 1920px the table stops growing and the row actions still wrap"],
  "probe--keyboard-focus-ring.png": ["/queue", "root", "third Tab stop", "F-13 — keyboard focus rests on a sidebar link; no custom focus treatment anywhere"],
  "probe--emergency-overlay-no-escape-no-trap.png": ["/emergency", "root", "overlay open", "F-12 — Escape does not close it and focus can leave the dialog into the sidebar"],
  "state--error-readiness.png": ["/readiness", "root", "every read returns HTTP 500", "F-19 — the raw upstream message (SQLSTATE 08006) is passed through verbatim"],
  "state--empty-queue.png": ["/queue", "root", "empty collections", "F-19 — empty state is handled; the toolbar still offers filters over nothing"],
  "state--loading-readiness.png": ["/readiness", "root", "4s delayed read", "F-19 — text-only loading; no skeleton, content jumps in"],
};

const rows = [];
for (const f of fs.readdirSync(path.join(R, "screenshots")).sort()) {
  if (!f.endsWith(".png")) continue;
  if (byShot[f]) {
    const s = byShot[f];
    rows.push([f, s.route, "root", "default, fixtures", `Section coverage for ${s.id}${s.measured && s.measured.renderFailed ? " — renders blank/blocked, see findings" : ""}`]);
  } else if (PROBE[f]) {
    rows.push([f, ...PROBE[f]]);
  } else {
    rows.push([f, "(unmapped)", "", "", ""]);
  }
}

const md = [
  "# Screenshot index",
  "",
  "Every capture below is **FIXTURE**, not live: the portal ran against `harness/mock.mjs` on a local vite dev server, signed in as a synthetic operator. No production identity, data or endpoint was used. Nothing here needs redaction — every name, id, email and address is invented in `harness/fixtures.mjs`.",
  "",
  "Viewport is 1440x900 unless the row says otherwise. `-full.png` variants of the section captures were taken but are not shipped; regenerate with `harness/capture.mjs`.",
  "",
  "| File | Route | Role | State | What it is evidence for |",
  "|---|---|---|---|---|",
  ...rows.map((r) => `| \`${r[0]}\` | \`${r[1]}\` | ${r[2]} | ${r[3]} | ${r[4]} |`),
  "",
  `Total: ${rows.length} captures.`,
  "",
];
fs.writeFileSync(path.join(R, "screenshots/INDEX.md"), md.join("\n"));
console.log("rows:", rows.length, "| unmapped:", rows.filter((r) => r[1] === "(unmapped)").map((r) => r[0]).join(", ") || "none");
