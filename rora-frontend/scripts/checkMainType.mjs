// Rora Main's type roles, held in place.
//
// Three faces do the work in Main (src/main/main.css `:root`): the wordmark
// (Pacifico, written where it is used), names (`--main-font-name`: display
// names and @usernames share the username's face) and reading text
// (`--main-font-read` at `--main-read-size` / `--main-read-weight`: messages,
// captions, descriptions, bios, comments, previews, empty-state sentences).
// Before 2026-09-20 reading text was declared rule by rule at 17 sizes and
// names were split between a cursive face and bold Sora. This keeps it from
// drifting back, one rule at a time.
//
// Run: node scripts/checkMainType.mjs

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const css = (await readFile(resolve(here, "../src/main/main.css"), "utf8")).replace(/\/\*[\s\S]*?\*\//g, "");
const problems = [];

for (const token of ["--main-font-name", "--main-font-read", "--main-read-size", "--main-read-weight"]) {
  if (!new RegExp(`${token}\\s*:`).test(css)) problems.push(`${token} is not defined`);
}

const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim().replace(/\s+/g, " "), body: m[2] }));
const bodyOf = (selector) => rules.filter((rule) => rule.selector.split(",").some((part) => part.trim() === selector));

// The retired display-name face survives only as the wordmark's fallback.
for (const rule of rules) {
  const family = rule.body.match(/font-family\s*:\s*([^;]+)/)?.[1] || "";
  if (/Edu AU VIC/.test(family) && !/Pacifico/.test(family)) problems.push(`${rule.selector}: the cursive display-name face is back`);
  if (/Montserrat/.test(family)) problems.push(`${rule.selector}: spell the name face as var(--main-font-name)`);
}

// What people read, on each surface: the reading tokens, never a size of its own.
const READING = [
  ".main-chat-text", ".main-thread-row-copy p", ".main-inbox-row-head p", ".main-inbox-row-preview",
  ".main-media-tile-caption", ".main-media-comment-text", ".main-profile-heading p", ".main-profile-tweet-body",
  ".main-profile-thread-comment-text", ".main-hero-description-overlay p", ".main-myverses-showcaseDescription",
  ".main-verse-library-cardCopy span", ".main-vmw-bio", ".main-muted-copy", ".main-empty-state", ".main-section-head p",
  ".main-share-sheet-invite-copy", ".main-settings-row-description",
];
for (const selector of READING) {
  const found = rules.filter((rule) => rule.selector.split(",").some((part) => part.trim().endsWith(selector)));
  if (found.length === 0) { problems.push(`${selector}: no rule found (renamed? update this list)`); continue; }
  for (const rule of found) {
    const size = rule.body.match(/font-size\s*:\s*([^;]+)/)?.[1]?.trim();
    const weight = rule.body.match(/font-weight\s*:\s*([^;]+)/)?.[1]?.trim();
    if (size && !size.startsWith("var(--main-read-size")) problems.push(`${rule.selector}: font-size ${size} instead of var(--main-read-size)`);
    if (weight && !weight.startsWith("var(--main-read-weight")) problems.push(`${rule.selector}: font-weight ${weight} instead of var(--main-read-weight)`);
  }
  if (!found.some((rule) => /font-size\s*:\s*var\(--main-read-size/.test(rule.body))) problems.push(`${selector}: never takes the reading size`);
}

// A Verse's native title face is its own business: the Aesthetics Verse keeps the
// script that used to be Main's display-name face, through its token only.
if (!/--verse-font-aesthetics\s*:\s*"Edu AU VIC WA NT Pre"/.test(css)) problems.push("--verse-font-aesthetics is not the Aesthetics Verse's script");
for (const selector of [".verse-font-aesthetics", ".main-aesthetic-verse-label"]) {
  if (!bodyOf(selector).some((rule) => /font-family\s*:\s*var\(--verse-font-aesthetics\)/.test(rule.body))) problems.push(`${selector}: not in the Aesthetics Verse's native face`);
}
for (const rule of rules) {
  if (/var\(--verse-font-aesthetics\)/.test(rule.body) && !/aesthetic/i.test(rule.selector)) problems.push(`${rule.selector}: borrows the Aesthetics Verse's face`);
}

// Names, wherever they appear.
for (const selector of [".main-profile-display-name", ".main-profile-username", ".main-chat-row-name", ".main-media-tile-author strong", ".main-inbox-actor-link", ".main-search-user-copy strong"]) {
  if (!bodyOf(selector).some((rule) => /font-family\s*:\s*var\(--main-font-name\)/.test(rule.body))) problems.push(`${selector}: not in the name face`);
}

if (problems.length) {
  console.error(problems.map((line) => `  FAIL  ${line}`).join("\n"));
  console.error(`\n${problems.length} problem(s) with Rora Main's type roles.`);
  process.exit(1);
}
console.log(`  OK — Rora Main's type roles hold: ${READING.length} reading surfaces on the tokens, names in one face, the wordmark untouched.`);
