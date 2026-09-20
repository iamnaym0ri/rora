// The Rora Main tutorial, as data.
//
// One story, told in the order a newcomer needs it: what a Verse is (the heart
// of Rora), where Verses live (the Verse Hub), who you are inside one (a
// profile for each place), and how the rest of Main — Feed, Profile, Overview,
// Messages — keeps you connected to all of them. It ends by handing over a
// short list of first steps (tutorialTasks.js).
//
// THE VOICE
// A title names the thing; one or two short sentences explain it, in plain
// words, to an adult who has simply never seen Rora. No jargon left undefined,
// no baby talk either.
//   · ONE named comparison does the heavy lifting: a Verse is like a Discord
//     server or a subreddit. It is the fastest way to a picture of the core
//     idea, so it is used there — and barely anywhere else. A tour that leans
//     on other products in every step describes them, not Rora.
//   · Everything else is said directly, with concrete examples instead of
//     comparisons (a photo community can be a gallery wall, a writing group a
//     reading room).
//   · A word Rora invented is defined where it first appears, on the real
//     thing: "This is a Verse" lights a Verse, "This is a subaccount" lights
//     the person's own. Nothing is mentioned before it has been explained.
//   · By the end a newcomer can say what Rora is and why it is different:
//     communities with a look of their own, a profile for each one, and one
//     home for all of it. The finale says exactly that.
// The voice follows the approved landing narrative (rora-landing): "Find it.
// Make it. Make yourself at home." Content from a joined Verse reaches Main BY
// ITSELF — never describe a member as reposting or carrying it — and every
// place sees the version of you that you set up for it. Each step hands over
// to the next.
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
//   bodyWithoutSteps / primaryLabelWithoutSteps
//            the finale's words when there is no first-steps list to hand
//            over (finished long ago, or switched off in Settings)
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
      "Rora is made of Verses: communities that each look and work their own way. Here is a one-minute tour.",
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
      "A Verse is a community, like a Discord server or a subreddit. The difference: each one gets its own look and layout, built for what it is about.",
    ]),
  }),
  Object.freeze({
    id: "why-verses",
    kind: "moment",
    chapter: "verses",
    section: "verses",
    target: null,
    title: "Built around what it is for",
    body: Object.freeze([
      "A photo community can be a gallery wall. A writing group, a reading room. A friend group, a set of chat rooms. One app, many kinds of place.",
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
      "This is the Verse Hub, your home screen on Rora. Every Verse you are part of lives here, and the star always brings you back.",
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
      "Joined is every Verse you are a member of. My Verses is the ones you own. Pick one and step inside.",
    ]),
    bodyByViewport: Object.freeze({
      phone: Object.freeze([
        "Joined is every Verse you are a member of. Owned is the ones you made. Tap Enter on any of them to step inside.",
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
      "Browse every public Verse, and look inside before you join. Invite-only ones need an invite from a member.",
    ]),
    bodyByViewport: Object.freeze({
      // The tablet hub keeps the Library in the side panel this button opens.
      tablet: Object.freeze([
        "Open this side panel and choose Browse Library. Look inside any public Verse before you join.",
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
      "Describe the community you have in mind and Rora builds it: the layout, the look, the rooms. You decide who gets in.",
    ]),
  }),

  // ── Chapter 2 · You — a subaccount for each Verse ───────────────────────
  // The word is Rora's own, so it is defined on the real thing (the person's
  // own subaccount, on Overview) before any other step leans on it.
  Object.freeze({
    id: "a-profile-for-each-place",
    kind: "spotlight",
    chapter: "you",
    section: "overview",
    target: Object.freeze(["subaccount-identity", "subaccount-card"]),
    missingWhen: Object.freeze(["overview-empty"]),
    title: "This is a subaccount",
    titleWhenUnlit: "In each Verse, you get a subaccount",
    body: Object.freeze([
      "Joining a Verse gives you a subaccount there: a profile just for that community, with its own name, picture and bio.",
    ]),
  }),
  Object.freeze({
    id: "why-subaccounts",
    kind: "moment",
    chapter: "you",
    section: "overview",
    target: null,
    title: "Why a profile per Verse?",
    body: Object.freeze([
      "Because you are not the same everywhere. Be a photographer in one Verse and a gamer in the next, and the two never have to mix.",
      "One Rora account holds them all.",
    ]),
  }),
  Object.freeze({
    id: "overview",
    kind: "spotlight",
    chapter: "you",
    section: "overview",
    // The whole page, never a slice of it: Overview is one picture (your cards,
    // and the one you picked beside them), so all of it is lit and the card
    // floats over a corner.
    target: Object.freeze(["overview-page", "nav-overview"]),
    place: "over",
    title: "Overview: every subaccount, side by side",
    body: Object.freeze([
      "One card for each Verse you are in. See who you are there and what is new, then jump straight in.",
    ]),
    bodyByViewport: Object.freeze({
      // One line shorter: the less the card covers of a small screen's page,
      // the better.
      phone: Object.freeze([
        "One card for each Verse you are in, with a shortcut straight into it.",
      ]),
    }),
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
      "New posts from every Verse you joined show up here by themselves, in one stream. One tap takes you back inside.",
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
      "The one page that is all of you: your subaccounts, your Verses, and what you have posted in them.",
    ]),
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
      "Direct messages are one-on-one. Look Into collects the chats and threads inside your Verses, so you can jump back in.",
    ]),
  }),

  // ── Finale · what Rora is, in one breath, then the first steps ──────────
  Object.freeze({
    id: "finale",
    kind: "finale",
    chapter: "start",
    section: "verses",
    target: null,
    art: "logo",
    title: "That's Rora",
    body: Object.freeze([
      "Communities with a look of their own, a profile for each one, and one home for all of it. Here are a few first steps to make it yours.",
    ]),
    primaryLabel: "Show my first steps",
    bodyWithoutSteps: Object.freeze([
      "Communities with a look of their own, a profile for each one, and one home for all of it. Go make yourself at home.",
    ]),
    primaryLabelWithoutSteps: "Start exploring",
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
