// Release 2.2.19e (owner, 15 Nov): Create Verse keeps drafts, so leaving the page never loses a Verse someone has
// spent time on. This module is pure: what counts as a draft, what a draft row is called, and how the Drafts page
// groups rows by day. Storage is verseDraftStore.js; the page is VerseDraftsView.jsx.

export const DRAFT_IMAGE_SLOTS = Object.freeze(["hero", "background", "search"]);
const SLOT_NAMES = Object.freeze({ hero: "Hero image", background: "Background image", search: "Verse banner" });
const LABEL_SNIPPET = 64;

const text = (value) => String(value ?? "").trim();

/**
 * A draft exists once the person has put something of their own in: a name, an address they typed, a description or
 * an image. The privacy choice alone is not a draft (it always has a value), and an address that only mirrors the
 * name adds nothing the name does not.
 */
export function draftHasContent(fields) {
  if (!fields || typeof fields !== "object") return false;
  if (text(fields.name)) return true;
  if (fields.slugManual && text(fields.slug)) return true;
  if (text(fields.description)) return true;
  return DRAFT_IMAGE_SLOTS.some((slot) => Boolean(fields.images?.[slot]));
}

/**
 * The row's title, in the owner's order: the Verse name, else its address, else the start of its description, else
 * the file name of the first image it has.
 */
function labelSource(draft) {
  if (text(draft?.name)) return "name";
  if (text(draft?.slug)) return "address";
  if (text(draft?.description)) return "description";
  return DRAFT_IMAGE_SLOTS.find((slot) => draft?.images?.[slot]) ? "image" : "none";
}

export function draftLabel(draft) {
  switch (labelSource(draft)) {
    case "name": return text(draft.name);
    case "address": return `/verse/${text(draft.slug)}`;
    case "description": {
      const description = text(draft.description).replace(/\s+/g, " ");
      return description.length > LABEL_SNIPPET ? `${description.slice(0, LABEL_SNIPPET).trimEnd()}…` : description;
    }
    case "image": {
      const slot = DRAFT_IMAGE_SLOTS.find((key) => draft.images[key]);
      return text(draft.images[slot].name) || SLOT_NAMES[slot];
    }
    default: return "Untitled draft";
  }
}

function listPhrase(parts) {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/**
 * One plain line under the title saying what else the draft holds, for example "Description and 2 images". Whatever
 * already titles the row is not repeated.
 */
export function draftContents(draft) {
  const source = labelSource(draft);
  const parts = [];
  if (source === "name" && draft?.slugManual && text(draft?.slug)) parts.push("its own address");
  if (source !== "description" && text(draft?.description)) parts.push("description");
  const images = DRAFT_IMAGE_SLOTS.filter((slot) => draft?.images?.[slot]).length;
  if (images && !(source === "image" && images === 1)) parts.push(images === 1 ? "1 image" : `${images} images`);
  if (!parts.length) {
    if (source === "image") return "Just an image so far";
    if (source === "description") return "No name or images yet";
    return "No description or images yet";
  }
  const phrase = listPhrase(parts);
  return phrase.charAt(0).toUpperCase() + phrase.slice(1);
}

function dayKey(date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].join("-");
}

function dayLabel(date, now) {
  const today = new Date(now);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (dayKey(date) === dayKey(today)) return "Today";
  if (dayKey(date) === dayKey(yesterday)) return "Yesterday";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

/**
 * Newest first, separated by the day each draft was last changed, the way Verse posts are separated by day in a
 * profile. Returns [{ key, label, drafts: [{ draft, time }] }].
 */
export function groupDraftsByDay(drafts = [], now = Date.now()) {
  const groups = [];
  const sorted = [...drafts].sort((left, right) => Number(right?.updatedAt || 0) - Number(left?.updatedAt || 0));
  for (const draft of sorted) {
    const date = new Date(Number(draft?.updatedAt || 0));
    if (!Number.isFinite(date.getTime())) continue;
    const key = dayKey(date);
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      group = { key, label: dayLabel(date, now), drafts: [] };
      groups.push(group);
    }
    group.drafts.push({ draft, time: date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) });
  }
  return groups;
}

/** A fresh draft id. Local only: it never leaves the device. */
export function newDraftId(random = Math.random, now = Date.now()) {
  return `vd-${now.toString(36)}-${Math.floor(random() * 1e9).toString(36)}`;
}
