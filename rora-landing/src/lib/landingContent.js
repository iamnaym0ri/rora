export const LANDING_CONTENT = {
  navLinks: [
    { href: "#what-is-rora", label: "What is Rora" },
    { href: "#verse", label: "What's a Verse" },
    { href: "#why-rora", label: "Why Rora" },
    { href: "#archetypes", label: "Verse types" },
    { href: "#under-the-hood", label: "How it works" },
    { href: "#get-started", label: "Get started" },
    { href: "#faq", label: "FAQ" },
  ],
  hero: {
    label: "Now in testing",
    title: "Create social worlds,",
    titleEmphasis: "not just communities.",
    body:
      "Rora is built around Verses — ready-to-use social worlds shaped around your niche, your community, or your crew. Each one has its own identity, layout, features, and rules. Not another feed. Not another server. Something built around you.",
    primaryCta: "Enter Rora",
    secondaryCta: "See how Verses work",
    note:
      "Aesthetic Verse is live now. Verse creation is entering controlled testing — join the waitlist inside Rora.",
    verses: [
      {
        name: "Aesthetic Verse",
        type: "Invite-only",
        tagStyle: "invite",
        members: "847 members",
        pills: ["Feed", "Boards", "Chats", "Profiles"],
        activePill: 0,
      },
      {
        name: "Film Photography Circle",
        type: "Open",
        tagStyle: "open",
        members: "2.4k members",
        pills: ["Feed", "Collections", "Events"],
        activePill: 1,
      },
      {
        name: "Design Critique",
        type: "Closed",
        tagStyle: "closed",
        members: "112 members",
        pills: ["Submissions", "Feedback", "Resources"],
        activePill: 0,
      },
    ],
  },
  whatIsRora: {
    label: "What is Rora",
    title: "One platform. Many different worlds.",
    body:
      "Most apps put every community in the same shape. Reddit gives you a subreddit. Discord gives you a server. Instagram gives you a profile. Rora gives you something different — a social world built around your specific community.",
    items: [
      {
        title: "Not a social network",
        body:
          "There's no single public timeline, no algorithm pushing content at you. Rora is made of many distinct Verses — each one its own world.",
      },
      {
        title: "Not a forum or subreddit",
        body:
          "Verses aren't threads. They're full social spaces with feeds, chat, boards, member roles, and a shape designed for what that specific community does.",
      },
      {
        title: "Not a server or group chat",
        body:
          "Verses have a real identity, a discoverable presence, and an owner who controls how the space works. Far more than a channel or chat room.",
      },
      {
        title: "A platform for social worlds",
        body:
          "Rora is where people create and join Verses — spaces shaped around a specific niche, culture, interest, or group. Every one is different by design.",
      },
    ],
  },
  verse: {
    label: "What's a Verse",
    title: "A ready-to-use social world. Shaped around your niche.",
    body:
      "A Verse is not a blank canvas you have to fill yourself. It's a full social world — assembled by Rora around the kind of community you want to create, ready to use from day one.",
    features: [
      {
        title: "Its own look and feel",
        body:
          "Every Verse has a distinct identity — a name, style, and layout shaped around what that community is actually for. A fashion archive looks nothing like a local music scene.",
      },
      {
        title: "Its own features",
        body:
          "Feeds, chat rooms, boards, collections, member profiles — each Verse only has the features that make sense for it. Nothing generic, nothing wasted.",
      },
      {
        title: "Its own rules and access",
        body:
          "You choose who can join — open to everyone, invite-only, or fully closed. You set the member roles and decide how the space behaves.",
      },
      {
        title: "Ready in minutes",
        body:
          "You don't design a Verse from the ground up. You tell Rora what kind of space you want — the purpose, the feel, the access — and Rora assembles it for you.",
      },
      {
        title: "Yours to own and grow",
        body:
          "The Verse belongs to you and your community. Rora keeps the lights on and handles hosting, moderation tools, and support. You control everything else.",
      },
    ],
    panel: {
      name: "Aesthetic Verse",
      tag: "Invite-only",
      tabs: ["Feed", "Boards", "Chats", "Profiles"],
      feed: [
        {
          who: "@aria_k · Post",
          text:
            "The monochromatic palette I've been working toward. Shadows feel architectural now.",
        },
        {
          who: "@nova.x · Board update",
          text:
            "Brutalism archive updated — 12 new references added. Open for contributions.",
        },
        {
          who: "@lune · Share",
          text:
            "Found this series from an editorial shoot in Paris, 2019. Very relevant to what we've been talking about.",
        },
      ],
      members: [
        { name: "@aria_k", role: "Owner" },
        { name: "@nova.x", role: "Member" },
        { name: "@lune", role: "Member" },
        { name: "@cipher", role: "Member" },
      ],
    },
  },
  whyRora: {
    label: "Why Rora",
    title: "Every community forced into the same shape. Until now.",
    body:
      "Reddit gives you a subreddit. Discord gives you a server. Instagram gives you a profile. They're all one-size-fits-all. Rora gives each community a social world shaped around what it actually is.",
    rows: [
      {
        label: "Who controls it?",
        others:
          "The platform. Algorithms and company policies decide what spreads, who sees it, and how communities grow.",
        rora:
          "You do. You set the rules, the access, and how the space works. Rora keeps the infrastructure running.",
      },
      {
        label: "What shape is it?",
        others:
          "One shape for everyone. A subreddit, a server, a profile — every community gets the same mold.",
        rora:
          "Every Verse has its own shape. Different features, different layout, designed around the specific community.",
      },
      {
        label: "Who can join?",
        others:
          "Usually anyone. Private channels exist, but the platform itself is public and outside your control.",
        rora:
          "You choose. Open to everyone, invite-only, or completely closed. You decide who's in from day one.",
      },
      {
        label: "What's the goal?",
        others:
          "Engagement. Time on platform. Growth metrics that benefit the app, not your community.",
        rora:
          "Community. What happens inside your Verse is shaped by you — not by an algorithm optimizing for clicks.",
      },
    ],
  },
  archetypes: {
    label: "Verse types",
    title: "There's a Verse for your exact thing.",
    body:
      "Verses can be built around almost anything — a niche, a culture, a friend group, a creator, a fandom, a local scene. Here are a few examples. Yours will be something only you would make.",
    cards: [
      {
        tag: "Visual culture",
        title: "The fashion archive",
        body:
          "A private world for aesthetics, editorial references, mood boards, and visual taste. Invite-only, curated, deeply specific.",
        features: ["Boards and collections", "Invite-only access", "Feed for sharing work"],
      },
      {
        tag: "Photography",
        title: "The film photography circle",
        body:
          "A dedicated space for shooting, sharing, and discussing film. Not a hashtag. Not a subreddit. A real community.",
        features: ["Feed and collections", "Open or invite access", "Member profiles"],
      },
      {
        tag: "Social",
        title: "The private friend world",
        body:
          "A closed space for a close group. No strangers, no ads, no noise. Just the people you actually want, in a space that's actually yours.",
        features: ["Fully closed", "Chat rooms", "Shared boards"],
      },
      {
        tag: "Music",
        title: "The local music scene",
        body:
          "A proper home for a city's underground — gigs, releases, conversations, and community. Online but rooted somewhere real.",
        features: ["Events and announcements", "Open membership", "Feed and chat"],
      },
      {
        tag: "Fandom",
        title: "The theory and lore space",
        body:
          "For the people who go deep. A structured world for a fandom, franchise, or story — with boards for theories, character analysis, and canons.",
        features: ["Boards and collections", "Member roles", "Feed and discussions"],
      },
      {
        tag: "Personal",
        title: "Your own universe",
        body:
          "A creator's personal Verse. A collector's world. A journal. Whatever you want it to be — on your terms, for exactly the audience you choose.",
        features: ["Controlled access", "Custom shape", "Your rules"],
      },
    ],
  },
  underTheHood: {
    label: "How it works",
    title: "One engine. Infinite shapes.",
    body: [
      "Every Verse on Rora is built from a modular system. Instead of forcing every community into one rigid layout, Rora assembles the right pieces around the community's purpose — feeds, chats, boards, member roles, behavior settings, and owner controls — into a working social world.",
      "The owner doesn't configure infrastructure. They describe the kind of space they want. Rora does the rest. The result is a live, independent social environment with its own identity, structure, and Rora support layer underneath.",
    ],
    technical:
      "each Verse carries a manifest: a blueprint defining its surfaces, regions, blocks, behavior policies, support posture, and owner control surface. Blocks are region-aware and adapt to the Verse they live in. Self-made Verses are instance-native, each with its own identity and data. Predefined Rora Verses remain sealed and stable.",
    archetypes: [
      {
        name: "Hybrid Club",
        desc: "Feeds, chat, boards, and flexible identity. For communities that need everything.",
      },
      {
        name: "Media Social",
        desc: "Visual-first. For creators, aesthetics, fandoms, and media-heavy circles.",
      },
      {
        name: "Boards & Collections",
        desc:
          "Archives, resources, fashion boards, curated knowledge. Content over conversation.",
      },
      {
        name: "Chat Community",
        desc:
          "Conversation-first. For active groups, private circles, and discussion-heavy spaces.",
      },
      {
        name: "Editorial Journal",
        desc: "Longform posts, essays, project logs. Calm, reflective, and structured.",
      },
      {
        name: "Gallery Showcase",
        desc: "Portfolios, drops, visual identity. For people who lead with their work.",
      },
    ],
    support: [
      { label: "Platform safety", desc: "A baseline integrity floor across all Verses." },
      { label: "Moderation tools", desc: "Built-in support for keeping spaces healthy." },
      { label: "Media & delivery", desc: "Content infrastructure behind every Verse." },
      { label: "Discovery & search", desc: "Rora helps people find the right worlds." },
    ],
  },
  getStarted: {
    label: "How to start",
    title: "Your Verse is ready in minutes.",
    body:
      "You don't have to design everything yourself. Tell Rora what kind of space you want, and it assembles the pieces. You get a working social world — not a blank project.",
    bannerTitle: "How it works behind the scenes",
    bannerBody:
      "Rora uses a modular Verse system. Instead of giving everyone the same layout, it assembles the right pieces — feeds, chats, boards, roles, and owner controls — into a space that fits the community. You choose the purpose. Rora does the setup.",
    steps: [
      {
        title: "Join Rora",
        body:
          "Create your account. The Aesthetic Verse is already live — explore it to get a feel for what Rora is.",
      },
      {
        title: "Tell Rora what kind of space you want",
        body:
          "Describe the community — its purpose, its feel, who it's for. Rora helps shape it into a ready-to-use Verse in minutes.",
      },
      {
        title: "Set your rules and access",
        body:
          "Open to everyone, invite-only, or fully closed. Choose the features your community actually needs — feed, chat, boards, whatever fits.",
      },
      {
        title: "Invite your people",
        body:
          "Bring in exactly who you want. You control who joins, what roles they have, and how the community grows from here.",
      },
      {
        title: "Grow it your way",
        body:
          "Your Verse is a living space. Adjust it, expand it, or keep it tight. It's yours — Rora just keeps the lights on.",
      },
    ],
  },
  faq: {
    label: "FAQ",
    title: "Common questions.",
    items: [
      {
        q: "Is Rora free?",
        a:
          "Yes. Rora is free to join and use. Creating and joining Verses doesn't cost anything. We'll always be transparent if that changes.",
      },
      {
        q: "Do I have to build a Verse from scratch?",
        a:
          "No. You don't design everything yourself. You tell Rora what kind of space you want — the purpose, the feel, the access — and Rora creates the structure for you. Your Verse is ready to use in minutes.",
      },
      {
        q: "Can every Verse be different?",
        a:
          "Yes. Different Verses can have completely different layouts, features, rules, access levels, and community behavior. A private friend group and a public creative archive can both be Verses — they just look and work very differently.",
      },
      {
        q: "Who controls a Verse?",
        a:
          "The owner does. You decide the rules, the access, the roles, and how the space grows. Rora provides the infrastructure and keeps things running, but the Verse is yours to shape.",
      },
      {
        q: "Who can see my Verse?",
        a:
          "That's up to you. You can make a Verse open to anyone, invite-only so people need approval, or completely closed to outsiders. You have full control.",
      },
      {
        q: "How is a Verse different from a Discord server?",
        a:
          "A Verse has a public-facing identity, a discoverable presence on Rora, and a shape designed around your community — not just channels and voice chat. Discord is great for messaging. Rora is for building a fuller social world.",
      },
      {
        q: "What is the Aesthetic Verse?",
        a:
          "Aesthetic Verse is Rora's first live community — a space for visual culture, photography, editorial art, and creative direction. It's the best place right now to experience what Rora actually feels like.",
      },
      {
        q: "When can I create my own Verse?",
        a:
          "Verse creation is in controlled testing with a small group. We're expanding carefully to make sure the experience is right. Join the waitlist inside Rora.",
      },
      {
        q: "Does Rora have an algorithm?",
        a:
          "Not in the traditional sense. There's no platform-wide feed deciding what goes viral. What happens inside your Verse is shaped by you and your community — not by engagement optimization.",
      },
    ],
  },
  cta: {
    title: "Build the space your people have been missing.",
    body:
      "The online space you always imagined — for your community, your niche, your crew — is closer than you think. Rora handles the heavy lifting. You control the world.",
    primary: "Enter Rora",
    secondary: "Learn more",
    note:
      "Aesthetic Verse is live now. Verse creation is entering testing — join the waitlist inside Rora.",
  },
};
