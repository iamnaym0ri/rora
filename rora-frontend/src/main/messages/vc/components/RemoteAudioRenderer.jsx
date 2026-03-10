import { useEffect, useRef, useCallback, useState } from "react";
import { RoomEvent } from "livekit-client";

/**
 * RemoteAudioRenderer — hidden <audio> elements for every subscribed remote audio track.
 *
 * Props:
 *   room       — LiveKit Room instance (or null)
 *   onAutoplayBlocked — called when browser blocks audio playback
 *   onAutoplayOk      — called when audio plays successfully
 */
export default function RemoteAudioRenderer({ room, onAutoplayBlocked, onAutoplayOk }) {
  const audioMapRef = useRef(new Map()); // trackSid → { track, el }
  const containerRef = useRef(null);
  const [, setTick] = useState(0);

  const attachTrack = useCallback((track) => {
    if (!track || track.kind !== "Audio") return;
    if (audioMapRef.current.has(track.sid)) return;

    const el = document.createElement("audio");
    el.autoplay = true;
    el.playsInline = true;

    track.attach(el);
    containerRef.current?.appendChild(el);
    audioMapRef.current.set(track.sid, { track, el });

    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise
        .then(() => onAutoplayOk?.())
        .catch(() => onAutoplayBlocked?.());
    }

    setTick((t) => t + 1);
  }, [onAutoplayBlocked, onAutoplayOk]);

  const detachTrack = useCallback((track) => {
    if (!track) return;
    const entry = audioMapRef.current.get(track.sid);
    if (!entry) return;

    try { entry.track.detach(entry.el); } catch { /* no-op */ }
    try { entry.el.pause(); } catch { /* no-op */ }
    entry.el.remove();
    audioMapRef.current.delete(track.sid);
    setTick((t) => t + 1);
  }, []);

  // Sweep already-subscribed remote audio tracks on mount / room change
  useEffect(() => {
    if (!room) return;

    for (const participant of room.remoteParticipants.values()) {
      for (const pub of participant.audioTrackPublications.values()) {
        if (pub.track && pub.isSubscribed) {
          attachTrack(pub.track);
        }
      }
    }
  }, [room, attachTrack]);

  // Subscribe to room track events
  useEffect(() => {
    if (!room) return undefined;

    const onSubscribed = (track) => {
      if (track.kind === "Audio") attachTrack(track);
    };
    const onUnsubscribed = (track) => {
      if (track.kind === "Audio") detachTrack(track);
    };

    room.on(RoomEvent.TrackSubscribed, onSubscribed);
    room.on(RoomEvent.TrackUnsubscribed, onUnsubscribed);

    return () => {
      room.off(RoomEvent.TrackSubscribed, onSubscribed);
      room.off(RoomEvent.TrackUnsubscribed, onUnsubscribed);
    };
  }, [room, attachTrack, detachTrack]);

  // Cleanup all on unmount
  useEffect(() => () => {
    for (const entry of audioMapRef.current.values()) {
      try { entry.track.detach(entry.el); } catch { /* no-op */ }
      try { entry.el.pause(); } catch { /* no-op */ }
      entry.el.remove();
    }
    audioMapRef.current.clear();
  }, []);

  // Hidden container — audio elements live here but are invisible
  return <div ref={containerRef} style={{ display: "none" }} aria-hidden="true" />;
}
