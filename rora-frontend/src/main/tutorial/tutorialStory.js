// The Rora Main tutorial, as data.
//
// One story, told in the order a newcomer needs it: what a Verse is (the heart
// of Rora), where Verses live (the Verse Hub), who you are inside one (a
// profile for each place), and how the rest of Main — Feed, Profile, Overview,
// Messages — keeps you connected to all of them. It ends by handing over a
// short list of first steps (tutorialTasks.js).
//
// THE VOICE
// A title names the thing; one or two short sentences explain it. Anything a
// newcomer has no picture for is compared to something they ALREADY USE, by
// name — not to a poetic image they would have to decode: a Verse is like a
// Discord server or a subreddit, the Hub like a server list, the Library
// like browsing subreddits, a subaccount like a nickname on a Discord
// server, the Feed like Reddit's home page, the Profile like an Instagram
// profile, Overview like Instagram's account switcher, direct messages are
// DMs. Then one plain sentence says what Rora does differently. Comparisons
// stay neutral: they borrow a picture, they never put the other product
// down. Each step hands over to the next.
// The voice follows the approved landing narrative (rora-landing): "Find it.
// Make it. Make yourself at home." Content from a joined Verse reaches Main BY
// ITSELF — never describe a member as reposting or carrying it — and every
// place sees the version of you that you set up for it.
//
// NOTHING DRAWN
// The tour illustrates with the product itself: "This is a Verse" lights a
// real Verse card. The only image is Rora's own logo, on the welcome and the
// finale (TutorialArt.jsx).
//
// A step is pure data. The layer decides how to show it:
//   kind     "intro" | "moment" | "spotlight" | "finale"
//              intro/finale: a centred card over a dimmed shell
//              moment:       a centred card that explains an idea in words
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
//   keep     which end of a target too big to show whole stays lit:
//            "start" (the default: a list begins at its top) or "end"
//   place    "over": the target is a whole page, so it stays lit entire and
//            the card floats over its quietest corner instead of beside it
//   missingWhen / titleWhenUnlit
//            anchors that prove the target is not coming (an empty state), so
//            the step stops waiting at once; and the title to use whenever
//            the step ends up with nothing lit
//   only     optional viewport allow-list: "desktop" | "tablet" | "phone"
//   art      optional image key rendered by TutorialArt.jsx ("logo")
//
// Anchor names are a contract with the sections that render them. The
// contract test (__tests__/tutorial.contract.mjs) fails the build when a
// step names an anchor that no component renders, so a renamed element can
// never silently turn a spotlight into a centred card.

export const TUTORIAL_VERSION = 1;

export const TUTORIAL_ANCHOR_ATTRIBUTE = "data-tutorial-anchor";
// A page made of several boxes (Overview: a stats row, the card orbit, the
// side panel) is one target: every element carrying the same group name is
// lit together, as one shape.
export const TUTORIAL_GROUP_ATTRIBUTE = "data-tutorial-group";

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
    art: "logo",
    eyebrow: "Welcome",
    title: "Find your people. Make yourself at home.",
    body: Object.freeze([
      "Rora is made of Verses: communities that each have their own look. If you know Discord or Reddit, you already know half of it.",
    ]),
    primaryLabel: "Show me around",
    secondaryLabel: "Skip for now",
  }),

  // ── Chapter 1 · Verses — the heart of Rora ──────────────────────────────
  Object.freeze({
    id: "what-is-a-verse",
    kind: "spotlight",
    chapter: "verses",
    section: "verses",
    // A real Verse is the illustration. Its card signs its name at the
    // bottom, so that is the end to keep lit where the whole card cannot be.
    // With no Verse on screen (an empty hub says so at once) there is nothing
    // to call "this": the step becomes a card of words with its own title.
    target: Object.freeze(["verse-card"]),
    missingWhen: Object.freeze(["verse-hub-empty"]),
    keep: "end",
    title: "This is a Verse",
    titleWhenUnlit: "It all happens in Verses",
    body: Object.freeze([
      "A Verse is a community, like a Discord server or a subreddit. But each Verse has its own look and its own layout, made for what it is about.",
    ]),
  }),
  Object.freeze({
    id: "why-verses",
    kind: "moment",
    chapter: "verses",
    section: "verses",
    target: null,
    title: "Not one feed for everyone",
    body: Object.freeze([
      "Most apps put everyone in one big timeline. Rora works like servers and subreddits: you pick your communities, and each one feels like its own app.",
    ]),
  }),
  Object.freeze({
    id: "verse-hub",
    kind: "spotlight",
    chapter: "verses",
    section: "verses",
    target: Object.freeze(["nav-verses", "verse-hub"]),
    title: "The star is home",
    body: Object.freeze([
      "This is the Verse Hub. Think of your server list on Discord: all your Verses, one tap away. The star always brings you back here.",
    ]),
  }),
  Object.freeze({
    id: "your-verses",
    kind: "spotlight",
    chapter: "verses",
    section: "verses",
    target: Object.freeze(["verse-hub-tabs", "verse-hub-yours", "verse-hub"]),
    title: "Your Verses, in one spot",
    body: Object.freeze([
      "Joined is every Verse you are a member of, like the servers you are in. My Verses is the ones you own. Pick one and step inside.",
    ]),
    bodyByViewport: Object.freeze({
      phone: Object.freeze([
        "Joined is every Verse you are a member of, like the servers you are in. Owned is the ones you made. Tap Enter to step inside.",
      ]),
    }),
  }),
  Object.freeze({
    id: "library",
    kind: "spotlight",
    chapter: "verses",
    section: "verses",
    target: Object.freeze(["verse-hub-library"]),
    title: "Find new Verses in the Library",
    body: Object.freeze([
      "Like browsing subreddits or Discord's server discovery. Look inside any public Verse before you join. Invite-only ones need an invite.",
    ]),
    bodyByViewport: Object.freeze({
      // The tablet hub keeps the Library in the side panel this button opens.
      tablet: Object.freeze([
        "Like browsing subreddits. Open this side panel, choose Browse Library, and look inside any public Verse before you join.",
      ]),
    }),
  }),
  Object.freeze({
    id: "make-a-verse",
    kind: "spotlight",
    chapter: "verses",
    section: "verses",
    target: Object.freeze(["verse-hub-create"]),
    title: "Or start your own",
    body: Object.freeze([
      "Like starting your own server or subreddit. The twist: you just describe it, and Rora builds it for you. You choose who gets in.",
    ]),
  }),

  // ── Chapter 2 · You — one account, a profile for each place ─────────────
  Object.freeze({
    id: "a-profile-for-each-place",
    kind: "moment",
    chapter: "you",
    section: "verses",
    target: null,
    title: "One account, a profile per Verse",
    body: Object.freeze([
      "In each Verse you get a subaccount: its own name, picture and bio. Like using a different nickname on each Discord server.",
      "Your Rora account ties them all together.",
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
      "Like Reddit's home page. New posts from every Verse you joined show up here by themselves, and one tap takes you back inside.",
    ]),
  }),
  Object.freeze({
    id: "profile",
    kind: "spotlight",
    chapter: "main",
    section: "profile",
    target: Object.freeze(["profile-identity", "profile-verses", "nav-profile"]),
    title: "Your Profile is you, across Rora",
    body: Object.freeze([
      "Like your Instagram profile, it is the one page that is all you: your subaccounts, your Verses, and what you posted in them.",
    ]),
  }),
  Object.freeze({
    id: "overview",
    kind: "spotlight",
    chapter: "main",
    section: "overview",
    // The whole page, never a slice of it: Overview is one picture (your cards,
    // and the one you picked beside them), so all of it is lit and the card
    // floats over a corner.
    target: Object.freeze(["overview-page", "nav-overview"]),
    place: "over",
    title: "Overview: all your profiles at once",
    body: Object.freeze([
      "Like switching accounts on Instagram, but side by side. One card per Verse: who you are there, what is new, and a shortcut in.",
    ]),
    bodyByViewport: Object.freeze({
      // One line shorter: the less the card covers of a small screen's page,
      // the better.
      phone: Object.freeze([
        "Like switching accounts on Instagram, but side by side. One card per Verse, with a shortcut in.",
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
      "Direct messages are DMs, like anywhere else. Look Into collects the chats and threads inside your Verses, so you can jump back in.",
    ]),
  }),

  // ── Finale · hand over the first steps ──────────────────────────────────
  Object.freeze({
    id: "finale",
    kind: "finale",
    chapter: "start",
    section: "verses",
    target: null,
    art: "logo",
    title: "That's Rora",
    body: Object.freeze([
      "Verses are the communities. Everything else keeps you close to them. Here are a few first steps to make it yours.",
    ]),
    primaryLabel: "Show my first steps",
  }),
]);

/** Every anchor name the story may spotlight, for the contract test and devtools. */
export function listStoryAnchors(steps = TUTORIAL_STEPS) {
  const names = new Set();
  for (const step of steps) {
    for (const name of step.target || []) names.add(name);
    for (const name of step.missingWhen || []) names.add(name);
    for (const list of Object.values(step.targetByViewport || {})) {
      for (const name of list) names.add(name);
    }
  }
  return [...names].sort();
}
