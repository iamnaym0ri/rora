// PLATFORM-SWEEP §6 A secrets: a REDACTING scan with the repository's own rules
// (scripts/security/scan-secrets.mjs), over the tracked tree and the full
// history. It prints path, rule, commit and counts only, never a value, and
// excludes every parking* path by pathspec, so those files are never read.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import readline from "node:readline";
const ROOT = process.argv[2]; const MODE = process.argv[3];
const src = fs.readFileSync(path.join(ROOT, "scripts/security/scan-secrets.mjs"), "utf8");
const rulesSrc = src.slice(src.indexOf("const PATTERN_RULES"), src.indexOf("const INLINE_ALLOW_PATTERN"));
const { PATTERN_RULES, JWT_PATTERN } = new Function(`${rulesSrc}; return { PATTERN_RULES, JWT_PATTERN };`)();
const INLINE = /secret-scan:\s*allow=([a-z0-9-]+(?:,[a-z0-9-]+)*)/i;
const allow = new Set((JSON.parse(fs.readFileSync(path.join(ROOT, ".secret-scanner-allowlist.json"), "utf8")).allow || []).map((e) => `${e.path}\0${e.rule}\0${e.matchSha256}`));
const PARKING = /(^|\/)parking[^/]*$/i;
const fp = (v) => crypto.createHash("sha256").update(v).digest("hex");
function matches(line) {
  const out = [];
  for (const r of PATTERN_RULES) for (const m of line.matchAll(r.pattern)) out.push({ rule: r.id, value: m[0] });
  for (const m of line.matchAll(JWT_PATTERN)) { try { if (JSON.parse(Buffer.from(m[0].split(".")[1], "base64url").toString()).role === "service_role") out.push({ rule: "supabase-service-role-jwt", value: m[0] }); } catch {} }
  return out;
}
const allowed = (file, line, m) => { const i = line.match(INLINE); return (i && i[1].split(",").includes(m.rule)) || allow.has(`${file}\0${m.rule}\0${fp(m.value)}`); };
if (MODE === "head") {
  const files = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, maxBuffer: 512 * 1024 * 1024 }).toString().split("\0").filter((f) => f && !PARKING.test(f));
  const found = new Map(); let scanned = 0, suppressed = 0; const fps = new Set();
  for (const f of files) {
    let buf; try { const st = fs.lstatSync(path.join(ROOT, f)); if (!st.isFile()) continue; buf = fs.readFileSync(path.join(ROOT, f)); } catch { continue; }
    if (buf.includes(0)) continue; scanned++;
    for (const line of buf.toString("utf8").split(/\r?\n/)) for (const m of matches(line)) {
      if (allowed(f, line, m)) { suppressed++; continue; }
      const k = `${f} [${m.rule}]`; found.set(k, (found.get(k) || 0) + 1); fps.add(fp(m.value));
    }
  }
  fs.writeFileSync("/tmp/ps-scan/head-fps.json", JSON.stringify([...fps]));
  console.log(JSON.stringify({ mode: "head", trackedExcludingParking: files.length, scannedText: scanned, suppressed, findings: [...found].map(([k, n]) => ({ at: k, count: n })) }, null, 1));
} else {
  const headFps = new Set(fs.existsSync("/tmp/ps-scan/head-fps.json") ? JSON.parse(fs.readFileSync("/tmp/ps-scan/head-fps.json")) : []);
  const git = spawn("git", ["log", "--all", "-p", "--no-color", "--no-ext-diff", "--no-renames", "-U0", "--format=COMMIT %h %ad", "--date=short", "--", ".", ":(glob,exclude)**/parking*", ":(glob,exclude)parking*"], { cwd: ROOT });
  const rl = readline.createInterface({ input: git.stdout, crlfDelay: Infinity });
  let commit = "", file = "", commits = 0; const found = new Map(); const values = new Set();
  for await (const line of rl) {
    if (line.startsWith("COMMIT ")) { commit = line.slice(7); commits++; continue; }
    if (line.startsWith("+++ b/")) { file = line.slice(6); continue; }
    if (!line.startsWith("+") || line.startsWith("+++")) continue;
    if (PARKING.test(file)) continue;
    for (const m of matches(line.slice(1))) {
      if (allowed(file, line, m)) continue;
      const f = fp(m.value); values.add(f);
      const k = `${m.rule} ${file}`;
      const e = found.get(k) || { rule: m.rule, path: file, firstSeen: commit, additions: 0, distinctValues: new Set(), stillAtHead: false };
      e.additions++; e.distinctValues.add(f); if (headFps.has(f)) e.stillAtHead = true; found.set(k, e);
    }
  }
  const list = [...found.values()].map((e) => ({ rule: e.rule, path: e.path, firstSeen: e.firstSeen, additions: e.additions, distinctValues: e.distinctValues.size, stillAtHead: e.stillAtHead }));
  const byRule = {}; for (const e of list) byRule[e.rule] = (byRule[e.rule] || 0) + e.distinctValues;
  console.log(JSON.stringify({ mode: "history", commitsWalked: commits, distinctValuesAllRules: values.size, distinctValuesByRule: byRule, entries: list.length, findings: list }, null, 1));
}
