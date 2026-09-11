import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sortRowsByMainPriority } from "../../rora-frontend/src/main/utils/versePriority.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const read = (relativePath) => fs.readFileSync(path.resolve(root, relativePath), "utf8");

const predefinedRows = [
  { verseKey: "beta", title: "Beta", isFavourite: true },
  { verseKey: "alpha", title: "Alpha", isDefault: true },
  { verseKey: "delta", title: "Delta" },
  { verseKey: "gamma", title: "Gamma", isFavourite: true },
];
const predefinedSorted = sortRowsByMainPriority(predefinedRows, {
  defaultVerse: "alpha",
  favouriteVerses: ["beta", "gamma"],
  favouriteOrder: ["predefined:gamma", "predefined:beta"],
  keyOf: (row) => row.verseKey,
  fallback: (left, right) => left.title.localeCompare(right.title),
});
assert.deepEqual(predefinedSorted.map((row) => row.verseKey), ["alpha", "gamma", "beta", "delta"]);

const instanceRows = [
  { verseId: 10, title: "Older", isFavourite: true },
  { verseId: 20, title: "Newest", isFavourite: true },
  { verseId: 30, title: "Default" },
];
const instanceSorted = sortRowsByMainPriority(instanceRows, {
  defaultVerseId: 30,
  favouriteVerseIds: [10, 20],
  favouriteOrder: ["verse:20", "verse:10"],
  keyOf: () => "shared-template",
  fallback: (left, right) => left.title.localeCompare(right.title),
});
assert.deepEqual(instanceSorted.map((row) => row.verseId), [30, 20, 10]);

const hubService = read("roraArch/services/verseHubService.js");
assert.match(hubService, /favouriteVerseOrder = favourited[\s\S]*?\[orderToken, \.\.\.existingOrder\.filter/);
assert.match(hubService, /favouriteVerseOrder: normalizeFavouriteOrder/);
assert.match(hubService, /favouriteOrder\.filter\(\(token\) => token !== leavingFavouriteToken\)/);

const schema = read("roraArch/contracts/mainSettingsSchema.js");
assert.match(schema, /favouriteVerseOrder: \{ type: "array", default: \[\], maxItems: 200, serviceOwned: true \}/);

const versesSection = read("../rora-frontend/src/main/sections/VersesSection.jsx");
assert.match(versesSection, /applyLocalFavourite\(optimisticFavourite, optimisticOrder\);[\s\S]*?await axios\.post\("\/rora\/main\/verses\/favourite"/);
assert.match(versesSection, /rows: sortDefaultFavouriteAlphabetically\(shelf\.rows/);

console.log("Verse favourite chronology contract — default first, favourites newest-first, immediate UI reorder, and cleanup passed");
