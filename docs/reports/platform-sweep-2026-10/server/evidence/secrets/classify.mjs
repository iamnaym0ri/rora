// Classify database-url matches at HEAD without printing them: host kind and
// whether the password is a well-known fixture placeholder. Excludes parking*.
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
const ROOT = process.argv[2]; const files = JSON.parse(fs.readFileSync("/tmp/ps-scan/head.json")).findings.map((f) => f.at.replace(/ \[.*$/, ""));
const RX = /postgres(?:ql)?:\/\/([^:\s/@]+):([^@\s/]+)@([^\s"'`<>]+)/gi;
const PLACEHOLDER = /^(postgres|password|pass|secret|test|testing|fixture|proof|x+|changeme|example|\$\{[^}]+\}|\$[A-Z_]+|<[^>]+>|\*+|redacted|local|dev|admin|pg|root|disposable[\w-]*|[a-z]+-(proof|test|fixture)[\w-]*)$/i;
const hostKind = (h) => { const host = h.replace(/[/?].*$/, "").replace(/:\d+$/, "").replace(/^\[|\]$/g, "");
  if (/^(localhost|127\.|::1|0\.0\.0\.0)/.test(host)) return "loopback"; if (/\.invalid$|\.example$|example\.(com|org)|\.test$/.test(host)) return "reserved-test-domain";
  if (/^\$\{|^\$|^<|\{\{/.test(host)) return "template"; if (/^(db|postgres|pg|database|supabase-db|rora-db)$/.test(host)) return "docker-service-name";
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return /^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(host) ? "rfc1918-ip" : /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host) ? "tailnet-ip" : "public-ip";
  if (/\.ts\.net$/.test(host)) return "tailnet-name"; if (/supabase\.(co|com)$/.test(host)) return "supabase-managed"; return "other-name"; };
const out = [];
for (const f of [...new Set(files)]) {
  const text = fs.readFileSync(path.join(ROOT, f), "utf8");
  for (const m of text.matchAll(RX)) out.push({ file: f, host: hostKind(m[3]), password: PLACEHOLDER.test(m[2]) ? "placeholder" : `non-placeholder(len ${m[2].length})`, fp: crypto.createHash("sha256").update(m[0]).digest("hex").slice(0, 12) });
}
console.log(JSON.stringify(out, null, 0).replace(/},{/g, "},\n{"));
