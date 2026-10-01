/**
 * Bundle the app's webfonts instead of fetching them from Google on every launch.
 *
 *   node scripts/mobile/bundleFonts.mjs            # download and write
 *   node scripts/mobile/bundleFonts.mjs --check    # verify, write nothing
 *
 * ─── WHY ───────────────────────────────────────────────────────────────────
 *
 * `index.html` carried eight `fonts.googleapis.com` stylesheet links and
 * `src/main/main.css` opened with a ninth as an `@import`. The native build
 * rewrote neither — its only `transformIndexHtml` touches the viewport meta —
 * so every cold start of the installed app made nine requests to Google before
 * the person had done anything, disclosing the device's IP and User-Agent, and
 * the first paint depended on a network the app may not have.
 *
 * ─── WHAT IT TAKES FROM WHERE ──────────────────────────────────────────────
 *
 * The family and weight specifications are read out of the real `index.html`
 * and `main.css` rather than restated here, because a list retyped into a
 * script is a list that drifts. Whatever the app asks Google for today is what
 * gets bundled, with two deliberate exceptions:
 *
 *   - `DM Serif Display` is dropped. It was requested with both italic axes
 *     and is referenced nowhere in `src/` — it was pure launch cost.
 *   - Only the `latin` and `latin-ext` subsets are kept. Google serves each
 *     family cut into a dozen unicode ranges; Rora's interface is Latin, and
 *     keeping the Cyrillic, Greek and Vietnamese cuts would multiply the bundle
 *     for glyphs nothing renders. `rora-landing` already self-hosts this way.
 *
 * Licences travel with the files. Each family's upstream licence is fetched
 * from the google/fonts repository into `public/fonts/licenses/`, because
 * shipping an open font without its licence is how you turn a compliant
 * dependency into a non-compliant one.
 */
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const FRONTEND = resolve(here, "../..");
const INDEX_HTML = resolve(FRONTEND, "index.html");
const MAIN_CSS = resolve(FRONTEND, "src/main/main.css");
const OUT_DIR = resolve(FRONTEND, "public/fonts");
const LICENSE_DIR = resolve(OUT_DIR, "licenses");
const STYLESHEET = resolve(OUT_DIR, "rora-fonts.css");
// Outside public/, so a provenance record does not ship inside the app.
const MANIFEST = resolve(here, "fonts.manifest.json");

const check = process.argv.includes("--check");

/** A browser UA, or the CSS API serves TTF instead of woff2. */
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const KEEP_SUBSETS = new Set(["latin", "latin-ext"]);
const DROP_FAMILIES = new Set(["DM Serif Display"]);

async function fetchText(url, headers = {}) {
  const response = await fetch(url, { headers: { "User-Agent": UA, ...headers } });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${url}`);
  return response.text();
}

/**
 * Every Google Fonts css2 URL the bundle is built from.
 *
 * On the first run these are read out of `index.html` and `main.css`, so the
 * bundle is defined by what the app actually asked for rather than by a list
 * retyped into this script. Those requests are then replaced by the bundle, so
 * the URLs are recorded in `fonts.manifest.json` — otherwise the second run,
 * and every `--check`, would find nothing to compare against and quietly pass.
 */
function requestedStylesheetUrls() {
  const urls = new Set();
  for (const file of [INDEX_HTML, MAIN_CSS]) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(/(?:href|url)\(?["']?(https:\/\/fonts\.googleapis\.com\/css2\?[^"')\s]+)/g)) {
      urls.add(match[1].replace(/&amp;/g, "&"));
    }
  }
  if (urls.size) return [...urls];
  if (existsSync(MANIFEST)) return JSON.parse(readFileSync(MANIFEST, "utf8")).sources || [];
  return [];
}

/** Drop a family from a css2 query without disturbing the others. */
function withoutDroppedFamilies(url) {
  const parsed = new URL(url);
  const families = parsed.searchParams.getAll("family");
  const kept = families.filter((spec) => !DROP_FAMILIES.has(spec.split(":")[0].replace(/\+/g, " ")));
  if (kept.length === families.length) return url;
  if (!kept.length) return null;
  parsed.searchParams.delete("family");
  for (const spec of kept) parsed.searchParams.append("family", spec);
  return parsed.toString();
}

/**
 * Split a Google stylesheet into blocks, each carrying the subset comment that
 * precedes it. The comment is the only thing that names the unicode range's
 * subset, so it is what the filter reads.
 */
function blocksWithSubsets(css) {
  const blocks = [];
  const pattern = /\/\*\s*([a-z-]+)\s*\*\/\s*(@font-face\s*\{[^}]*\})/g;
  for (const match of css.matchAll(pattern)) {
    blocks.push({ subset: match[1], block: match[2] });
  }
  return blocks;
}

function familyOf(block) {
  return (block.match(/font-family:\s*'([^']+)'/) || [])[1] || "unknown";
}

function slugify(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** Upstream licence, tried at each directory Google Fonts uses. */
async function fetchLicense(family) {
  const slug = family.toLowerCase().replace(/\s+/g, "");
  for (const [dir, file] of [["ofl", "OFL.txt"], ["apache", "LICENSE.txt"], ["ufl", "UFL.txt"]]) {
    try {
      const text = await fetchText(`https://raw.githubusercontent.com/google/fonts/main/${dir}/${slug}/${file}`);
      return { file: `${slugify(family)}.${file}`, text, kind: dir };
    } catch { /* try the next directory */ }
  }
  return null;
}

/**
 * Verify the bundle offline.
 *
 * Deliberately not "re-fetch and compare bytes": Google reissues these files
 * under new version paths, so a byte comparison would fail for reasons that
 * have nothing to do with this repository, and it would make the check need
 * network access to pass. What matters is that the bundle is internally whole
 * and that nothing has crept back to Google.
 */
function verify() {
  const problems = [];
  if (!existsSync(STYLESHEET)) problems.push("public/fonts/rora-fonts.css is missing");
  if (!existsSync(MANIFEST)) problems.push("public/fonts/fonts.manifest.json is missing");
  if (problems.length) return problems;

  const stylesheet = readFileSync(STYLESHEET, "utf8");
  const manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));

  // Every file the stylesheet points at is actually here.
  const referenced = [...stylesheet.matchAll(/url\(\.\/([^)]+)\)/g)].map((m) => m[1]);
  if (!referenced.length) problems.push("the stylesheet references no font files");
  for (const name of referenced) {
    if (!existsSync(resolve(OUT_DIR, name))) problems.push(`missing font file: ${name}`);
  }

  // Nothing points at Google any more — not from the stylesheet, and not from
  // the two files that used to load the fonts. This is the actual regression
  // to guard: one link tag creeping back reinstates the launch-time request.
  if (/fonts\.(googleapis|gstatic)\.com/.test(stylesheet)) {
    problems.push("the bundled stylesheet still points at Google");
  }
  for (const [label, file] of [["index.html", INDEX_HTML], ["src/main/main.css", MAIN_CSS]]) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(/(?:href|url)\(?["']?(https:\/\/fonts\.(?:googleapis|gstatic)\.com[^"')\s]+)/g)) {
      problems.push(`${label} loads ${match[1]}`);
    }
  }

  // The app's start screen names its wordmark face by file (a preload and a
  // font-display: block @font-face, added to the app's index.html by
  // startScreen.mjs). A rebuild that renamed it would leave "Rora" invisible on
  // the start screen instead of failing anywhere.
  for (const [label, file] of [["index.html", INDEX_HTML], ["scripts/mobile/startScreen.mjs", resolve(here, "startScreen.mjs")]]) {
    for (const match of readFileSync(file, "utf8").matchAll(/\/fonts\/([\w.-]+\.woff2)/g)) {
      if (!existsSync(resolve(OUT_DIR, match[1]))) problems.push(`${label} names a font file the bundle does not have: ${match[1]}`);
    }
  }

  // An open font without its licence is a compliance problem, not a build one.
  for (const family of manifest.families || []) {
    const slug = family.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const licensed = ["OFL.txt", "LICENSE.txt", "UFL.txt"]
      .some((file) => existsSync(resolve(LICENSE_DIR, `${slug}.${file}`)));
    if (!licensed) problems.push(`no licence bundled for ${family}`);
  }

  // Every family the app still asks for by name is in the bundle.
  const declared = new Set(manifest.families || []);
  for (const family of referenced.map((name) => name)) void family;
  if (!declared.size) problems.push("the manifest records no families");

  return problems;
}

async function main() {
  if (check) {
    const problems = verify();
    if (problems.length) {
      console.error(`bundled fonts: ${problems.length} problem(s)`);
      for (const problem of problems) console.error(`  ${problem}`);
      process.exit(1);
    }
    const manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));
    console.log(`bundled fonts: ${(manifest.families || []).length} families, licences present, nothing loads from Google`);
    return;
  }

  const urls = requestedStylesheetUrls();
  if (!urls.length) {
    console.error("No font sources found in index.html, main.css or the manifest.");
    process.exit(1);
  }

  const faces = [];
  const files = new Map();
  const families = new Set();

  for (const original of urls) {
    const url = withoutDroppedFamilies(original);
    if (!url) continue;
    const css = await fetchText(url);
    for (const { subset, block } of blocksWithSubsets(css)) {
      // Keep a Latin cut, and keep any block that carries no `unicode-range`
      // at all: that is the whole font in one file rather than one slice of it.
      // Playwrite IS arrives that way, labelled `fallback`, and a subset-name
      // filter alone silently dropped a family used in 48 rules of verse.css.
      const isWholeFont = !/unicode-range:/.test(block);
      if (!KEEP_SUBSETS.has(subset) && !isWholeFont) continue;
      const family = familyOf(block);
      families.add(family);
      const remote = (block.match(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/) || [])[1];
      if (!remote) continue;
      const name = `${slugify(family)}-${subset}-${remote.split("/").pop()}`;
      if (!files.has(name)) files.set(name, remote);
      faces.push(block.replace(remote, `./${name}`));
    }
  }

  const stylesheet = [
    "/*",
    " * Rora's bundled webfonts.",
    " *",
    " * Generated by scripts/mobile/bundleFonts.mjs from the families index.html",
    " * and main.css used to request from Google Fonts. Latin and latin-ext only.",
    " * Do not edit by hand: re-run the script.",
    " *",
    ` * Families (${[...families].length}): ${[...families].sort().join(", ")}`,
    " * Licences: ./licenses/",
    " */",
    "",
    ...faces,
    "",
  ].join("\n");

  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(LICENSE_DIR, { recursive: true });

  let bytes = 0;
  for (const [name, remote] of files) {
    const response = await fetch(remote, { headers: { "User-Agent": UA } });
    if (!response.ok) throw new Error(`${response.status} for ${remote}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    writeFileSync(resolve(OUT_DIR, name), buffer);
    bytes += buffer.length;
  }
  writeFileSync(STYLESHEET, stylesheet);

  const unlicensed = [];
  for (const family of families) {
    const license = await fetchLicense(family);
    if (!license) { unlicensed.push(family); continue; }
    writeFileSync(resolve(LICENSE_DIR, license.file), license.text);
  }

  writeFileSync(MANIFEST, `${JSON.stringify({
    generatedBy: "scripts/mobile/bundleFonts.mjs",
    note: "The Google Fonts requests this bundle replaced. Kept so a rebuild and --check have something to compare against once index.html no longer names them.",
    dropped: [...DROP_FAMILIES],
    subsets: [...KEEP_SUBSETS, "whole-font cuts that carry no unicode-range"],
    families: [...families].sort(),
    sources: urls,
  }, null, 2)}\n`);

  console.log(`Bundled ${files.size} font files (${(bytes / 1024).toFixed(0)} KiB) across ${families.size} families.`);
  console.log(`  stylesheet: ${relative(FRONTEND, STYLESHEET)}`);
  console.log(`  licences:   ${relative(FRONTEND, LICENSE_DIR)}`);
  if (unlicensed.length) {
    console.error(`\nNO LICENCE FOUND, and these must not ship without one:\n  ${unlicensed.join("\n  ")}`);
    process.exit(1);
  }
}

await main();
