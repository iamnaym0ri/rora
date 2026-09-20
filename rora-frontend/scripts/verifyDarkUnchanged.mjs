// Proves the theme migration did not change what dark renders.
//
// The migration replaced ~2,000 colour literals with tokens. The promise made
// alongside it was that dark output is untouched — that only light is new. That
// promise is worth exactly as much as its verification, so this checks it
// mechanically rather than by eye:
//
//   1. take each migrated stylesheet as it is now
//   2. substitute every --rora-* token with the value its DARK definition
//      resolves to — on BOTH sides, so the check is about rendered colour and
//      not about whether a value happens to be spelled as a literal or a token
//   3. compare against the same file at the baseline ref
//
// A clean run means the two are character-identical once tokens are resolved,
// so no dark pixel can have moved. Any surviving difference is printed with
// context.
//
// The baseline is PINNED to the commit before the theme layer landed, and that
// is the whole point: the claim being defended is "dark still renders what it
// rendered before any of this". Defaulting to HEAD would quietly compare the
// work against itself as soon as it was committed, which is a gate that stops
// gating exactly when it starts mattering.
//
// Run: node scripts/verifyDarkUnchanged.mjs [gitRef]

import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(here, "../src");
const REPO = resolve(here, "../..");
/* Last commit before the appearance theme. Dark is measured against this and
   nothing else; see the note above. */
const THEME_BASELINE_REF = "63e1c32c";
const ref = process.argv[2] || THEME_BASELINE_REF;

const FILES = [
  "main/main.css",
  "main/mainStage.css",
  "App.css",
  "verseNav.css",
  "components/LoadingState.css",
  "components/BackerBadge.css",
  "main/moderation/moderation.css",
  "components/threadActions/threadActions.css",
  "index.css",
];

/* Dark definitions come from the generated ladder block, which is also the
   block the browser applies in dark. Reading them here rather than recomputing
   keeps this honest: if the ladder is wrong, this check fails too. */
const themeCss = await readFile(resolve(SRC, "theme/theme.css"), "utf8");

// Scan blocks by selector rather than slicing the file: the generated ladder is
// appended after the authored light block, so any positional assumption about
// where "dark" ends is wrong the moment the ladder is regenerated.
const dark = new Map();
for (const block of themeCss.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const selector = block[1];
  const isDark = selector.includes('[data-rora-theme="dark"]');
  if (!isDark) continue;
  // Every --rora-* token, not just the ladder: the shell's --main-* palette and
  // the document backdrop are aliases too, and they have to resolve for the
  // comparison to mean anything.
  for (const m of block[2].matchAll(/(--rora-[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    dark.set(m[1], m[2].trim());
  }
}
if (!dark.size) {
  console.error("no dark ladder tokens parsed — check theme.css layout");
  process.exit(1);
}

/** Collapse spelling differences — `.1`/`0.10`, `#000`/`#000000` — so the
 *  comparison is about rendered colour, not about how it was typed. */
const normalize = (css) => css
  .replace(/\/\*[\s\S]*?\*\//g, "")
  // Every opaque colour is spelled one way — rgba() — so #fff, #ffffff and
  // rgba(255,255,255,1) compare equal. The migration changes notation freely;
  // only the resulting colour is supposed to hold still.
  .replace(/#([0-9a-f])([0-9a-f])([0-9a-f])\b/gi, (_, r, g, b) => `#${r}${r}${g}${g}${b}${b}`)
  .replace(/#([0-9a-f]{6})\b/gi, (_, h) => {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return `rgba(${r},${g},${b},1)`;
  })
  .replace(/rgba?\(([^)]*)\)/g, (_, inner) => {
    const parts = inner.split(",").map((p) => p.trim());
    const alpha = parts[3] === undefined ? "1" : String(Number(parts[3]));
    return `rgba(${parts.slice(0, 3).map(Number).join(",")},${alpha})`;
  })
  .replace(/\s+/g, " ")
  // The codemod rewrites each declaration it touches as `prop: value`, so
  // `color:red` becomes `color: red`. That is formatting, not rendering.
  .replace(/\s*:\s*/g, ":")
  .replace(/\s*;\s*/g, ";")
  .trim();

let failures = 0;
let checked = 0;

for (const rel of FILES) {
  const current = await readFile(resolve(SRC, rel), "utf8");
  let original;
  try {
    original = execFileSync("git", ["show", `${ref}:rora-frontend/src/${rel}`], {
      cwd: REPO, maxBuffer: 1 << 30,
    }).toString();
  } catch {
    console.log(`  skip (not in ${ref}): ${rel}`);
    continue;
  }

  // Resolve tokens back to their dark literals, with or without a fallback arg.
  // Applied to BOTH sides: once a baseline contains tokens of its own, resolving
  // only the current file compares a literal against a var() and every line
  // reads as changed.
  const resolveTokens = (css) => css.replace(
    /var\(\s*(--rora-[a-z0-9-]+)\s*(?:,[^()]*(?:\([^()]*\)[^()]*)*)?\)/g,
    (whole, token) => dark.get(token) ?? whole,
  );

  // Rora Main's type was unified on purpose (2026-09-20: one reading size and
  // weight, one face for names — main.css `--main-font-*` / `--main-read-*`).
  // That moves no colour, so typography is set aside on BOTH sides, in the two
  // stylesheets it touched and nowhere else: family, size and weight
  // declarations, and the type tokens themselves. Everything else still has to
  // match the baseline character for character.
  const TYPE_UNIFIED = new Set(["main/main.css", "main/moderation/moderation.css"]);
  const withoutType = (css) => (TYPE_UNIFIED.has(rel)
    ? css
      .replace(/(?:font-family|font-size|font-weight|--main-font-[a-z]+|--main-read-[a-z]+|--verse-font-[a-z-]+):[^;{}]*;?/g, "")
      .replace(/;\s*}/g, "}")
      .replace(/{\s+/g, "{")
      .replace(/\s+}/g, "}")
      // A rule that only ever set a face (the Aesthetics Verse's pill) is empty now.
      .replace(/[^{}]+\{\}/g, "")
    : css);

  const a = withoutType(normalize(resolveTokens(current)));
  // `color-scheme: dark` was removed from index.css's :root on purpose: the
  // theme layer sets it per mode, and a stray `dark` there would keep native
  // scrollbars and form controls dark inside a light interface. Scoped to that
  // one file — other stylesheets set color-scheme on individual controls, and
  // stripping those from the baseline would hide a real change.
  const b = withoutType(normalize(resolveTokens(
    rel === "index.css" ? original.replace(/\bcolor-scheme:\s*dark;\s*/g, "") : original,
  )));
  checked += 1;

  if (a === b) {
    console.log(`  ok    ${rel}`);
    continue;
  }

  failures += 1;
  // Locate the first divergence and show a little context either side.
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  const window = 90;
  console.log(`  DIFF  ${rel}  (first divergence at char ${i})`);
  console.log(`          was: …${b.slice(Math.max(0, i - 30), i + window)}…`);
  console.log(`          now: …${a.slice(Math.max(0, i - 30), i + window)}…`);
}

if (failures) {
  console.error(`\n  ${failures} of ${checked} file(s) would render differently in dark.\n`);
  process.exit(1);
}
console.log(`\n  ${checked} files: dark output is identical to ${ref} once tokens resolve.\n`);
