// Translation Layer V2 — the three hand-written Channel Hub gate plans.
//
// Maximally separating: three layouts, three presets, three tones and palettes,
// three override strategies (none / one / several), and three scaffold
// strategies (several / a few / none).
//
// The middle plan carries the `length` override deliberately. Channel Hub's
// contract has a coordinate kind Reader's does not, and the V1 validator would
// have rejected it as "an unsupported value kind" — so the gate exercises it
// rather than leaving the new branch unproven.
//
// Channels are containers. NOTHING here is a message, a member or a presence
// record, and nothing in the resolver can make one.

export const CHANNEL_HUB_GATE_PLANS = Object.freeze([
  Object.freeze({
    key: "switchboard-terrace",
    identity: Object.freeze({
      name: "The Spoke Shed",
      slug: "the-spoke-shed",
      privacy: "invite_only",
    }),
    plan: Object.freeze({
      planVersion: 1,
      contractBinding: { recipe: "chat_community.channel_hub", contractHash: null },
      structure: {
        layoutId: "channel_hub.layout.switchboard.v1",
        tone: "intimate",
        heroPalette: "sunset",
      },
      presentation: {
        presetKey: "channelHub.preset.terrace.v1",
        overrides: [],
      },
      content: {
        tagline: "For people bringing old bicycles back",
        description:
          "A small community for restoring old bicycles — finding parts, arguing about bottom brackets, and showing what came out the other side.",
        identity: {
          displayName: "The Spoke Shed",
          bio: "For people restoring old bicycles. Parts, progress and problems, in that order.",
        },
        scaffold: [
          { label: "parts" },
          { label: "progress" },
          { label: "problems" },
          { label: "workshop_tips" },
        ],
      },
    }),
  }),

  Object.freeze({
    key: "stage-rail-signal",
    identity: Object.freeze({
      name: "Paper Two",
      slug: "paper-two",
      privacy: "unlisted",
    }),
    plan: Object.freeze({
      planVersion: 1,
      contractBinding: { recipe: "chat_community.channel_hub", contractHash: null },
      structure: {
        layoutId: "channel_hub.layout.stage_forward_rail.v1",
        tone: "archival",
        heroPalette: "ocean",
      },
      presentation: {
        presetKey: "channelHub.preset.signal.v1",
        overrides: [
          // The `length` coordinate. Reader's contract has none, so this is the
          // only place the new validator branch is exercised end to end.
          { surfaceKey: "channel_node", propertyKey: "cardTitleSize", value: 15.5 },
        ],
      },
      content: {
        tagline: "Studying for the same exam, together",
        description:
          "A study group for people preparing for the same professional exam. One channel per subject, and somewhere to ask the question you are embarrassed by.",
        identity: {
          displayName: "Paper Two",
          bio: "A study group for one professional exam. A channel per subject, and room for the questions nobody wants to ask.",
        },
        scaffold: [
          { label: "statute" },
          { label: "case_law" },
        ],
      },
    }),
  }),

  Object.freeze({
    key: "community-map-midnight",
    identity: Object.freeze({
      name: "The Back Room",
      slug: "the-back-room",
      privacy: "invite_only",
    }),
    plan: Object.freeze({
      planVersion: 1,
      contractBinding: { recipe: "chat_community.channel_hub", contractHash: null },
      structure: {
        layoutId: "channel_hub.layout.community_map.v1",
        tone: "expressive",
        heroPalette: "none_black",
      },
      presentation: {
        presetKey: "channelHub.preset.midnight.v1",
        overrides: [
          { surfaceKey: "domain_mast", propertyKey: "verseTitleColor", value: "#E8E2D6" },
          { surfaceKey: "verse_shell", propertyKey: "compactBackground", value: "#0A0A0C" },
          { surfaceKey: "stage", propertyKey: "stageBackground", value: { mode: "solid", color: "#121116" } },
        ],
      },
      content: {
        tagline: "Where the moderators talk to each other",
        description:
          "A closed back room for the people who moderate a much larger community: decisions, handovers, and the conversations that should not happen in public.",
        identity: {
          displayName: "The Back Room",
          bio: "A closed space for a larger community's moderators. Decisions, handovers, and the conversations that should stay off the floor.",
        },
        // Deliberately EMPTY. A back room whose channels the platform invented
        // would be the platform deciding how a private team works.
        scaffold: [],
      },
    }),
  }),
]);

export default CHANNEL_HUB_GATE_PLANS;
