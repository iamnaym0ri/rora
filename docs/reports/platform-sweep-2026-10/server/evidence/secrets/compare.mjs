// Compares, in memory, the 5 Apr historical database password with the current
// backend .env database passwords, and checks whether the historical host still
// resolves. Prints booleans and kinds only.
import { execFileSync } from "node:child_process"; import fs from "node:fs"; import dns from "node:dns/promises"; import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/projects/rora-main-b4/backend-logic/package.json"); const dotenv = require("dotenv");
const RX = /postgres(?:ql)?:\/\/([^:\s/@]+):([^@\s/]+)@([^\s"'`<>/:]+)/i;
const hist = RX.exec(execFileSync("git", ["show", "87a1157c2:backend-logic/_regression_tests.cjs"], { encoding: "utf8" }));
const env = dotenv.parse(fs.readFileSync("/home/iamnaym0ri/projects/rora/backend-logic/.env"));
const current = Object.entries(env).filter(([k, v]) => /postgres(ql)?:\/\//.test(v)).map(([k, v]) => [k, RX.exec(v)]);
for (const [k, m] of current) console.log(`historical password equals current ${k} password:`, Boolean(m && m[2] === hist[2]), `| same host:`, Boolean(m && m[3] === hist[3]));
try { const a = await dns.lookup(hist[3], { all: true }); console.log("historical host resolves:", a.length > 0, "families", [...new Set(a.map((x) => x.family))].join(",")); } catch (e) { console.log("historical host resolves: false", e.code); }
