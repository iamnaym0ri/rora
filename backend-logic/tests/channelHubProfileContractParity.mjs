/**
 * Channel Hub Profile Overlay — server ↔ client contract parity.
 *
 * The frontend safe adapter deliberately hardcodes its own copy of every
 * vocabulary, because it must not trust a value merely because the server sent
 * it. That duplication is only safe if the two lists cannot silently diverge —
 * which is exactly what this test enforces.
 *
 * It also proves the OTHER direction: a real server projection, fed through the
 * real client adapter, survives with its meaning intact.
 *
 * Run with:
 *   node tests/channelHubProfileContractParity.mjs
 */

import {
  ACTION_SEVERITIES,
  APPEARANCE_SOURCES,
  CHANNEL_HUB_PROFILE_KIND,
  CHANNEL_HUB_PROFILE_VERSION,
  DISPLAY_ROLES,
  EDITABLE_FIELD_PATHS,
  MAX_ACTION_DESCRIPTORS,
  MEDIA_AVAILABILITIES,
  MEMBERSHIP_STATES,
  PROFILE_ACTION_IDS,
  PROFILE_BOUNDS,
  PROFILE_PAINT_VALUE_SCHEMA,
  PROFILE_RELATIONSHIPS,
} from "../verseArch/channelHub/profile/profileContract.js";
import { buildMemberProfileProjection } from "../verseArch/channelHub/profile/profileProjection.js";
import { PAINT_GRADIENT_SHAPES, PAINT_MODES } from "../verseArch/designStudio/core/logic/valueSchema.mjs";

import {
  BOUNDS as CLIENT_BOUNDS,
  PROFILE_KIND as CLIENT_KIND,
  PROFILE_VERSION as CLIENT_VERSION,
  __contract as CLIENT,
  toProfileView,
} from "../../rora-frontend/src/blocks/features/channel-hub/profile/profileContract.js";
import {
  PROFILE_PAINT_SCHEMA as CLIENT_PAINT_SCHEMA,
  PAINT_CONTRAST_FOREGROUNDS as CLIENT_FOREGROUNDS,
  PROFILE_CANVAS_SCRIM as CLIENT_SCRIM,
  gateCanvasPaint,
} from "../../rora-frontend/src/blocks/features/channel-hub/profile/profilePaintClient.js";
import {
  PAINT_CONTRAST_FOREGROUNDS as SERVER_FOREGROUNDS,
  PROFILE_CANVAS_SCRIM as SERVER_SCRIM,
} from "../verseArch/channelHub/profile/profileContract.js";
import { gateProfileCanvasPaint } from "../verseArch/channelHub/profile/profilePaint.js";

let passed = 0;
let failed = 0;
const failures = [];

function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    failed += 1;
    failures.push(name);
    console.error(`  ✗ ${name}\n      ${error?.message || error}`);
  }
}

function sameSet(actual, expected, label) {
  const a = [...actual].sort();
  const b = [...expected].sort();
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    throw new Error(`${label} diverged\n      server: ${JSON.stringify(b)}\n      client: ${JSON.stringify(a)}`);
  }
}

console.log("\nChannel Hub Profile — server/client vocabulary parity");

check("envelope kind and version agree", () => {
  if (CLIENT_KIND !== CHANNEL_HUB_PROFILE_KIND) throw new Error("kind diverged");
  if (CLIENT_VERSION !== CHANNEL_HUB_PROFILE_VERSION) throw new Error("version diverged");
});

check("viewer relationships agree", () => sameSet(CLIENT.RELATIONSHIPS, PROFILE_RELATIONSHIPS, "relationships"));
check("media availabilities agree", () => sameSet(CLIENT.AVAILABILITIES, MEDIA_AVAILABILITIES, "availabilities"));
check("membership states agree", () => sameSet(CLIENT.MEMBERSHIP_STATES, MEMBERSHIP_STATES, "membership states"));
check("display roles agree", () => sameSet(CLIENT.DISPLAY_ROLES, DISPLAY_ROLES, "display roles"));
check("appearance sources agree", () => sameSet(CLIENT.APPEARANCE_SOURCES, APPEARANCE_SOURCES, "appearance sources"));
check("action severities agree", () => sameSet(CLIENT.ACTION_SEVERITIES, ACTION_SEVERITIES, "action severities"));
check("action ids agree", () => sameSet(CLIENT.ACTION_IDS, PROFILE_ACTION_IDS, "action ids"));
check("editable field paths agree", () => sameSet(CLIENT.EDITABLE_FIELDS, EDITABLE_FIELD_PATHS, "editable fields"));

check("paint modes agree with the SHARED authority, not with each other", () => {
  // Both sides must match the one structured-paint authority — this is what
  // makes "no second paint grammar" checkable rather than aspirational.
  sameSet(CLIENT.PAINT_MODES, PAINT_MODES, "client paint modes vs authority");
  sameSet(PROFILE_PAINT_VALUE_SCHEMA.modes, PAINT_MODES, "profile paint modes vs authority");
  sameSet(CLIENT.PAINT_SHAPES, PAINT_GRADIENT_SHAPES, "paint shapes vs authority");
});

check("the sanctioned colour format set is hex6 only on both sides", () => {
  if (JSON.stringify(PROFILE_PAINT_VALUE_SCHEMA.formats) !== JSON.stringify(["hex6"])) {
    throw new Error("the profile surface must bind to hex6 only");
  }
});

check("content bounds agree", () => {
  const server = {
    displayName: PROFILE_BOUNDS.displayName,
    bio: PROFILE_BOUNDS.bio,
    musicNote: PROFILE_BOUNDS.musicNote,
    musicArtists: PROFILE_BOUNDS.musicArtists,
    musicGenres: PROFILE_BOUNDS.musicGenres,
    paintStops: PROFILE_BOUNDS.paintStops,
  };
  const client = {
    displayName: CLIENT_BOUNDS.displayName,
    bio: CLIENT_BOUNDS.bio,
    musicNote: CLIENT_BOUNDS.musicNote,
    musicArtists: CLIENT_BOUNDS.musicArtists,
    musicGenres: CLIENT_BOUNDS.musicGenres,
    paintStops: CLIENT_BOUNDS.paintStops,
  };
  if (JSON.stringify(server) !== JSON.stringify(client)) {
    throw new Error(`bounds diverged\n      server: ${JSON.stringify(server)}\n      client: ${JSON.stringify(client)}`);
  }
  if (CLIENT_BOUNDS.actions.max !== MAX_ACTION_DESCRIPTORS) throw new Error("action cap diverged");
});

console.log("\nChannel Hub Profile — the paint gate is ONE gate, not two");

check("the editor and the server bind to the same paint schema", () => {
  sameSet(CLIENT_PAINT_SCHEMA.modes, PROFILE_PAINT_VALUE_SCHEMA.modes, "paint modes");
  sameSet(CLIENT_PAINT_SCHEMA.formats, PROFILE_PAINT_VALUE_SCHEMA.formats, "paint formats");
});

check("the editor and the server composite over the SAME scrim", () => {
  if (CLIENT_SCRIM.color !== SERVER_SCRIM.color || CLIENT_SCRIM.alpha !== SERVER_SCRIM.alpha) {
    throw new Error(`scrim diverged — client ${JSON.stringify(CLIENT_SCRIM)}, server ${JSON.stringify(SERVER_SCRIM)}`);
  }
});

check("the editor and the server judge the SAME foregrounds at the same ratios", () => {
  const shape = (list) => list.map((f) => `${f.key}:${f.color}:${f.minRatio}`).sort();
  sameSet(shape(CLIENT_FOREGROUNDS), shape(SERVER_FOREGROUNDS), "contrast foregrounds");
});

check("the editor can NEVER authorize a paint the server would reject", () => {
  // If these two ever disagree, a member could compose a paint the preview
  // accepted and the save refused — or worse, the reverse.
  const candidates = [
    { mode: "solid", color: "#101018" },
    { mode: "solid", color: "#FFFFFF" },
    { mode: "solid", color: "#7A7A7A" },
    { mode: "solid", color: "#2A2A38" },
    { mode: "linear_gradient", angle: 135, stops: [{ position: 0, color: "#0A0A0C" }, { position: 1, color: "#181820" }] },
    { mode: "linear_gradient", angle: 90, stops: [{ position: 0, color: "#000000" }, { position: 1, color: "#FFFFFF" }] },
    { mode: "linear_gradient", angle: 361, stops: [{ position: 0, color: "#0A0A0C" }, { position: 1, color: "#181820" }] },
    { mode: "linear_gradient", angle: 360, stops: [{ position: 0, color: "#0A0A0C" }, { position: 1, color: "#181820" }] },
    { mode: "radial_gradient", shape: "ellipse", focalPoint: { x: 0.3, y: 0.2 }, stops: [{ position: 0, color: "#1C1420" }, { position: 1, color: "#08080B" }] },
    { mode: "radial_gradient", shape: "ellipse", focalPoint: { x: 1.5, y: 0.2 }, stops: [{ position: 0, color: "#1C1420" }, { position: 1, color: "#08080B" }] },
    { mode: "solid", color: "oklch(0.6 0.1 40)" },
    { mode: "conic_gradient", stops: [] },
    "linear-gradient(90deg,#000,#fff)",
  ];
  for (const candidate of candidates) {
    const client = gateCanvasPaint(candidate);
    const server = gateProfileCanvasPaint(candidate);
    if (client.ok !== server.ok) {
      throw new Error(
        `the two gates disagree on ${JSON.stringify(candidate)} — client ok=${client.ok}, server ok=${server.ok}`,
      );
    }
    if (client.ok && JSON.stringify(client.value) !== JSON.stringify(server.value)) {
      throw new Error(`the two gates canonicalised ${JSON.stringify(candidate)} differently`);
    }
  }
});

console.log("\nChannel Hub Profile — a real projection survives the real adapter");

const VERSE = { verse_id: 41, owner_user_id: 900 };
const POLICY = {
  style: "creator_card",
  optionalFields: ["banner", "bio"],
  editableFields: ["displayName", "pfp", "banner", "bio"],
  publicFields: ["displayName", "pfp", "banner", "bio", "metadata.identifier"],
  metadata: { identifierMode: "default" },
};

function realProjection({ viewerUserId, viewerAccess }) {
  return buildMemberProfileProjection({
    verse: VERSE,
    verseId: 41,
    subaccount: {
      id: 7001,
      user_id: 501,
      verse_id: 41,
      status: "active",
      profiledata: {
        displayName: "Rhea Sundermann",
        pfp: "https://cdn.example.com/a.png",
        banner: "https://cdn.example.com/b.png",
        bio: "Night-shift signal operator.",
        metadata: { identifier: "ch-41-501" },
        chMusic: { note: "Mostly ambient at 3am.", favoriteArtists: ["Grouper"], favoriteGenres: ["ambient"] },
        chCanvas: {
          mode: "linear_gradient",
          angle: 135,
          stops: [{ position: 0, color: "#0A0A0C" }, { position: 1, color: "#181820" }],
        },
        chProfile: { revision: 4 },
      },
    },
    targetMembership: {
      verse_id: 41, user_id: 501, subaccount_id: 7001,
      role: "member", status: "active", joined_at: "2026-03-04T10:00:00.000Z", metadata: {},
    },
    policy: POLICY,
    viewerUserId,
    viewerAccess,
    presenceState: "active",
    generatedAt: "2026-07-30T00:00:00.000Z",
  });
}

check("a self projection round-trips with its meaning intact", () => {
  const projection = realProjection({ viewerUserId: 501, viewerAccess: { ok: true, isOwner: false, role: "member" } });
  const view = toProfileView(projection);
  if (!view) throw new Error("the client adapter refused a legitimate server projection");
  if (view.identity.displayName !== "Rhea Sundermann") throw new Error("display name lost");
  if (view.identity.avatarAvailability !== "available") throw new Error("avatar availability lost");
  if (!view.identity.avatarDescriptor?.mediaRef) throw new Error("avatar descriptor lost");
  if (view.content.bio !== "Night-shift signal operator.") throw new Error("bio lost");
  if (view.content.music?.favoriteArtists?.[0] !== "Grouper") throw new Error("music lost");
  if (view.membership.presence !== "active") throw new Error("presence lost");
  if (view.appearance.profileBackgroundPaint?.mode !== "linear_gradient") throw new Error("canvas paint lost");
  if (view.appearance.appearanceSource !== "member_override") throw new Error("appearance source lost");
  if (view.viewer.canEdit !== true) throw new Error("self editability lost");
  if (view.freshness.profileRevision !== 4) throw new Error("revision lost");
});

check("an owner projection round-trips with ZERO editability", () => {
  const projection = realProjection({ viewerUserId: 900, viewerAccess: { ok: true, isOwner: true, role: "owner" } });
  const view = toProfileView(projection);
  if (view.viewer.relationship !== "owner") throw new Error("relationship lost");
  if (view.viewer.canEdit !== false) throw new Error("an owner must never be able to edit another profile");
  if (view.viewer.editableFields.length !== 0) throw new Error("an owner must receive no editable fields");
  if (view.viewer.availableActions.length === 0) throw new Error("an owner must receive its granted member actions");
});

check("every action the server emits is accepted by the client whitelist", () => {
  const projection = realProjection({ viewerUserId: 900, viewerAccess: { ok: true, isOwner: true, role: "owner" } });
  const view = toProfileView(projection);
  if (view.viewer.availableActions.length !== projection.viewer.availableActions.length) {
    throw new Error(
      `the client dropped a server-issued action — server: ${JSON.stringify(projection.viewer.availableActions.map((a) => a.id))}`
      + `, client: ${JSON.stringify(view.viewer.availableActions.map((a) => a.id))}`,
    );
  }
});

check("every editable path the server emits is accepted by the client whitelist", () => {
  const projection = realProjection({ viewerUserId: 501, viewerAccess: { ok: true, isOwner: false, role: "member" } });
  const view = toProfileView(projection);
  if (view.viewer.editableFields.length !== projection.viewer.editableFields.length) {
    throw new Error("the client dropped a server-issued editable field path");
  }
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) {
  console.error(`\nFailures:\n  - ${failures.join("\n  - ")}`);
  process.exit(1);
}
