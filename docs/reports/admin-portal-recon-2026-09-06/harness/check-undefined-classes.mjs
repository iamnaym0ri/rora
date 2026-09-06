// Fails if a class name used in JSX has no rule in index.css.
// Reproduces finding F-09. Run from rora-admin-portal/.
import fs from "node:fs";
import path from "node:path";

const SRC = process.argv[2] || "src";
const CSS = path.join(SRC, "index.css");
const walk = (d, a = []) => (fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
  const p = path.join(d, e.name);
  e.isDirectory() ? walk(p, a) : /\.jsx?$/.test(e.name) && a.push(p);
}), a);

const defined = new Set((fs.readFileSync(CSS, "utf8").match(/\.[A-Za-z][A-Za-z0-9_-]*/g) || []).map((s) => s.slice(1)));
const used = new Map();
for (const f of walk(SRC)) {
  const s = fs.readFileSync(f, "utf8");
  // Only literal class strings: className="..." and the quoted parts of a template literal.
  for (const m of s.matchAll(/className\s*=\s*(?:"([^"]*)"|\{`([^`]*)`\}|\{"([^"]*)"\})/g)) {
    const raw = (m[1] || m[2] || m[3] || "").replace(/\$\{[^}]*\}/g, " ");
    for (const t of raw.split(/\s+/)) if (/^[a-z][a-zA-Z0-9_-]*$/.test(t) && !t.endsWith("--") && !defined.has(t)) {
      if (!used.has(t)) used.set(t, new Set());
      used.get(t).add(path.relative(SRC, f));
    }
  }
}
const MODIFIER_ONLY = new Set(["screen-panel--queue", "screen-panel--system"]); // base class carries the styling
if (!used.size) { console.log("OK — every literal class used in JSX has a rule in index.css."); process.exit(0); }
console.log(`${used.size} class name(s) used in JSX with no rule in ${CSS}:\n`);
for (const [c, files] of [...used].sort()) console.log(`  ${MODIFIER_ONLY.has(c) ? "(modifier only)" : "LOAD-BEARING   "} ${c.padEnd(32)} ${[...files].join(", ")}`);
console.log(`\nNote: this scan reads literal class strings only. \`emergency-panel--armed\` (AutomationScreen, inside a ternary) is also undefined and is not caught here.`);
process.exit(1);
