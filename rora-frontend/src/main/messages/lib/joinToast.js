// The toast after joining a Verse from a DM (release 2.2.19q, list 01 item 8):
// exactly "You have joined the {verseName} Verse". A name that already ends in
// "Verse" (a display name such as "Aesthetic Verse") is not doubled.
export function joinedVerseToast(name) {
  const bare = String(name || "").replace(/\s+/g, " ").trim().replace(/\s*\bverse$/i, "").trim();
  return `You have joined the ${bare || "new"} Verse`;
}
