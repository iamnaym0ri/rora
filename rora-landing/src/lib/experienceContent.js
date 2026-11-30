export const APP_ORIGIN = "https://rorasocial.com";
export const APP_STORE_ID = "6839752537";
export const LINKS = Object.freeze({
  web: APP_ORIGIN,
  start: `${APP_ORIGIN}/register?next=%2Fmain%2Fverses`,
  login: `${APP_ORIGIN}/login`,
  appStore: `https://apps.apple.com/app/id${APP_STORE_ID}`,
  waitlist: "/waitlist/",
  aesthetics: `${APP_ORIGIN}/login?next=%2Fverse%2Faesthetics%2Ffeed`,
  terms: `${APP_ORIGIN}/terms`,
  privacy: `${APP_ORIGIN}/privacy`,
  guidelines: `${APP_ORIGIN}/community-guidelines`,
  childSafety: `${APP_ORIGIN}/child-safety`,
  contact: `${APP_ORIGIN}/contact`,
});
// Illustrative people and works. These demonstrations never call product APIs.
export const WORKS = [
  {
    id: "blue",
    title: "Blue hour",
    image: "portrait-blue",
    series: "Color studies",
    medium: "Photography",
    year: "2026",
    statement:
      "The little space between who we are and how we choose to be seen.",
  },
  {
    id: "alley",
    title: "Side streets",
    image: "portrait-alley",
    series: "Out in the city",
    medium: "Photography",
    year: "2026",
    statement: "A different kind of light, just around the corner.",
  },
  {
    id: "light",
    title: "A moment, kept",
    image: "portrait-light",
    series: "Out in the city",
    medium: "Photography",
    year: "2026",
    statement: "Some days ask you to slow down and stay a little longer.",
  },
];
export const PLACES = [
  {
    id: "room",
    name: "After Hours",
    kind: "Channel Hub",
    verb: "Stay for the conversation.",
    icon: "chat",
    number: "01",
  },
  {
    id: "reader",
    name: "Side Notes",
    kind: "Reader",
    verb: "Get lost in a good read.",
    icon: "book",
    number: "02",
  },
  {
    id: "showcase",
    name: "Soft Focus",
    kind: "Showcase Wall",
    verb: "Give your work a world.",
    icon: "grid",
    number: "03",
  },
];
export const ESSAYS = [
  {
    title: "Small things worth keeping",
    topic: "Everyday",
    text: [
      "A folded note. The name of a song. That particular blue the sky turns just before everything goes dark.",
      "I started writing these things down because I kept forgetting them. Not the big days. Those usually look after themselves. It was the small ones I wanted to make a place for.",
      "So here is a little archive of paying attention. Nothing extraordinary required. Just something you noticed, and a reason to come back to it.",
    ],
  },
  {
    title: "The long way home",
    topic: "Places",
    text: [
      "There is a route I take when I have nowhere else to be. It adds twenty minutes and passes a bakery, a very old tree, and a house that always has music playing.",
      "I used to call it a detour. Now I think it might be the point.",
    ],
  },
  {
    title: "A note for later",
    topic: "Everyday",
    text: [
      "Leave a little room in the day for a thing you did not plan.",
      "You can make a list tomorrow. Today, see where that conversation goes.",
    ],
  },
];
export const readingMinutes = (essay) =>
  Math.max(1, Math.round(essay.text.join(" ").split(/\s+/).length / 180));
// The After Hours example (a Channel Hub): three rooms in one common room, and a conversation in each.
export const ROOMS = [
  {
    id: "late-night-thoughts",
    name: "late night thoughts",
    about: "Whatever’s on your mind after dark.",
  },
  {
    id: "introductions",
    name: "introductions",
    about: "Say hi. Everyone did, once.",
    unread: 1,
  },
  {
    id: "what-youre-making",
    name: "what youre making",
    about: "Works in progress, welcome.",
  },
];
export const CONVERSATIONS = {
  "late-night-thoughts": {
    label: "THE CONVERSATION CAN START ANYWHERE",
    messages: [
      {
        who: "Ellis",
        tone: "blue",
        time: "11:48 PM",
        text: "What’s a tiny thing that made your day better?",
      },
      {
        who: "Jules",
        tone: "pink",
        role: "Owner",
        time: "11:51 PM",
        text: "Someone sent me a song and said “this feels like you.”",
      },
      {
        who: "Ellis",
        tone: "blue",
        time: "11:52 PM",
        text: "Okay, that’s a really good one.",
      },
    ],
  },
  introductions: {
    label: "TODAY",
    messages: [
      {
        who: "Jules",
        tone: "pink",
        role: "Owner",
        time: "9:02 PM",
        text: "Hey, you made it. Tell us a little about yourself.",
      },
    ],
  },
  "what-youre-making": {
    label: "TODAY",
    messages: [
      {
        who: "Jules",
        tone: "pink",
        role: "Owner",
        time: "6:15 PM",
        text: "Working on a little photographic diary. Calling it Soft Focus.",
        image: "portrait-alley",
      },
    ],
  },
};
export const HELLO = "Hi everyone. Glad I found this little corner.";
// One account, a subaccount in each Verse: the name, picture and bio change; the @handle stays the same.
export const CONTEXTS = [
  {
    label: "Your profile",
    name: "Jules",
    handle: "@jules",
    note: "One Rora account",
    bio: "Photographs, mostly. Songs, occasionally.",
    tone: "pink",
  },
  {
    label: "In Soft Focus",
    name: "Jules, studio",
    handle: "@jules",
    note: "Your subaccount in Soft Focus",
    bio: "Portraits, and the light between.",
    tone: "blue",
  },
  {
    label: "In After Hours",
    name: "jules after dark",
    handle: "@jules",
    note: "Your subaccount in After Hours",
    bio: "Night owl. Song recommendations welcome.",
    tone: "lime",
  },
];
