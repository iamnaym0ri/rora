import { execFileSync } from "node:child_process";
const RX = /postgres(?:ql)?:\/\/([^:\s/@]+):([^@\s/]+)@([^\s"'`<>]+)/gi;
const PLACEHOLDER = /^(postgres|password|pass|secret|test|testing|fixture|proof|x+|changeme|example|\$\{[^}]+\}|\$[A-Z_]+|<[^>]+>|\*+|redacted|local|dev|admin|pg|root|your[-_]?password|\[password\]|YOUR[-_A-Z]*)$/i;
const hostKind = (h) => { const host = h.replace(/[/?].*$/, "").replace(/:\d+$/, ""); if (/^(localhost|127\.)/.test(host)) return "loopback"; if (/supabase\.(co|com)$/.test(host)) return "supabase-managed"; if (/pooler\.supabase/.test(host)) return "supabase-pooler"; if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host) ? "tailnet-ip" : /^10\.|^192\.168\./.test(host) ? "rfc1918" : "public-ip"; if (/^\[|^<|YOUR|your|\$/.test(host)) return "template"; return "other-name"; };
for (const [commit, file] of [["87a1157c2", ".claude/settings.local.json"], ["87a1157c2", "backend-logic/_phase4_regression_tests.cjs"], ["87a1157c2", "backend-logic/_regression_tests.cjs"], ["e7f1428c7", "backend-logic/.env.example"]]) {
  let text = ""; try { text = execFileSync("git", ["show", `${commit}:${file}`], { encoding: "utf8", maxBuffer: 64 << 20 }); } catch { console.log(file, "unreadable at", commit); continue; }
  for (const m of text.matchAll(RX)) console.log(file, "@", commit, "host:", hostKind(m[3]), "password:", PLACEHOLDER.test(m[2]) ? "placeholder" : `non-placeholder(len ${m[2].length})`);
}
