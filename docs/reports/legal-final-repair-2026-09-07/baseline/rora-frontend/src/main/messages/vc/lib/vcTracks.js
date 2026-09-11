import { Track } from "livekit-client";

export function isRemoteAudioTrack(track) {
  return track?.kind === Track.Kind.Audio;
}
