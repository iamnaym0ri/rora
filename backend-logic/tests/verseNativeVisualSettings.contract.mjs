import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../..");
const read = (relativePath) => fs.readFileSync(path.join(repoRoot, relativePath), "utf8");

const controller = read("backend-logic/verseArch/verseController.js");
const service = read("backend-logic/verseArch/verseService.js");
const translation = read("backend-logic/verseArch/translation/translationRoutes.js");
const panel = read("rora-frontend/src/blocks/features/commandPanelBlock.jsx");
const panelDesign = read("rora-frontend/src/blocks/features/commandPanelDesignSection.jsx");
const creator = read("rora-frontend/src/pages/VerseGenerateFlow.jsx");
const verseHub = read("rora-frontend/src/main/sections/VersesSection.jsx");

let passed = 0;
function check(name, assertion) {
  assertion();
  passed += 1;
  process.stdout.write(`PASS ${name}\n`);
}

check("native visual reads and writes are authenticated, rate-limited Verse routes", () => {
  assert.match(controller, /router\.get\(\s*"\/:id\/design\/visuals",\s*requireAuth,\s*rateLimit\("vdvr", 60, 60\),\s*verseService\.getVerseDesignVisuals/s);
  assert.match(controller, /router\.post\(\s*"\/:id\/design\/visuals",\s*requireAuth,\s*rateLimit\("vdv", 60, 20\),\s*uploadVerseGeneration\.single\("image"\),\s*verseService\.updateVerseDesignVisual/s);
});

check("the backend maps all three universal slots and enforces canonical ownership", () => {
  assert.match(service, /hero:[\s\S]*urlField: "heroImageUrl"/);
  assert.match(service, /background:[\s\S]*urlField: "backgroundImageUrl"/);
  assert.match(service, /search:[\s\S]*urlField: "browseAnimationUrl"/);
  assert.match(service, /Number\(verse\.owner_user_id\) !== Number\(userId\)/);
  assert.match(service, /uploadToBucket\([\s\S]*folder: `verse\/\$\{verseId\}\/design\/\$\{slotKey\}`/);
  // Media safety: the upload waits in a pending slot (admitVerseVisual); the
  // release applies it through the same canonical writer, as the owner.
  assert.match(service, /const admitted = await admitVerseVisual\(/);
  assert.match(service, /callVerseHandlerInProcess\(updateVerseAdminConfig, \{/);
});

check("the panel injects its native owner Design destination without command supply", () => {
  assert.match(panel, /nativeDesignAllowed[\s\S]*VERSE_CAPABILITY\.SETTINGS_MANAGE/);
  assert.match(panel, /key: "design"[\s\S]*supply: "embedded"[\s\S]*native: true/);
  assert.match(panel, /<CommandPanelDesignSection commands=\{allCommands\} onRunCommand=\{runCommand\}/);
});

check("the panel renders three independent upload forms and both preview shapes", () => {
  assert.match(panelDesign, /key: "hero"/);
  assert.match(panelDesign, /key: "background"/);
  assert.match(panelDesign, /key: "search"/);
  assert.match(panelDesign, /v-command-panel-design-stage/);
  assert.match(panelDesign, /v-command-panel-design-search-preview/);
  assert.match(panelDesign, /\/design\/visuals/);
});

check("creation accepts and persists the optional Verse search visual", () => {
  assert.match(creator, /payload\.append\("searchImage", searchVisual\.file\)/);
  assert.match(creator, /vg-search-preview/);
  assert.match(translation, /files\?\.searchImage\?\.\[0\]/);
  assert.match(translation, /showcase\.browseAnimationUrl = publicUrl/);
});

check("navbar/library search cards consume the dedicated discovery visual", () => {
  assert.match(verseHub, /resolveBrowsePreviewAsset/);
  assert.match(verseHub, /String\(verseBrowseSearch \|\| ""\)\.trim\(\)[\s\S]*resolveBrowsePreviewAsset\(row, meta\)/);
  assert.match(verseHub, /resolveBrowsePreviewAsset\(row, rowMeta\)/);
});

check("Joined and My Verses both wrap in either direction", () => {
  assert.match(verseHub, /setOwnedIndex\(\(prev\) => \(prev \+ direction \+ ownedCarousel\.length\) % ownedCarousel\.length\)/);
  assert.match(verseHub, /setFocusVerseKey\(\(currentKey\) => \{[\s\S]*at \+ direction \+ previewCarousel\.length\) % previewCarousel\.length/s);
  assert.match(verseHub, /onClick=\{\(\) => stepCarousel\(-1\)\}[\s\S]*onClick=\{\(\) => stepCarousel\(1\)\}/s);
});

process.stdout.write(`Verse native visual settings contract: ${passed} passed, 0 failed\n`);
