import assert from "node:assert/strict";
import { groupProfileActivityEvents } from "../roraArch/services/analyticsInstanceContext.js";

const now = Date.parse("2026-08-24T12:00:00.000Z");
const events = [
  {
    verse_key: "aesthetic_club",
    event_type: "enter_verse",
    created_at: "2026-08-24T11:59:00.000Z",
    context: {
      verseInstance: {
        verseId: 151,
        slug: "midnight-library",
        templateKey: "aesthetic_club",
        recipeKey: "reader",
        name: "Midnight Library",
        isPredefined: false,
      },
    },
  },
  {
    verse_key: "aesthetic_club",
    event_type: "enter_verse",
    created_at: "2026-08-24T11:58:00.000Z",
    context: {
      verseInstance: {
        verseId: 152,
        slug: "studio-wall",
        templateKey: "aesthetic_club",
        recipeKey: "showcase",
        name: "Studio Wall",
        isPredefined: false,
      },
    },
  },
];

const grouped = groupProfileActivityEvents(events, { now, activeWindowMs: 10 * 60 * 1000 });
assert.deepEqual(grouped.countsByInstance.map((row) => row.instanceKey).sort(), ["v:151", "v:152"]);
assert.equal(grouped.countsByVerse["v:151"], 1);
assert.equal(grouped.countsByVerse["v:152"], 1);
assert.equal(grouped.activeNow.length, 2);

console.log("profile activity instance grouping contract: ok");

