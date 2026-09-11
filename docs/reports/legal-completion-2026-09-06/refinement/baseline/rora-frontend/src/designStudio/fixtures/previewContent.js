// Variant Layer — Design Studio DS-R3 — deterministic preview content.
//
// Synthetic specimen content for the recipe-owned previews. Every string here
// is invented; there is no real member, channel, message, avatar, resource or
// Verse. Nothing reads a clock, a random source, storage or the network, so two
// renders of the same scene are byte-identical and a preset comparison shows
// styling drift only — never content drift.

export const FIXTURE_MARKER = "DS_R3_STUDIO_FIXTURE__";

export const NIGHT_SIGNAL = Object.freeze({
  verseName: "Night Signal",
  verseInitial: "N",
  presentCount: 6,
  rooms: Object.freeze([
    Object.freeze({
      id: "room-commons",
      name: "Commons",
      channels: Object.freeze([
        Object.freeze({
          id: "channel-lounge",
          name: "lounge",
          glyph: "●",
          author: "Theo",
          topic: "fog confirmed from my window. go.",
          unread: 3,
          present: 2,
          stamp: "now",
        }),
        Object.freeze({
          id: "channel-introductions",
          name: "introductions",
          glyph: "●",
          author: "Noor",
          topic: "hi — slow photos, slower replies.",
          unread: 0,
          present: 0,
          stamp: "19m",
        }),
      ]),
    }),
    Object.freeze({
      id: "room-studio",
      name: "Studio",
      channels: Object.freeze([
        Object.freeze({
          id: "channel-works-in-progress",
          name: "works-in-progress",
          glyph: "◐",
          author: "Rhea",
          topic: "loop 14 — the broken chorus pedal one.",
          unread: 12,
          present: 1,
          stamp: "3m",
        }),
        Object.freeze({
          id: "channel-planning",
          name: "planning",
          glyph: "▣",
          author: null,
          topic: "Private room — invite only",
          unread: 0,
          present: 0,
          stamp: "—",
          restricted: true,
        }),
      ]),
    }),
  ]),
  messages: Object.freeze([
    Object.freeze({
      id: "message-1",
      author: "Theo",
      stamp: "23:02",
      body: "harbor was dead quiet tonight. forty minutes of water and one committed gull.",
    }),
    Object.freeze({
      id: "message-2",
      author: "Rhea",
      stamp: "23:08",
      body: "the middle section needs exactly one committed gull.",
    }),
    Object.freeze({
      id: "message-3",
      author: "Mara",
      stamp: "23:15",
      body: "drop the bounce in feedback when it is rough enough to be honest.",
    }),
  ]),
  people: Object.freeze([
    Object.freeze({ id: "person-mara", name: "Mara V.", note: "keeper · in lounge", live: true }),
    Object.freeze({ id: "person-juno", name: "Juno", note: "mod · in mod-room", live: true }),
    Object.freeze({ id: "person-theo", name: "Theo", note: "in lounge", live: false }),
  ]),
  // The profile specimen carries only the declared safe payload fields the
  // contract's profileSurface names: display_name, avatar and optional bio.
  profile: Object.freeze({
    display_name: "Theo",
    avatar: null,
    bio: "Field recordings from the harbor.",
    role: "MEMBER · IN LOUNGE",
  }),
});

export const MINIMAL_SPECIMEN = Object.freeze({
  verseName: "Test Verse 7",
  eyebrow: "SPECIMEN NOTE · FIXTURE",
  body: "A minimal recipe declares one surface and four properties. The Studio "
    + "materializes exactly that — nothing invented, nothing missing.",
});

export function allChannels() {
  return NIGHT_SIGNAL.rooms.flatMap((room) =>
    room.channels.map((channel) => ({ ...channel, roomId: room.id, roomName: room.name })));
}
