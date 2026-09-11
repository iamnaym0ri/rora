// Channel Hub Profile Overlay — the draft.
//
// PURE. One draft per open profile. The draft is a set of OVERRIDES keyed by
// the same dotted field paths the server issues in `viewer.editableFields[]`,
// so "what I may edit", "what I changed" and "what I send" are one vocabulary.
//
// Dirtiness is computed by comparing canonical forms, not by tracking
// keystrokes: typing a character and deleting it again leaves a clean draft,
// and two equal canonical paints are one value.
//
// Nothing here validates authoritatively. The client checks shape so the member
// gets an immediate, specific answer; the server checks again and wins.

import { BOUNDS, EDITABLE_FIELD } from "./profileContract.js";

export const EDIT_GROUP = Object.freeze({
  IDENTITY: "identity",
  ABOUT: "about",
  MUSIC: "music",
  CANVAS: "canvas",
});

export const GROUP_LABEL = Object.freeze({
  identity: "Identity & pictures",
  about: "About",
  music: "What I listen to",
  canvas: "Profile canvas",
});

// Which inspector group owns each field path.
export const FIELD_GROUP = Object.freeze({
  [EDITABLE_FIELD.DISPLAY_NAME]: EDIT_GROUP.IDENTITY,
  [EDITABLE_FIELD.AVATAR]: EDIT_GROUP.IDENTITY,
  [EDITABLE_FIELD.BANNER]: EDIT_GROUP.IDENTITY,
  [EDITABLE_FIELD.BIO]: EDIT_GROUP.ABOUT,
  [EDITABLE_FIELD.MUSIC]: EDIT_GROUP.MUSIC,
  [EDITABLE_FIELD.CANVAS]: EDIT_GROUP.CANVAS,
});

export const FIELD_LABEL = Object.freeze({
  [EDITABLE_FIELD.DISPLAY_NAME]: "Display name",
  [EDITABLE_FIELD.AVATAR]: "Profile picture",
  [EDITABLE_FIELD.BANNER]: "Banner",
  [EDITABLE_FIELD.BIO]: "Biography",
  [EDITABLE_FIELD.MUSIC]: "What I listen to",
  [EDITABLE_FIELD.CANVAS]: "Profile canvas",
});

const URL_PATTERN = /(?:https?:\/\/|www\.|[a-z0-9-]+\.(?:com|net|org|io|co|dev|app|gg|tv|fm|me)\b)/i;

function collapse(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function canonical(value) {
  return JSON.stringify(value ?? null);
}

/** The committed value of one field, as the server last told us. */
export function baselineOf(view, field) {
  if (!view) return null;
  switch (field) {
    case EDITABLE_FIELD.DISPLAY_NAME:
      return view.identity.displayName;
    case EDITABLE_FIELD.BIO:
      return view.content.bio || "";
    case EDITABLE_FIELD.MUSIC:
      return view.content.music || null;
    case EDITABLE_FIELD.CANVAS:
      return view.appearance.profileBackgroundPaint || null;
    case EDITABLE_FIELD.AVATAR:
      return view.identity.avatarDescriptor
        ? { availability: "available", ...view.identity.avatarDescriptor }
        : { availability: "absent" };
    case EDITABLE_FIELD.BANNER:
      return view.identity.bannerDescriptor
        ? { availability: "available", ...view.identity.bannerDescriptor }
        : { availability: "absent" };
    default:
      return null;
  }
}

/** The effective value: the draft override if present, otherwise the baseline. */
export function effectiveOf(view, draft, field) {
  return Object.prototype.hasOwnProperty.call(draft || {}, field)
    ? draft[field]
    : baselineOf(view, field);
}

/**
 * Client-side shape validation. Mirrors the server's bounds so the member gets
 * an immediate answer; the server revalidates and is authoritative.
 *
 * @returns {string|null} a public-safe message, or null when valid
 */
export function validateField(field, value) {
  switch (field) {
    case EDITABLE_FIELD.DISPLAY_NAME: {
      const trimmed = collapse(value);
      if (!trimmed) return "Add a name.";
      if (trimmed.length > BOUNDS.displayName.max) {
        return `Names are 1–${BOUNDS.displayName.max} characters.`;
      }
      return null;
    }

    case EDITABLE_FIELD.BIO: {
      const text = String(value ?? "");
      if (text.length > BOUNDS.bio.max) {
        return `Too long by ${text.length - BOUNDS.bio.max} characters. Trim to ${BOUNDS.bio.max} or fewer.`;
      }
      return null;
    }

    case EDITABLE_FIELD.MUSIC: {
      if (value == null) return null;
      const note = collapse(value.note);
      if (note.length > BOUNDS.musicNote.max) {
        return `Your note is too long by ${note.length - BOUNDS.musicNote.max} characters.`;
      }
      if (note && URL_PATTERN.test(note)) return "Links aren't allowed in your note.";

      const lists = [
        [value.favoriteArtists, BOUNDS.musicArtists, "artist"],
        [value.favoriteGenres, BOUNDS.musicGenres, "genre"],
      ];
      for (const [list, bound, noun] of lists) {
        if (!Array.isArray(list)) continue;
        const entries = list.map(collapse).filter(Boolean);
        if (entries.length > bound.count) return "Five is the limit.";
        for (const entry of entries) {
          if (entry.length > bound.each) return `That ${noun} name is too long.`;
          if (URL_PATTERN.test(entry)) return `Links aren't allowed in your ${noun} list.`;
        }
      }
      return null;
    }

    case EDITABLE_FIELD.AVATAR:
    case EDITABLE_FIELD.BANNER: {
      if (!value || typeof value !== "object") return "That picture couldn't be used.";
      if (value.availability === "absent") return null;
      if (value.availability !== "available" || !value.resourceId || !value.renditionKey || !value.src) {
        return "That picture couldn't be uploaded.";
      }
      return null;
    }

    case EDITABLE_FIELD.CANVAS:
      // The canvas is gated by the analytic contrast authority before it is
      // ever placed in the draft, so anything that reached here already passed.
      return null;

    default:
      return null;
  }
}

/**
 * The complete derived state of a draft: which fields differ, which groups
 * carry a change, which fields are invalid, and whether a save may proceed.
 */
export function summarizeDraft({ view, draft }) {
  const dirtyFields = [];
  const errors = {};
  const dirtyGroups = new Set();

  for (const field of Object.keys(draft || {})) {
    // A field the server no longer grants is not submittable even if the draft
    // still holds a value for it (authority can change mid-session).
    if (!view?.viewer?.editableFields?.includes(field)) continue;

    if (canonical(draft[field]) !== canonical(baselineOf(view, field))) {
      dirtyFields.push(field);
      dirtyGroups.add(FIELD_GROUP[field]);
    }
    const error = validateField(field, draft[field]);
    if (error) errors[field] = error;
  }

  return {
    dirtyFields,
    dirtyGroups: [...dirtyGroups],
    errors,
    isDirty: dirtyFields.length > 0,
    // Save is disabled while ANY error stands — never a save that silently
    // drops or repairs a field.
    hasErrors: Object.keys(errors).length > 0,
    canSave: dirtyFields.length > 0 && Object.keys(errors).length === 0,
  };
}

/** The patch the server will receive: only fields that actually changed. */
export function toPatchPayload({ view, draft }) {
  const { dirtyFields } = summarizeDraft({ view, draft });
  const patch = {};
  for (const field of dirtyFields) {
    const value = draft[field];
    if (field === EDITABLE_FIELD.DISPLAY_NAME) patch[field] = collapse(value);
    else if (field === EDITABLE_FIELD.BIO) patch[field] = String(value ?? "");
    else if (field === EDITABLE_FIELD.MUSIC) patch[field] = normalizeMusicForSend(value);
    else if (field === EDITABLE_FIELD.AVATAR || field === EDITABLE_FIELD.BANNER) {
      patch[field] = value?.availability === "absent"
        ? { availability: "absent" }
        : {
          availability: "available",
          resourceId: value.resourceId,
          renditionKey: value.renditionKey,
          ...(value.focalPoint ? { focalPoint: value.focalPoint } : {}),
        };
    } else patch[field] = value;
  }
  return patch;
}

// Trim, drop blanks, dedupe case-insensitively preserving first position. The
// server does this too and is authoritative; doing it here means the member
// sees the same value they will get back.
function normalizeMusicForSend(value) {
  if (value == null) return null;
  const note = collapse(value.note);
  const clean = (list, cap) => {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (const raw of list) {
      const entry = collapse(raw);
      if (!entry) continue;
      const key = entry.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(entry);
      if (out.length >= cap) break;
    }
    return out;
  };
  const favoriteArtists = clean(value.favoriteArtists, BOUNDS.musicArtists.count);
  const favoriteGenres = clean(value.favoriteGenres, BOUNDS.musicGenres.count);
  if (!note && favoriteArtists.length === 0 && favoriteGenres.length === 0) return null;
  return {
    ...(note ? { note } : {}),
    ...(favoriteArtists.length ? { favoriteArtists } : {}),
    ...(favoriteGenres.length ? { favoriteGenres } : {}),
  };
}

/**
 * A live preview of the draft, shaped exactly like a projection view so the
 * preview column renders through the SAME components another member would see.
 * There is no second renderer and no "preview mode" branch in presentation.
 */
export function previewView({ view, draft }) {
  if (!view) return null;
  const avatar = effectiveOf(view, draft, EDITABLE_FIELD.AVATAR);
  const banner = effectiveOf(view, draft, EDITABLE_FIELD.BANNER);
  const paint = effectiveOf(view, draft, EDITABLE_FIELD.CANVAS);
  const music = effectiveOf(view, draft, EDITABLE_FIELD.MUSIC);
  const bio = effectiveOf(view, draft, EDITABLE_FIELD.BIO);
  const name = collapse(effectiveOf(view, draft, EDITABLE_FIELD.DISPLAY_NAME));

  const descriptorFor = (value, existing, rendition) => {
    if (!value || value.availability !== "available" || !value.src) return null;
    return {
      ...(value.resourceId
        ? { resourceId: value.resourceId, renditionKey: value.renditionKey || rendition }
        : { mediaRef: existing?.mediaRef || "draft", rendition: existing?.rendition || rendition }),
      src: value.src,
      ...(value.focalPoint ? { focalPoint: value.focalPoint } : {}),
    };
  };

  const avatarDescriptor = descriptorFor(avatar, view.identity.avatarDescriptor, "avatar.sq");
  const bannerDescriptor = descriptorFor(banner, view.identity.bannerDescriptor, "banner.wide");

  return {
    ...view,
    identity: {
      ...view.identity,
      displayName: name || view.identity.displayName,
      avatarDescriptor,
      avatarAvailability: avatarDescriptor ? "available" : "absent",
      bannerDescriptor,
      bannerAvailability: bannerDescriptor ? "available" : "absent",
    },
    content: {
      ...view.content,
      bio: bio || null,
      music: music || null,
    },
    appearance: {
      ...view.appearance,
      profileBackgroundPaint: paint || null,
      appearanceSource: paint ? "member_override" : "recipe_default",
    },
  };
}

export const __testables = { collapse, canonical, normalizeMusicForSend, URL_PATTERN };
