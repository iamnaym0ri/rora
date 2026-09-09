// =====================================================================
// Variant Layer — Cookie/session credential evidence guard (F-03)
// =====================================================================
//
// Content-SAFE scanner that detects cookie/session/token credential VALUES in the
// release/evidence surface (staged changes + working-tree changes + the Phase 3
// report/parking docs). It exists because the pre-existing secret scanning only
// looked for JWT/API-key shapes; a real `connect.sid` / `set-cookie` session
// cookie was once committed to docs/parkingLot.md (F-03).
//
// It reports PATH:LINE + CATEGORY only — it NEVER prints the matched value. It is
// deliberately VALUE-shaped (an assigned signed-cookie/JWT/bearer token), so prose
// that merely NAMES the categories ("the connect.sid session cookie") does not
// trip it. Exit 1 if any credential value is found, else 0.
//
//   node backend-logic/scripts/checkCookieSessionEvidence.mjs            # scan evidence surface
//   node backend-logic/scripts/checkCookieSessionEvidence.mjs --self-test  # prove the detector
//   node backend-logic/scripts/checkCookieSessionEvidence.mjs <path...>   # scan explicit paths

import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = execSync("git rev-parse --show-toplevel").toString().trim();

// VALUE-shaped credential detectors. Each returns a category label, never a value.
const DETECTORS = [
  // JWT (three base64url segments) — access/id/refresh tokens.
  { category: "jwt", re: /\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}/ },
  // express-session signed cookie value: connect.sid=s:<id>.<sig> or url-encoded s%3A.
  { category: "session-cookie-value", re: /connect\.sid\s*=\s*s(?:%3a|:)[^\s;"'`]{16,}/i },
  { category: "signed-cookie-value", re: /\bs%3a[A-Za-z0-9._~%+-]{16,}\.[A-Za-z0-9._~%+/=-]{12,}/i },
  // A Set-Cookie header carrying an actual assigned value (not the word alone).
  { category: "set-cookie-header-value", re: /set-cookie\s*:\s*[A-Za-z0-9_.-]+=[^\s;"'`]{16,}/i },
  // Bearer token with a real token payload.
  { category: "bearer-token", re: /\bbearer\s+[A-Za-z0-9._-]{20,}/i },
];

const SKIP_DIR = /(^|\/)(node_modules|\.git|dist|build|priv-portal-dist|uploads|coverage)(\/|$)/;
const TEXT_EXT = new Set([".md", ".txt", ".json", ".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx", ".sql", ".env", ".yml", ".yaml", ".sh", ".html", ".css", ""]);

function gitLines(cmd) {
  try { return execSync(cmd, { cwd: REPO_ROOT }).toString().split("\n").map((s) => s.trim()).filter(Boolean); }
  catch { return []; }
}

// The default evidence surface: staged + unstaged + untracked changes, plus the
// Phase 3 report/parking docs (the release evidence the audit called out).
function defaultTargets() {
  const changed = gitLines("git status --porcelain")
    .map((l) => l.replace(/^..\s+/, "").replace(/^.*->\s+/, "")) // handle rename "old -> new"
    .filter(Boolean);
  const evidence = [
    "docs/parking2.md", "docs/parking3.md", "docs/parkingLot.md",
    ...gitLines("git ls-files docs/archive/2026-09-09-consolidation/reports/self-verse-variant-layer"),
  ];
  const all = [...new Set([...changed, ...evidence])];
  return all
    .filter((p) => !SKIP_DIR.test(p))
    .filter((p) => TEXT_EXT.has(path.extname(p).toLowerCase()))
    .map((p) => path.join(REPO_ROOT, p))
    .filter((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } });
}

function scanFile(absPath) {
  const hits = [];
  let content;
  try { content = fs.readFileSync(absPath, "utf8"); } catch { return hits; }
  if (content.indexOf(String.fromCharCode(0)) !== -1) return hits; // binary (NUL byte)
  const rel = path.relative(REPO_ROOT, absPath);
  content.split("\n").forEach((line, i) => {
    for (const d of DETECTORS) {
      if (d.re.test(line)) hits.push({ path: rel, line: i + 1, category: d.category });
    }
  });
  return hits;
}

function selfTest() {
  // Prove the detector FLAGS real value shapes and IGNORES category-name prose.
  // The positive fixtures are ASSEMBLED at runtime from parts so no single source
  // line here is itself a matchable credential value — the guard's own source
  // stays clean and self-scans green while still exercising real assembled values.
  const dot = String.fromCharCode(46);
  const jwt = ["eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9", "eyJzdWIiOiIxMjM0NTY3ODkwIn0", "dozjgNryP4J3jVmNHl0w5N"].join(dot);
  const cookieVal = "s%3A" + "abcdEFGH1234ijklMNOP" + dot + "qRsTuVwXyZ0123456789abcdEF";
  const shouldFlag = [
    "Set-Cookie: " + "connect" + dot + "sid=" + cookieVal,
    "authorization: " + "Bearer " + "abcdefghijklmnopqrstuvwxyz0123456789",
    "token=" + jwt,
  ];
  const shouldIgnore = [
    "F-03: the historical connect.sid session cookie was pruned by TTL.",
    "The set-cookie header category is now covered by the guard.",
    "We discuss JWTs and bearer tokens in the report without values.",
  ];
  let ok = true;
  for (const s of shouldFlag) {
    const flagged = DETECTORS.some((d) => d.re.test(s));
    if (!flagged) { ok = false; console.error("  ✗ self-test: FAILED to flag a real value shape"); }
  }
  for (const s of shouldIgnore) {
    const flagged = DETECTORS.some((d) => d.re.test(s));
    if (flagged) { ok = false; console.error("  ✗ self-test: false-positive on category-name prose:", s.slice(0, 40)); }
  }
  console.log(ok ? "  ✓ self-test: flags value shapes, ignores category-name prose" : "  self-test FAILED");
  return ok;
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) {
    const ok = selfTest();
    process.exit(ok ? 0 : 1);
  }
  const explicit = args.filter((a) => !a.startsWith("--"));
  const targets = explicit.length
    ? explicit.map((p) => path.resolve(REPO_ROOT, p)).filter((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } })
    : defaultTargets();

  const hits = targets.flatMap(scanFile);
  console.log(`COOKIE/SESSION EVIDENCE GUARD: scanned ${targets.length} file(s)`);
  if (hits.length === 0) {
    console.log("  ✓ no cookie/session/token credential VALUES found in the evidence surface");
    process.exit(0);
  }
  console.error(`  ✗ ${hits.length} credential value(s) detected (paths/categories only — values withheld):`);
  for (const h of hits) console.error(`     ${h.path}:${h.line}  category=${h.category}`);
  process.exit(1);
}

main();
