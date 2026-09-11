import assert from "node:assert/strict";
import test from "node:test";
import { Track } from "livekit-client";
import { toParticipantSnapshot } from "../hooks/useLiveKitRoom.js";
import { resolveCallProfile } from "../lib/vcProfile.js";
import { isRemoteAudioTrack } from "../lib/vcTracks.js";

test("subscribed LiveKit audio tracks are recognized by the renderer", () => {
  assert.equal(Track.Kind.Audio, "audio");
  assert.equal(isRemoteAudioTrack({ kind: Track.Kind.Audio }), true);
  assert.equal(isRemoteAudioTrack({ kind: Track.Kind.Video }), false);
});

test("participant snapshots drive speaking state and prefer the camera track", () => {
  const cameraTrack = { id: "camera" };
  const screenTrack = { id: "screen" };
  const snapshot = toParticipantSnapshot({
    sid: "PA_1",
    identity: "user:42",
    isSpeaking: true,
    audioLevel: 1.4,
    audioTrackPublications: new Map([
      ["audio", { isMuted: false, track: { id: "mic" } }],
    ]),
    videoTrackPublications: new Map([
      ["screen", { source: Track.Source.ScreenShare, isMuted: false, track: screenTrack }],
      ["camera", { source: Track.Source.Camera, isMuted: false, track: cameraTrack }],
    ]),
  });

  assert.equal(snapshot.isSpeaking, true);
  assert.equal(snapshot.audioLevel, 1);
  assert.equal(snapshot.isMuted, false);
  assert.equal(snapshot.camOn, true);
  assert.equal(snapshot.videoTrack, cameraTrack);
});

test("call profiles resolve full LiveKit identities and banner/avatar aliases", () => {
  const profile = resolveCallProfile({
    "user:42": {
      display_name: "Mori",
      profile_picture: "/mori.png",
      background_image: "/mori-banner.png",
    },
  }, { identity: "user:42", sid: "PA_1" });

  assert.deepEqual(profile, {
    displayName: "Mori",
    username: "",
    avatar: "/mori.png",
    banner: "/mori-banner.png",
  });
});
