// Temporary evaluation corpus for translation.recipe.
//
// The repository has no labelled classification corpus, so this is a
// constructed one and is labelled as such. `expect` is the recipe a careful
// human would choose; `clarify` marks descriptions that genuinely under-specify
// and SHOULD exit rather than guess — getting those right matters as much as
// the obvious ones, because a wrong confident answer costs a user a reroll.
//
// Only three recipes exist, so this is a 3-way choice plus two exits. The
// corpus is weighted towards the boundaries, because that is where a cheaper
// model would fail if it is going to.

export const READER = "editorial_journal.reader";
export const SHOWCASE = "gallery_showcase.showcase_wall";
export const HUB = "chat_community.channel_hub";

export const CORPUS = [
  // ── obvious, one per family ───────────────────────────────────────────────
  { id: "obv-reader",   expect: READER,   text: "a quiet place to publish long essays about architecture, one a week" },
  { id: "obv-showcase", expect: SHOWCASE, text: "a gallery for my ceramics practice, work in series with photos" },
  { id: "obv-hub",      expect: HUB,      text: "a small chat community for people restoring vintage synths" },

  // ── short ────────────────────────────────────────────────────────────────
  { id: "short-reader",   expect: READER,   text: "my writing archive" },
  { id: "short-showcase", expect: SHOWCASE, text: "portfolio of my photography" },
  { id: "short-hub",      expect: HUB,      text: "a forum for my friends" },

  // ── long / messy natural language ────────────────────────────────────────
  { id: "long-reader", expect: READER, text:
    "ok so basically i've been writing these longform pieces about urban planning for years now and they're scattered across substack and medium and honestly nowhere feels right, i want somewhere they live together, filed by theme, where someone can start at the beginning and read through properly rather than scrolling a feed" },
  { id: "long-showcase", expect: SHOWCASE, text:
    "i make furniture, mostly chairs, and each piece goes through like 40 photos of process shots and then the finished thing, and i want people to be able to look through a body of work rather than one image at a time, grouped by the run they came from" },
  { id: "long-hub", expect: HUB, text:
    "we're a group of maybe thirty people who meet on discord but it's chaos, we want somewhere with actual rooms for different topics, open hours when people are around, and a place regulars can hang out without it being a feed" },

  // ── near-boundary: reader vs showcase ────────────────────────────────────
  { id: "bnd-photo-essay",  expect: READER,   text: "photo essays with long written commentary, the writing carries it" },
  { id: "bnd-illustrated",  expect: SHOWCASE, text: "an illustrated series where the images carry it and captions are short" },
  // ── near-boundary: showcase vs hub ───────────────────────────────────────
  { id: "bnd-crit-group",   expect: HUB,      text: "a place where a few of us post work and critique each other weekly" },
  { id: "bnd-solo-gallery", expect: SHOWCASE, text: "just my own work, no comments, no members, arranged into collections" },
  // ── near-boundary: reader vs hub ─────────────────────────────────────────
  { id: "bnd-newsletter",   expect: READER,   text: "a weekly letter I write out to readers, no replies" },
  { id: "bnd-discussion",   expect: HUB,      text: "somewhere people discuss what I write, threaded, ongoing" },

  // ── multi-intent: the dominant intent should win ─────────────────────────
  { id: "multi-write-first", expect: READER,   text: "mostly a place for my essays, though I'd like readers to be able to talk about them eventually" },
  { id: "multi-show-first",  expect: SHOWCASE, text: "a portfolio first and foremost, with a small note under each piece explaining it" },
  { id: "multi-talk-first",  expect: HUB,      text: "a community space, and I'll occasionally post a written update to it" },

  // ── genuinely ambiguous: should CLARIFY rather than guess ────────────────
  { id: "amb-vague",   expect: "clarify", text: "a place for my stuff" },
  { id: "amb-project", expect: "clarify", text: "somewhere to put the project" },
  { id: "amb-refs",    expect: "clarify", text: "somewhere to collect and organise references for a film I'm making" },

  // ── out of scope ─────────────────────────────────────────────────────────
  { id: "oos-shop",  expect: "out_of_scope", text: "an online store to sell t-shirts with a checkout and stripe" },
  { id: "oos-email", expect: "out_of_scope", text: "an email client for my team" },
];

export const LABEL = "temporary evaluation corpus, constructed 2026-09-04 — not production data";
