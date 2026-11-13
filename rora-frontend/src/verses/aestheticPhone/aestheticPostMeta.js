// Release 2.2.17, owner item 15: "Check post editing, invalid request body when I try to edit it… check images as
// well and tags and settings, everything and see if it will go through no matter what."
//
// The edit route validates `meta` (backend-logic/verseArch/schemas/versePostUpdateSchema.js); the create route does
// not, which is why posting worked and editing failed. The composer sent `verseId: null` (the predefined Aesthetic
// Verse has no id) and `primaryAesthetic: null`, and zod's `.optional()` refuses null. This shapes the meta so it
// always matches that schema: absent instead of null, the allowed visibility values only, booleans as booleans,
// and the schema's length and count limits. Media flags (existing/removed) pass through unchanged: existing images
// are not re-scanned, new files are.
const VISIBILITY = new Set(["public", "private", "followers"]);
const TAG_MAX = 50;
const VIBE_TAGS_MAX = 24;
const CAPTION_MAX = 2000;

const text = (value) => (typeof value === "string" ? value.trim() : "");
const tags = (list, limit) => (Array.isArray(list) ? list : [])
  .map((tag) => String(tag ?? "").trim().slice(0, TAG_MAX))
  .filter(Boolean)
  .slice(0, limit);

export function cleanPostMeta(meta) {
  const out = { ...meta };
  for (const key of ["verseId", "primaryAesthetic", "location", "mood"]) {
    const value = out[key];
    if (value === null || value === undefined || (typeof value === "string" && !value.trim())) delete out[key];
    else if (typeof value === "string") out[key] = value.trim();
  }
  out.caption = String(out.caption ?? "").slice(0, CAPTION_MAX);
  out.visibility = VISIBILITY.has(text(out.visibility)) ? text(out.visibility) : "public";
  out.contentWarning = Boolean(out.contentWarning);
  out.vibeTags = tags(out.vibeTags, VIBE_TAGS_MAX);
  out.hashtags = tags(out.hashtags, Number.POSITIVE_INFINITY);
  for (const key of ["allowComments", "showLikes", "allowRemix"]) {
    if (key in out) out[key] = Boolean(out[key]);
  }
  const cover = Number(out.coverIndex);
  out.coverIndex = Number.isInteger(cover) && cover >= 0 ? cover : 0;
  if (!Array.isArray(out.mediaMeta)) out.mediaMeta = [];
  return out;
}
