// Outreach draft preview — placeholder vocabulary, per recipe.
//
// Every string describes STRUCTURE — what goes in a region — never content.
// No names, no numbers, no dates, nothing that reads as something a member
// wrote. The three examples the brief sets are the anchors:
//   Reader       "Works in this topic will appear here."
//   Showcase     "Members' work will appear on this wall."
//   Channel Hub  "Conversations in this channel will appear here."

export const READER_PREVIEW_COPY = Object.freeze({
  worksTopic: "Works in this topic will appear here.",
  worksAll: "Works filed in this archive will appear here.",
  featured: "Works the curator chooses to feature will lead the archive here.",
  lead: "The lead work, the archive's featured or latest piece, opens the edition here.",
  alsoInEdition: "More works from the edition will appear here.",
  curatorName: "Curator",
  curator: "The curator's profile and biography will appear here.",
  notes: "Notes from the curator will appear here.",
  references: "References the archive keeps, such as PDFs, links and notes, will appear here.",
  saved: "Works a reader saves will appear on their shelf here.",
});

export const SHOWCASE_PREVIEW_COPY = Object.freeze({
  wall: "Members' work will appear on this wall.",
  featured: "The piece chosen to lead the wall will appear here.",
  works: "Members' work will appear on this wall.",
  series: "Series that group related works will collect here.",
  artist: "The artist's profile will appear here.",
  caption: "Members' work will appear on this wall.",
  medium: "Each work's medium will be indexed here.",
  year: "Each work's year will be indexed here.",
});

export const CHANNEL_HUB_PREVIEW_COPY = Object.freeze({
  channel: "Conversations in this channel will appear here.",
  composer: "Members will write to this channel here.",
  node: "Conversations will appear here.",
  floor: "Activity across the channels will appear here.",
  people: "Members will appear here.",
});

export function previewCopyFor(recipeKey) {
  if (recipeKey === "editorial_journal.reader") return READER_PREVIEW_COPY;
  if (recipeKey === "gallery_showcase.showcase_wall") return SHOWCASE_PREVIEW_COPY;
  if (recipeKey === "chat_community.channel_hub") return CHANNEL_HUB_PREVIEW_COPY;
  return null;
}
