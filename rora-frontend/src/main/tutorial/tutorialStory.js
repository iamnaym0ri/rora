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
// newcomer has no picture for gets a simile, and every simile comes from the
// same family so the story holds together: Rora is a city, a Verse is a place
// in it, the Hub is your front door, the Library the city guide, a subaccount
// what you wear to a room, the Feed the morning paper, the Profile a
// passport, Overview a keyring. Each step hands over to the next.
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
      "Rora is a city of small worlds called Verses. Take a one-minute walk through it.",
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
      "Think of Rora as a city. A Verse is a place in it, like a café, a gallery or a clubhouse, with its own look and its own people.",
    ]),
  }),
  Object.freeze({
    id: "why-verses",
    kind: "moment",
    chapter: "verses",
    section: "verses",
    target: null,
    title: "Places, not one loud room",
    body: Object.freeze([
      "Most apps put everyone in one room and turn up the volume. Here every community gets a place of its own, so you walk straight into the right room.",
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
      "This is the Verse Hub, your front door. Wherever you wander on Rora, the star brings you back.",
    ]),
  }),
  Object.freeze({
    id: "your-verses",
    kind: "spotlight",
    chapter: "verses",
    section: "verses",
    target: Object.freeze(["verse-hub-tabs", "verse-hub-yours", "verse-hub"]),
    title: "Your places, in one spot",
    body: Object.freeze([
      "Joined holds the Verses you are a member of. My Verses holds the ones you own. Pick one and step inside.",
    ]),
    bodyByViewport: Object.freeze({
      phone: Object.freeze([
        "Joined holds the Verses you are a member of. Owned holds the ones you made. Tap Enter on any of them to step inside.",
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
      "Like a city guide, it lists every public Verse. Look inside any of them before you join. Invite-only ones need a friend on the inside.",
    ]),
    bodyByViewport: Object.freeze({
      // The tablet hub keeps the Library in the side panel this button opens.
      tablet: Object.freeze([
        "Like a city guide, it lists every public Verse. Open this side panel and choose Browse Library, then look inside any of them before you join.",
      ]),
    }),
  }),
  Object.freeze({
    id: "make-a-verse",
    kind: "spotlight",
    chapter: "verses",
    section: "verses",
    target: Object.freeze(["verse-hub-create"]),
    title: "Or open a place of your own",
    body: Object.freeze([
      "Describe the place you imagine and Rora builds it, like handing a sketch to an architect. You choose who gets in.",
    ]),
  }),

  // ── Chapter 2 · You — one account, a profile for each place ─────────────
  Object.freeze({
    id: "a-profile-for-each-place",
    kind: "moment",
    chapter: "you",
    section: "verses",
    target: null,
    title: "One you, many sides",
    body: Object.freeze([
      "Every Verse gives you a subaccount: a name, a picture and a bio just for that place. Like dressing for the room you walk into.",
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
    title: "Your Feed brings your places to you",
    body: Object.freeze([
      "Like a morning paper. New posts from the Verses you joined arrive here by themselves, and one tap takes you back inside.",
    ]),
  }),
  Object.freeze({
    id: "profile",
    kind: "spotlight",
    chapter: "main",
    section: "profile",
    target: Object.freeze(["profile-identity", "profile-verses", "nav-profile"]),
    title: "Your Profile is your passport",
    body: Object.freeze([
      "It shows who you are across Rora: your subaccounts, your Verses, and what you have posted in them.",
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
    title: "Overview is your keyring",
    body: Object.freeze([
      "One card for every Verse you are in. See who you are there and what needs you, then jump straight in or invite a friend.",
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
      "Direct messages are one-on-one. Look Into gathers the conversations happening inside your Verses, so you can drop back in.",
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
      "Verses are the places. Everything else keeps you close to them. Here are a few first steps to make it yours.",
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
