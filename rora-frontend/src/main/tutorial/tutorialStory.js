// The Rora Main tutorial, as data.
//
// One story, told in the order a newcomer needs it: what a Verse is (the heart
// of Rora), where Verses live (the Verse Hub), who you are inside one (a
// profile for each place), and how the rest of Main — Feed, Profile, Overview,
// Messages — keeps you connected to all of them. It ends by handing over a
// short list of first steps (tutorialTasks.js).
//
// The voice follows the approved landing narrative (rora-landing): "Find it.
// Make it. Make yourself at home." Content from a joined Verse reaches Main BY
// ITSELF — never describe a member as reposting or carrying it — and every
// place sees the version of you that you set up for it.
//
// A step is pure data. The layer decides how to show it:
//   kind     "intro" | "moment" | "spotlight" | "finale"
//              intro/finale: a centred card over a dimmed shell
//              moment:       a centred card that explains an idea, with art
//              spotlight:    a card beside a highlighted part of the page
//   section  the Main section the step needs on screen — "verses", "feed",
//            "messages", "overview" or "profile" (the signed-in user's own)
//   target   `data-tutorial-anchor` names, most specific first. The first one
//            that is rendered and visible wins; when none is, the step falls
//            back to a centred card rather than stalling the tour.
//   targetByViewport / bodyByViewport
//            optional per-viewport ("desktop" | "tablet" | "phone") versions
//            of `target` and `body`, for a step whose part of the page looks
//            or is reached differently there (a phone's tab row, a tablet's
//            side panel)
//   only     optional viewport allow-list: "desktop" | "tablet" | "phone"
//   art      optional illustration key rendered by TutorialArt.jsx
//
// Anchor names are a contract with the sections that render them. The
// contract test (__tests__/tutorial.contract.mjs) fails the build when a
// step names an anchor that no component renders, so a renamed element can
// never silently turn a spotlight into a centred card.

export const TUTORIAL_VERSION = 1;

export const TUTORIAL_ANCHOR_ATTRIBUTE = "data-tutorial-anchor";

export const TUTORIAL_CHAPTERS = Object.freeze([
  Object.freeze({ key: "verses", label: "Verses" }),
  Object.freeze({ key: "you", label: "You" }),
  Object.freeze({ key: "main", label: "Main" }),
  Object.freeze({ key: "start", label: "First steps" }),
]);

export const TUTORIAL_STEPS = Object.freeze([
  Object.freeze({
    id: "welcome",
    kind: "intro",
    chapter: null,
    section: "verses",
    target: null,
    art: "welcome",
    eyebrow: "Welcome to Rora",
    title: "Find your people. Make yourself at home.",
    body: Object.freeze([
      "Rora is made of Verses: small worlds built around the things people love.",
      "Take a two-minute look at how it all fits together. You can leave the tour whenever you like.",
    ]),
    primaryLabel: "Show me around",
    secondaryLabel: "Skip, I'll explore on my own",
  }),

  // ── Chapter 1 · Verses — the heart of Rora ──────────────────────────────
  Object.freeze({
    id: "what-is-a-verse",
    kind: "moment",
    chapter: "verses",
    section: "verses",
    target: null,
    art: "places",
    title: "Everything on Rora happens in a Verse",
    body: Object.freeze([
      "A Verse is a place with its own look, its own people and its own way of doing things.",
      "One might be a wall of photographs, another a quiet reading room, another a set of chat rooms for friends. Each one was made by someone, for the people who love the same thing.",
    ]),
  }),
  Object.freeze({
    id: "why-verses",
    kind: "moment",
    chapter: "verses",
    section: "verses",
    target: null,
    art: "belong",
    title: "Places, instead of one crowded room",
    body: Object.freeze([
      "Most apps put everyone in the same room and turn up the volume. On Rora, every community gets a place of its own, set up the way it wants.",
      "So you are not shouting into a crowd. You find your people, settle in, and come back to places that feel like yours.",
    ]),
  }),
  Object.freeze({
    id: "verse-hub",
    kind: "spotlight",
    chapter: "verses",
    section: "verses",
    target: Object.freeze(["nav-verses", "verse-hub"]),
    title: "This is your Verse Hub",
    body: Object.freeze([
      "Home base. Every time you open Rora you start here, with all of your Verses in one place.",
      "Wherever you wander, the star brings you back.",
    ]),
  }),
  Object.freeze({
    id: "your-verses",
    kind: "spotlight",
    chapter: "verses",
    section: "verses",
    target: Object.freeze(["verse-hub-yours", "verse-hub"]),
    title: "The Verses you are part of",
    body: Object.freeze([
      "Verses you join, and Verses you make, gather here. Pick one to step inside: each opens into its own little world.",
      "In a Verse you made, you are the owner. In one you joined, you are a member, there to look, read, post and hang out.",
    ]),
    bodyByViewport: Object.freeze({
      phone: Object.freeze([
        "Verses you join gather under Joined, and the ones you make under Owned. Tap Enter to step inside: each opens into its own little world.",
        "In a Verse you made, you are the owner. In one you joined, you are a member, there to look, read, post and hang out.",
      ]),
    }),
  }),
  Object.freeze({
    id: "library",
    kind: "spotlight",
    chapter: "verses",
    section: "verses",
    target: Object.freeze(["verse-hub-library"]),
    title: "Find new places in the Library",
    body: Object.freeze([
      "The Library is where public Verses live. Preview any of them before you join, and keep the ones that feel like you.",
      "Some Verses are invite-only. For those, somebody inside sends you an invite.",
    ]),
    bodyByViewport: Object.freeze({
      // The tablet hub keeps the Library in the side panel this button opens.
      tablet: Object.freeze([
        "The Library is where public Verses live. Open this side panel and choose Browse Library to look around.",
        "Preview any Verse before you join, and keep the ones that feel like you. Invite-only Verses need an invite from somebody inside.",
      ]),
    }),
  }),
  Object.freeze({
    id: "make-a-verse",
    kind: "spotlight",
    chapter: "verses",
    section: "verses",
    target: Object.freeze(["verse-hub-create"]),
    title: "Or make a place of your own",
    body: Object.freeze([
      "Describe the place you want and Rora sets up its structure and its look. You bring it to life with your work, your people and your point of view.",
      "You choose who can come in: only people you invite, anyone with the address, or everyone browsing the Library.",
    ]),
  }),

  // ── Chapter 2 · You — one account, a profile for each place ─────────────
  Object.freeze({
    id: "a-profile-for-each-place",
    kind: "moment",
    chapter: "you",
    section: "verses",
    target: null,
    art: "personas",
    title: "One you, a profile for each place",
    body: Object.freeze([
      "When you join a Verse you get a subaccount there: a name, a picture and a bio just for that place.",
      "Your Rora account ties them all together. You can be a photographer in one Verse and a bookworm in the next, and each place sees the version of you that you set up for it.",
    ]),
  }),

  // ── Chapter 3 · Main — how everything connects back to your Verses ──────
  Object.freeze({
    id: "feed",
    kind: "spotlight",
    chapter: "main",
    section: "feed",
    target: Object.freeze(["feed-stream", "nav-feed"]),
    title: "Your Feed brings your Verses to you",
    body: Object.freeze([
      "When something new is posted in a Verse you have joined, it shows up here by itself. Nobody has to repost it.",
      "Every post keeps the style of the Verse it came from, and one tap takes you back inside.",
    ]),
  }),
  Object.freeze({
    id: "profile",
    kind: "spotlight",
    chapter: "main",
    section: "profile",
    target: Object.freeze(["profile-identity", "profile-verses", "nav-profile"]),
    title: "Your Profile is you, across all of Rora",
    body: Object.freeze([
      "This is where people meet you. It counts your subaccounts, the Verses you are in and your Verse posts.",
      "What you post in your Verses shows up here too, so friends can follow it back into your places.",
    ]),
  }),
  Object.freeze({
    id: "overview",
    kind: "spotlight",
    chapter: "main",
    section: "overview",
    target: Object.freeze(["overview-cards", "nav-overview"]),
    // The phone Overview is a rail of subaccounts over the one you picked.
    targetByViewport: Object.freeze({
      phone: Object.freeze(["overview-switcher", "overview-cards", "nav-overview"]),
    }),
    title: "Overview: every version of you, at a glance",
    body: Object.freeze([
      "One card for each Verse you are in, showing who you are there, how many members it has and anything that needs you.",
      "It is also the quickest way to jump into a Verse or invite someone to it.",
    ]),
    bodyByViewport: Object.freeze({
      // One short paragraph: on the smallest phones the rail only stays in
      // the light when the card is this compact.
      phone: Object.freeze([
        "One card for each Verse you are in. Pick one to see who you are there and what needs you, or to jump in and invite someone.",
      ]),
    }),
  }),
  Object.freeze({
    id: "messages",
    kind: "spotlight",
    chapter: "main",
    section: "messages",
    target: Object.freeze(["messages-list", "nav-messages"]),
    // A phone shows one list at a time; the two tabs are what the words name.
    targetByViewport: Object.freeze({
      phone: Object.freeze(["messages-tabs", "messages-list", "nav-messages"]),
    }),
    title: "Messages keeps your people close",
    body: Object.freeze([
      "Direct messages are for talking one-on-one with friends.",
      "Look Into gathers the conversations happening in your Verses (chat rooms, discussions about people's work) so you can jump straight back in.",
    ]),
  }),

  // ── Finale · hand over the first steps ──────────────────────────────────
  Object.freeze({
    id: "finale",
    kind: "finale",
    chapter: "start",
    section: "verses",
    target: null,
    art: "orbit",
    title: "That's Rora",
    body: Object.freeze([
      "Verses are the places. Your Feed, Profile, Overview and Messages keep you connected to every one of them.",
      "Now let's get you settled in. Here are a few first steps to make Rora yours.",
    ]),
    primaryLabel: "Show my first steps",
  }),
]);

/** Every anchor name the story may spotlight, for the contract test and devtools. */
export function listStoryAnchors(steps = TUTORIAL_STEPS) {
  const names = new Set();
  for (const step of steps) {
    for (const name of step.target || []) names.add(name);
    for (const list of Object.values(step.targetByViewport || {})) {
      for (const name of list) names.add(name);
    }
  }
  return [...names].sort();
}
