// Folds an auditPanelVisualPolish sweep into the tables §3.0 asks for.
// Pure reader: takes --input=<sweep.json> and prints the survey.

import { readFileSync } from "node:fs";

const INPUT = String(process.argv.find((v) => v.startsWith("--input="))?.split("=")[1] || "").trim();
if (!INPUT) throw new Error("--input=<sweep.json> is required");
const MODE = String(process.argv.find((v) => v.startsWith("--mode="))?.split("=")[1] || "all").trim();
const data = JSON.parse(readFileSync(INPUT, "utf8"));

const records = data.evidence.filter((row) => row.panelVisible && (row.sections || []).length);
const allSections = records.flatMap((row) => (row.sections || []).map((section) => ({
  recipe: row.recipeKey, relation: row.relation, viewport: row.viewport, ...section,
})));

const untrustworthy = allSections.filter((s) => s.stateIndexHealth && !s.stateIndexHealth.trustworthy);
if (untrustworthy.length) {
  process.stdout.write(`!! ${untrustworthy.length} sections had an UNTRUSTWORTHY state index; hover/focus numbers there are void\n\n`);
}

const pct = (n, d) => (d ? `${Math.round((n / d) * 100)}%` : "-");

function typeScale() {
  const histogram = {};
  for (const section of allSections) {
    for (const [size, count] of Object.entries(section.sizeHistogram || {})) {
      histogram[size] = (histogram[size] || 0) + count;
    }
  }
  const total = Object.values(histogram).reduce((a, b) => a + b, 0);
  process.stdout.write("## Rendered type sizes (all sections)\n\n| px | text nodes | share |\n|---:|---:|---:|\n");
  for (const [size, count] of Object.entries(histogram).sort((a, b) => Number(b[0]) - Number(a[0]))) {
    process.stdout.write(`| ${size} | ${count} | ${pct(count, total)} |\n`);
  }
  process.stdout.write(`\nTotal rendered text nodes: ${total}; distinct sizes: ${Object.keys(histogram).length}\n\n`);
}

function inversions() {
  const rows = allSections.flatMap((s) => (s.inversions || []).map((i) => ({ ...i, section: s.key, recipe: s.recipe, relation: s.relation })));
  const byKind = { size: 0, weight: 0, alpha: 0 };
  for (const row of rows) {
    for (const problem of row.problems) {
      if (problem.startsWith("size")) byKind.size += 1;
      if (problem.startsWith("weight")) byKind.weight += 1;
      if (problem.startsWith("alpha")) byKind.alpha += 1;
    }
  }
  process.stdout.write(`## Hierarchy inversions: ${rows.length} total (size ${byKind.size}, weight ${byKind.weight}, dimmer ${byKind.alpha})\n\n`);
  const perSection = {};
  for (const row of rows) {
    const key = `${row.recipe}/${row.relation}/${row.section}`;
    perSection[key] = (perSection[key] || 0) + 1;
  }
  process.stdout.write("| recipe/tier/section | inversions |\n|---|---:|\n");
  for (const [key, count] of Object.entries(perSection).sort((a, b) => b[1] - a[1]).slice(0, 40)) {
    process.stdout.write(`| ${key} | ${count} |\n`);
  }
  const unique = new Map();
  for (const row of rows) {
    if (!unique.has(row.title)) unique.set(row.title, row);
  }
  process.stdout.write(`\n### Distinct titles that render weaker than their own body text (${unique.size})\n\n`);
  process.stdout.write("| title | title px/wt/alpha | body px/wt/alpha | fault |\n|---|---|---|---|\n");
  for (const row of [...unique.values()].slice(0, 60)) {
    process.stdout.write(`| ${JSON.stringify(row.title).slice(0, 46)} | ${row.titleFontSizePx}/${row.titleFontWeight}/${row.titleAlpha} | ${row.bodyFontSizePx}/${row.bodyFontWeight}/${row.bodyAlpha} | ${row.problems.join("; ")} |\n`);
  }
  process.stdout.write("\n");
}

function interactivity() {
  const rows = allSections.flatMap((s) => (s.interactive || []).map((i) => ({ ...i, section: s.key, recipe: s.recipe, relation: s.relation })));
  const live = rows.filter((row) => !row.disabled);
  const noHover = live.filter((row) => !row.hoverVisible);
  const noFocusAny = live.filter((row) => !row.anyFocusTreatment);
  process.stdout.write(`## Interactive elements: ${rows.length} (${live.length} enabled)\n\n`);
  process.stdout.write(`- no hover treatment: **${noHover.length}** of ${live.length} (${pct(noHover.length, live.length)})\n`);
  process.stdout.write(`- no focus treatment of any kind: **${noFocusAny.length}** (${pct(noFocusAny.length, live.length)})\n`);
  process.stdout.write(`- pointer-visible :focus: ${live.filter((r) => r.focusVisible).length}; keyboard-only :focus-visible: ${live.filter((r) => !r.focusVisible && r.keyboardFocusVisible).length}\n`);
  process.stdout.write(`- look inert (no border, no fill, no underline): ${live.filter((r) => r.looksInert).length}\n\n`);

  const group = {};
  for (const row of noHover) {
    const key = row.className ? `.${row.className.split(/\s+/)[0]}` : `<${row.tag}>`;
    group[key] = group[key] || { count: 0, sample: row.text, sections: new Set() };
    group[key].count += 1;
    group[key].sections.add(row.section);
  }
  process.stdout.write("### Elements with NO hover state, by class\n\n| class/tag | count | sections | sample text |\n|---|---:|---|---|\n");
  for (const [key, value] of Object.entries(group).sort((a, b) => b[1].count - a[1].count)) {
    process.stdout.write(`| \`${key}\` | ${value.count} | ${[...value.sections].slice(0, 5).join(", ")} | ${JSON.stringify(value.sample).slice(0, 40)} |\n`);
  }
  process.stdout.write("\n");
}

function boundaries() {
  let undelimited = 0; let touching = 0; let colliding = 0; let blocks = 0;
  const collideSamples = [];
  for (const section of allSections) {
    blocks += section.counts?.blocks || 0;
    undelimited += section.counts?.undelimited || 0;
    touching += section.counts?.touchingEdge || 0;
    colliding += section.counts?.collidingSiblings || 0;
    for (const row of section.collidingSiblings || []) {
      collideSamples.push({ ...row, section: section.key, recipe: section.recipe, relation: section.relation });
    }
  }
  process.stdout.write(`## Boundaries\n\n- container blocks measured: ${blocks}\n- groups holding 2+ children with no border, no fill and <8px gap: **${undelimited}** (${pct(undelimited, blocks)})\n- containers whose content sits within 6px of their own edge: **${touching}**\n- adjacent siblings with no gap and no edge between them: **${colliding}**\n\n`);
  process.stdout.write("### Sample collisions (things that run together)\n\n| recipe/tier/section | gap | first | second |\n|---|---:|---|---|\n");
  for (const row of collideSamples.slice(0, 30)) {
    process.stdout.write(`| ${row.recipe}/${row.relation}/${row.section} | ${row.gapPx}px | ${JSON.stringify(row.text).slice(0, 34)} | ${JSON.stringify(row.nextText).slice(0, 34)} |\n`);
  }
  process.stdout.write("\n");
}

function emptyStates() {
  const rows = allSections.flatMap((s) => (s.emptyStates || []).map((e) => ({ ...e, section: s.key, recipe: s.recipe, relation: s.relation })));
  const unique = new Map();
  for (const row of rows) if (!unique.has(row.text)) unique.set(row.text, { ...row, seen: 0 });
  for (const row of rows) unique.get(row.text).seen += 1;
  process.stdout.write(`## Empty / non-populated states: ${rows.length} instances, ${unique.size} distinct wordings\n\n`);
  process.stdout.write("| words | tone | state | border | wording |\n|---:|---|---|---|---|\n");
  for (const row of [...unique.values()].sort((a, b) => b.wordCount - a.wordCount)) {
    process.stdout.write(`| ${row.wordCount} | ${row.tone || "-"} | ${row.state || "-"} | ${row.borderWidth}px ${row.borderStyle} | ${JSON.stringify(row.text).slice(0, 120)} |\n`);
  }
  process.stdout.write("\n");
}

function scrolling() {
  process.stdout.write("## Scrollable regions\n\n| recipe/tier/section | selector | overflowY | overscroll | client/scroll H | nested in |\n|---|---|---|---|---|---:|\n");
  for (const section of allSections) {
    for (const row of section.scrollers || []) {
      process.stdout.write(`| ${section.recipe}/${section.relation}/${section.key} | \`${row.selector.slice(0, 46)}\` | ${row.overflowY} | ${row.overscrollBehavior} | ${row.clientHeight}/${row.scrollHeight} | ${row.nestedInsideScrollers} |\n`);
    }
  }
  const roots = allSections.map((s) => s.rootGeometry).filter(Boolean);
  const chaining = roots.filter((r) => r.overscrollBehavior === "auto");
  process.stdout.write(`\nSection-content roots whose overscroll-behavior is \`auto\` (scroll chains to the page behind the overlay): **${chaining.length}** of ${roots.length}\n\n`);
}

function grid() {
  process.stdout.write("## Multi-column containers and label/value separation\n\n");
  let multi = 0; let split = 0; let lvs = 0;
  for (const section of allSections) {
    multi += section.counts?.multiColumn || 0;
    split += section.counts?.splitItems || 0;
    lvs += section.counts?.labelValueSplits || 0;
  }
  process.stdout.write(`- CSS multi-column containers found: **${multi}**\n- items split across columns: **${split}**\n- label/value pairs rendered in different columns: **${lvs}**\n- horizontally overflowing elements: **${allSections.reduce((t, s) => t + (s.counts?.overflowing || 0), 0)}**\n\n`);
}

function coverage() {
  process.stdout.write("## Coverage\n\n| recipe | tier | sections captured |\n|---|---|---:|\n");
  for (const row of data.evidence) {
    process.stdout.write(`| ${row.recipeKey} | ${row.relation} | ${row.panelVisible ? (row.sections || []).length : `no panel (${(row.errors || [""])[0].split(":")[0]})`} |\n`);
  }
  process.stdout.write("\n");
}

const run = {
  coverage, type: typeScale, inversions, interactive: interactivity, boundaries, empty: emptyStates, scroll: scrolling, grid,
};
if (MODE === "all") {
  for (const fn of Object.values(run)) fn();
} else {
  for (const key of MODE.split(",")) (run[key.trim()] || (() => {}))();
}
