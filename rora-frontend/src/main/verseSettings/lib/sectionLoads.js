// Release 2.2.19 (owner item 19): which reads each Verse Settings section needs, and what a section shows from them.
//
// `needs` are reads the section can't be shown without: while one loads the section shows a spinner, and if one fails
// the section (only that section) shows the error with a Retry for exactly the reads that failed. `optional` reads
// improve a section but never hold it back or fail it: Join Manager hides Leave on a Verse you own once the owned list
// is known, and shows backer badges only to a backer, so a non-backer never reads the cockpit at all.
//
// Reads:
//   verseSystem  GET /rora/main/verses/settings-root (the Data & Learning and Recommendations switches)
//   main         GET /rora/main/settings (+ the joined list for its Verse pickers), the Main settings fields shown here
//   owned        GET /verses/mine?scope=owned and /verses/archived (Verses you own)
//   joined       GET /rora/main/verses/joined-list (Verses you joined)
//   cockpit      GET /rora/main/cockpit (backer badge rows; backers only)

export const VERSE_SETTINGS_SECTIONS = Object.freeze([
  { key: "data", label: "Data & Learning", needs: ["verseSystem"] },
  // Both switch documents: Enable Recommendations and Show Explanations each stand for a Verse Settings switch and the
  // Platform Intelligence switch the server ANDs with it (settingsRegistry `mirrors`).
  { key: "recommendations", label: "Recommendations", needs: ["verseSystem", "main"] },
  { key: "shortcuts", label: "Default & Favourites", needs: ["main"] },
  { key: "joined-manager", label: "Join Manager", needs: ["joined"], optional: ["owned", "cockpit"] },
  { key: "verse-lifecycle", label: "Your Verses", needs: ["owned"] },
  { key: "owner-notifications", label: "Owner Notifications", needs: ["main"], optional: ["owned"] },
  { key: "support-access", label: "Rora Support Access", needs: ["owned"] },
].map((section) => Object.freeze({ optional: [], ...section })));

const SECTION_BY_KEY = new Map(VERSE_SETTINGS_SECTIONS.map((section) => [section.key, section]));

export function verseSettingsSection(key) {
  return SECTION_BY_KEY.get(key) || null;
}

/**
 * The reads the open sections want. On a phone a section is open once it has been tapped (and stays loaded when you
 * go back to the list); on a wider screen every section is on the page, so every section is open.
 * The cockpit is read only for a backer, and only for Join Manager.
 */
export function wantedResources(openSectionKeys, { backer = false } = {}) {
  const wanted = new Set();
  for (const key of openSectionKeys || []) {
    const section = SECTION_BY_KEY.get(key);
    if (!section) continue;
    for (const resource of [...section.needs, ...section.optional]) {
      if (resource === "cockpit" && !backer) continue;
      wanted.add(resource);
    }
  }
  return wanted;
}

/**
 * What one section shows, from its own reads' states ({ status: idle|loading|ready|error, error }).
 * error → { status: "error", error, retry: [the failed reads] }; any need not ready yet → loading; else ready.
 */
export function sectionLoadState(sectionKey, resourceStates = {}) {
  const section = SECTION_BY_KEY.get(sectionKey);
  if (!section) return { status: "ready", error: "", retry: [] };
  const failed = section.needs.filter((resource) => resourceStates[resource]?.status === "error");
  if (failed.length > 0) {
    return {
      status: "error",
      error: resourceStates[failed[0]]?.error || "This section could not be loaded.",
      retry: failed,
    };
  }
  const waiting = section.needs.some((resource) => resourceStates[resource]?.status !== "ready");
  return { status: waiting ? "loading" : "ready", error: "", retry: [] };
}
