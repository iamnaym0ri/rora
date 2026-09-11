import {
  canonicalRegistryJson,
  deepFreezeRegistryValue,
} from "./registryCatalog.mjs";
import { failRegistry } from "./registryDiagnostics.mjs";

const FIXTURE_BUILDERS = Object.freeze({
  "fixture.synthetic.channelNode.v1": ({ seed, stateKey, frameKey, targetKind }) => ({
    fixtureOnly: true,
    fixtureSchemaVersion: "1.0.0",
    fixtureKey: "fixture.synthetic.channelNode.v1",
    seed,
    stateKey,
    frameKey,
    targetKind,
    syntheticIdentity: {
      verseKey: `synthetic-verse-${seed}`,
      roomKey: `synthetic-room-${seed}`,
      channelKey: `synthetic-channel-${seed}`,
    },
    content: {
      title: "Fixture channel",
      topic: stateKey === "empty" ? "" : "Deterministic preview content",
      unreadCount: stateKey === "unread" ? 3 : 0,
      selected: stateKey === "selected",
    },
  }),
  "fixture.synthetic.profileCard.v1": ({ seed, stateKey, frameKey, targetKind }) => ({
    fixtureOnly: true,
    fixtureSchemaVersion: "1.0.0",
    fixtureKey: "fixture.synthetic.profileCard.v1",
    seed,
    stateKey,
    frameKey,
    targetKind,
    syntheticIdentity: {
      profileKey: `synthetic-profile-${seed}`,
    },
    content: {
      display_name: "Fixture Member",
      avatar: { resourceKey: `synthetic-avatar-${seed}` },
      bio: stateKey === "empty" ? "" : "A bounded synthetic profile.",
    },
  }),
  "fixture.synthetic.verseShell.v1": ({ seed, stateKey, frameKey, targetKind }) => ({
    fixtureOnly: true,
    fixtureSchemaVersion: "1.0.0",
    fixtureKey: "fixture.synthetic.verseShell.v1",
    seed,
    stateKey,
    frameKey,
    targetKind,
    syntheticIdentity: {
      verseKey: `synthetic-verse-${seed}`,
    },
    content: {
      title: "Fixture Verse",
      surfaceCount: stateKey === "empty" ? 0 : 3,
    },
  }),
  "fixture.synthetic.paletteSurface.v1": ({ seed, stateKey, frameKey, targetKind }) => ({
    fixtureOnly: true,
    fixtureSchemaVersion: "1.0.0",
    fixtureKey: "fixture.synthetic.paletteSurface.v1",
    seed,
    stateKey,
    frameKey,
    targetKind,
    syntheticIdentity: { specimenKey: `synthetic-palette-${seed}` },
    content: { swatches: ["#101820", "#3FE0C8", "#FFFFFF"] },
  }),
  "fixture.synthetic.typography.v1": ({ seed, stateKey, frameKey, targetKind }) => ({
    fixtureOnly: true,
    fixtureSchemaVersion: "1.0.0",
    fixtureKey: "fixture.synthetic.typography.v1",
    seed,
    stateKey,
    frameKey,
    targetKind,
    syntheticIdentity: { specimenKey: `synthetic-type-${seed}` },
    content: {
      heading: "Fixture heading",
      body: "Sphinx of black quartz, judge my vow.",
    },
  }),
  // DS-RP — ONE stable synthetic content set for every switchboard preset
  // preview. Content never varies by preset, so a side-by-side comparison
  // reflects styling only. It varies by state because state truth is exactly
  // what a preset must keep legible.
  "fixture.synthetic.switchboardComposition.v1": ({ seed, stateKey, frameKey, targetKind }) => ({
    fixtureOnly: true,
    fixtureSchemaVersion: "1.0.0",
    fixtureKey: "fixture.synthetic.switchboardComposition.v1",
    seed,
    stateKey,
    frameKey,
    targetKind,
    syntheticIdentity: {
      verseKey: `synthetic-verse-${seed}`,
      roomKey: `synthetic-room-${seed}`,
      channelKey: `synthetic-channel-${seed}`,
      profileKey: `synthetic-profile-${seed}`,
    },
    content: {
      domain: { name: "Fixture Domain", descriptor: "A deterministic preview domain" },
      rooms: [
        {
          key: "synthetic-room-signal",
          name: "SIGNAL",
          channels: [
            { key: "synthetic-channel-open", name: "open floor", topic: "Everything starts here", unread: 0, private: false },
            { key: "synthetic-channel-build", name: "build log", topic: "What shipped this week", unread: stateKey === "unread" ? 4 : 0, private: false },
            { key: "synthetic-channel-vault", name: "vault", topic: "", unread: 0, private: true },
          ],
        },
        {
          key: "synthetic-room-quiet",
          name: "QUIET",
          channels: [
            { key: "synthetic-channel-reading", name: "reading room", topic: "Long-form only", unread: stateKey === "dense" ? 12 : 0, private: false },
            { key: "synthetic-channel-archive", name: "archive", topic: "Closed threads", unread: 0, private: false },
          ],
        },
      ],
      messages: stateKey === "empty" ? [] : [
        { key: "synthetic-message-1", author: "Wren", body: "The floor reads cleanly at this size." },
        { key: "synthetic-message-2", author: "Wren", body: "Second line groups under the same author." },
        { key: "synthetic-message-3", author: "Halden", body: "Sphinx of black quartz, judge my vow." },
      ],
      people: [
        { key: "synthetic-person-1", name: "Wren", role: "steward" },
        { key: "synthetic-person-2", name: "Halden", role: "member" },
      ],
      materials: [{ key: "synthetic-material-1", name: "Field notes", kind: "text" }],
      references: [{ key: "synthetic-reference-1", name: "House rules", kind: "text" }],
      profile: { display_name: "Fixture Member", bio: "A bounded synthetic profile." },
      composerEnabled: stateKey !== "postingDisabled" && stateKey !== "denied",
    },
  }),
  "fixture.synthetic.canvas.v1": ({ seed, stateKey, frameKey, targetKind }) => ({
    fixtureOnly: true,
    fixtureSchemaVersion: "1.0.0",
    fixtureKey: "fixture.synthetic.canvas.v1",
    seed,
    stateKey,
    frameKey,
    targetKind,
    syntheticIdentity: { canvasKey: `synthetic-canvas-${seed}` },
    content: { title: stateKey === "empty" ? "" : "Fixture canvas" },
  }),
});

function safeSeed(seed) {
  if (typeof seed !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,39}$/.test(seed)) {
    failRegistry("invalid_fixture", { reasonKey: "fixture.invalidSeed" });
  }
  return seed;
}

export function makePreviewFixture({
  fixtureKey,
  seed,
  stateKey,
  frameKey,
  targetKind,
  previewDefinition,
} = {}) {
  if (
    !previewDefinition
    || previewDefinition.fixtureKey !== fixtureKey
    || !previewDefinition.supportedStates.includes(stateKey)
    || !previewDefinition.supportedFrames.includes(frameKey)
    || !previewDefinition.supportedTargetKinds.includes(targetKind)
  ) {
    failRegistry("invalid_fixture", { entryKey: previewDefinition?.key || null });
  }
  const builder = FIXTURE_BUILDERS[fixtureKey];
  if (typeof builder !== "function") {
    failRegistry("unsupported_preview", {
      entryKey: previewDefinition.key,
      reasonKey: "fixture.builderUnavailable",
    });
  }
  const input = {
    seed: safeSeed(seed),
    stateKey,
    frameKey,
    targetKind,
  };
  const first = builder(input);
  const second = builder(input);
  if (canonicalRegistryJson(first) !== canonicalRegistryJson(second)) {
    failRegistry("nondeterministic_fixture", { entryKey: previewDefinition.key });
  }
  const canonical = canonicalRegistryJson(first);
  if (new TextEncoder().encode(canonical).byteLength > 16 * 1024) {
    failRegistry("invalid_fixture", { reasonKey: "fixture.capacity" });
  }
  return deepFreezeRegistryValue(first);
}

export function listPreviewFixtureKeys() {
  return Object.freeze(Object.keys(FIXTURE_BUILDERS).sort());
}

