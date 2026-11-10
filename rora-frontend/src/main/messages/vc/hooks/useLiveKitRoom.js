import { createCallLifetime } from '../../../../platform/callLifetime.js';
import { nativeSessionBoundary } from '../../../../platform/sessionBoundary.js';
import { observeMediaActivity, isMediaActive } from '../../../../platform/mediaLifecycle.js';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DataPacket_Kind, Room, RoomEvent, Track } from "livekit-client";
import { Capacitor } from '@capacitor/core';
import { takeCallMediaLock } from '../lib/callMediaLock.js';
import { createBackgroundCamera } from '../lib/callBackground.js';
import { CALL_AUDIO_MESSAGE, callCaptureMessage, configureCallAudio, ensureCallPermissions, runCallCapture, setCallAudioActive } from '../lib/callDevice.js';

const encoder = new TextEncoder();
// The camera a call uses: 'user' (front) or 'environment' (back). It stays through camera off/on and the background
// pause; a new call starts on the front camera (owner, 10 Nov 2026: camera flip button in the call's island).
// Every capture asks for 720p: a restart with facingMode alone fell back to the browser default (480x640 after a flip,
// PS-UX-IOS-783, iMac #2370). Phones in portrait return 720x1280.
const CAMERA_RESOLUTION = Object.freeze({ width: 1280, height: 720, frameRate: 30 });
const cameraCapture = facing => ({ facingMode: facing === 'environment' ? 'environment' : 'user', resolution: CAMERA_RESOLUTION });
const decoder = new TextDecoder();

function parseJsonSafe(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function toParticipantSnapshot(participant, isLocal = false) {
  const audioPubs = [...(participant?.audioTrackPublications?.values?.() || [])];
  const videoPubs = [...(participant?.videoTrackPublications?.values?.() || [])];
  const hasAudio = audioPubs.length > 0;
  const hasLiveAudioTrack = audioPubs.some((pub) => !!pub?.track);
  const isMuted = hasAudio ? audioPubs.every((pub) => !!pub?.isMuted) : !hasLiveAudioTrack;
  const activeVideoPub = videoPubs.find((pub) => (
    pub?.source === Track.Source.Camera && !!pub?.track
  )) || videoPubs.find((pub) => !!pub?.track) || null;
  const camOn = !!activeVideoPub && !activeVideoPub?.isMuted;

  return {
    sid: participant?.sid || `${isLocal ? "local" : "remote"}-${participant?.identity || Math.random().toString(16).slice(2)}`,
    identity: participant?.identity || "",
    name: participant?.name || "",
    isLocal,
    isSpeaking: !!participant?.isSpeaking,
    audioLevel: Math.max(0, Math.min(1, Number(participant?.audioLevel) || 0)),
    isMuted,
    camOn,
    videoTrack: activeVideoPub?.track || null,
  };
}

function collectParticipants(room) {
  if (!room) return [];
  const rows = [];
  if (room.localParticipant) {
    rows.push(toParticipantSnapshot(room.localParticipant, true));
  }
  for (const participant of room.remoteParticipants.values()) {
    rows.push(toParticipantSnapshot(participant, false));
  }
  return rows;
}

export default function useLiveKitRoom() {
  const lifetimeRef = useRef(null);
  if (!lifetimeRef.current) lifetimeRef.current = createCallLifetime();
  const roomRef = useRef(null);
  const unbindRef = useRef(() => {});
  const connectArgsRef = useRef(null);
  const mediaIntentRef = useRef({ micEnabled: true, camEnabled: false });
  const backgroundCameraRef = useRef(null);
  const facingRef = useRef('user');
  if (!backgroundCameraRef.current) backgroundCameraRef.current = createBackgroundCamera();
  const [roomInstance, setRoomInstance] = useState(null);
  const [roomStatus, setRoomStatus] = useState("idle");
  const [participants, setParticipants] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [mediaState, setMediaState] = useState({ micEnabled: true, camEnabled: false });
  const [cameraFacing, setCameraFacing] = useState('user');
  const [canChat, setCanChat] = useState(false);
  const [lastError, setLastError] = useState("");

  const refreshParticipants = useCallback(() => {
    setParticipants(collectParticipants(roomRef.current));
    const local = roomRef.current?.localParticipant;
    if (local) setMediaState({ micEnabled: !!local.isMicrophoneEnabled, camEnabled: !!local.isCameraEnabled });
  }, []);

  const pushChatMessage = useCallback((entry) => {
    setChatMessages((prev) => [...prev, entry].slice(-120));
  }, []);

  const disconnectRoom = useCallback(() => {
    connectArgsRef.current = null;
    try {
      unbindRef.current?.();
    } catch {
      // no-op
    }
    unbindRef.current = () => {};
    roomRef.current = null;
    backgroundCameraRef.current.forget();
    lifetimeRef.current.release();
    void setCallAudioActive(false);
    setRoomInstance(null);
    setParticipants([]);
    setChatMessages([]);
    setCanChat(false);
    setMediaState({ micEnabled: false, camEnabled: false });
    facingRef.current = 'user'; setCameraFacing('user');
    setRoomStatus("disconnected");
  }, []);

  const bindRoomEvents = useCallback((room) => {
    const refresh = () => { if (roomRef.current === room) refreshParticipants(); };
    const onConnectionState = (state) => {
      if (roomRef.current !== room) return;
      const value = String(state || "").toLowerCase();
      if (value === "connected") setRoomStatus("connected");
      else if (value === "connecting" || value === "reconnecting") setRoomStatus("connecting");
      else if (value === "disconnected") disconnectRoom();
      refresh();
    };
    const onData = (payload, participant) => {
      if (roomRef.current !== room) return;
      const raw = decoder.decode(payload || new Uint8Array());
      const parsed = parseJsonSafe(raw);
      if (!parsed || parsed.type !== "chat") return;
      const text = String(parsed.text || "").trim();
      if (!text) return;
      pushChatMessage({
        id: `chat_${Date.now()}_${Math.random().toString(16).slice(2)}`,
        author: participant?.identity || "guest",
        text,
        ts: parsed.ts || new Date().toISOString(),
        mine: false,
      });
    };

    const events = [
      RoomEvent.ConnectionStateChanged,
      RoomEvent.ParticipantConnected,
      RoomEvent.ParticipantDisconnected,
      RoomEvent.TrackSubscribed,
      RoomEvent.TrackUnsubscribed,
      RoomEvent.TrackPublished,
      RoomEvent.TrackUnpublished,
      RoomEvent.TrackMuted,
      RoomEvent.TrackUnmuted,
      RoomEvent.LocalTrackPublished,
      RoomEvent.LocalTrackUnpublished,
      RoomEvent.ActiveSpeakersChanged,
      RoomEvent.Reconnected,
      RoomEvent.Reconnecting,
      RoomEvent.Connected,
      RoomEvent.Disconnected,
    ];

    for (const event of events) {
      room.on(event, refresh);
    }
    room.on(RoomEvent.ConnectionStateChanged, onConnectionState);
    room.on(RoomEvent.DataReceived, onData);

    return () => {
      for (const event of events) {
        try {
          room.off(event, refresh);
        } catch {
          // no-op
        }
      }
      try {
        room.off(RoomEvent.ConnectionStateChanged, onConnectionState);
      } catch {
        // no-op
      }
      try {
        room.off(RoomEvent.DataReceived, onData);
      } catch {
        // no-op
      }
    };
  }, [disconnectRoom, pushChatMessage, refreshParticipants]);

  const connectRoom = useCallback(async ({
    wsUrl,
    token,
    roomName = "",
    micEnabled = true,
    camEnabled = false,
  }) => {
    if (!isMediaActive()) return { ok: false, reason: "background" };
    const safeWs = String(wsUrl || "").trim();
    const safeToken = String(token || "").trim();
    if (!safeWs || !safeToken) {
      setLastError("Missing LiveKit token or wsUrl.");
      setRoomStatus("error");
      return { ok: false, reason: "missing_credentials" };
    }

    setLastError("");
    setRoomStatus("connecting");

    if (roomRef.current) {
      disconnectRoom();
    }

    connectArgsRef.current = { wsUrl: safeWs, token: safeToken, roomName, micEnabled, camEnabled };
    mediaIntentRef.current = { micEnabled, camEnabled };
    const room = new Room({
      // Layers are chosen for the tile's DEVICE pixels: by CSS pixels a 414px tile on a 3x phone screen took the
      // 120x160-360x640 layers and looked fuzzy on both phones (PS-UX-IOS-783).
      adaptiveStream: { pixelDensity: 'screen' },
      dynacast: true,
      // Android: WebAudio output is MEDIA playback (music volume), so a call played through it ignored the call volume
      // the phone's buttons set; on the A16 (9 Nov 2026) call volume was 15/15 and media 1/15: "very low despite max".
      // Plain <audio> playback of WebRTC audio is a voice call there (remoteAudioPlayback.js handles both modes).
      webAudioMix: Capacitor.getPlatform() !== 'android',
    });
    const ticket = lifetimeRef.current.adopt(room);
    const valid = publication => lifetimeRef.current.valid(room, ticket, publication);
    roomRef.current = room;
    setRoomInstance(room);
    unbindRef.current = bindRoomEvents(room);

    try {
      await room.connect(safeWs, safeToken);
      if (!valid()) return { ok: false, reason: "interrupted" };
      setCanChat(typeof room.localParticipant?.publishData === "function");

      const preparedAudio = await configureCallAudio('before');
      if (!valid()) return { ok: false, reason: 'interrupted' };
      if (preparedAudio?.active === false) {
        disconnectRoom(); setLastError(CALL_AUDIO_MESSAGE); setRoomStatus('error');
        return { ok: false, reason: 'audio_unavailable' };
      }

      const nextMediaState = { micEnabled: false, camEnabled: false };
      const mediaErrors = [];

      if (micEnabled) {
        try {
          const publication = await runCallCapture(() => room.localParticipant.setMicrophoneEnabled(true));
          if (!valid(publication)) return { ok: false, reason: "interrupted" };
          nextMediaState.micEnabled = !!publication && !publication.isMuted;
          if (!nextMediaState.micEnabled) mediaErrors.push("Microphone did not start.");
        } catch (error) {
          if (error?.name === 'AbortError') {
            if (valid()) disconnectRoom();
            return { ok: false, reason: 'interrupted' };
          }
          mediaErrors.push(callCaptureMessage(error));
        }
      }

      if (!valid()) return { ok: false, reason: "interrupted" };
      if (camEnabled) {
        try {
          const publication = await runCallCapture(() => room.localParticipant.setCameraEnabled(true, cameraCapture(facingRef.current)));
          if (!valid(publication)) return { ok: false, reason: "interrupted" };
          nextMediaState.camEnabled = !!publication && !publication.isMuted;
          if (!nextMediaState.camEnabled) mediaErrors.push("Camera did not start.");
        } catch (error) {
          if (error?.name === 'AbortError') {
            if (valid()) disconnectRoom();
            return { ok: false, reason: 'interrupted' };
          }
          mediaErrors.push(callCaptureMessage(error, { video: true, audio: false }));
        }
      }

      if (!valid()) return { ok: false, reason: "interrupted" };
      const audio = await configureCallAudio('after');
      if (!valid()) return { ok: false, reason: "interrupted" };
      if (audio?.active === false) {
        disconnectRoom(); setLastError(CALL_AUDIO_MESSAGE); setRoomStatus('error');
        return { ok: false, reason: 'audio_unavailable' };
      }
      setMediaState(nextMediaState);
      if (mediaErrors.length > 0) setLastError(mediaErrors.join(" "));
      setRoomStatus("connected");
      refreshParticipants();
      return { ok: true };
    } catch (error) {
      if (!valid()) return { ok: false, reason: "interrupted" };
      disconnectRoom();
      setLastError(String(error?.message || "LiveKit connection failed."));
      setRoomStatus("error");
      return { ok: false, reason: "connect_failed", error };
    }
  }, [bindRoomEvents, disconnectRoom, refreshParticipants]);

  const retryConnect = useCallback(async () => {
    if (!connectArgsRef.current) {
      return { ok: false, reason: "no_previous_session" };
    }
    return connectRoom(connectArgsRef.current);
  }, [connectRoom]);

  const toggleMic = useCallback(async () => {
    const room = roomRef.current;
    if (!room?.localParticipant) return { ok: false };
    const release = takeCallMediaLock(room);
    if (!release) return { ok: false, reason: 'media_busy' };
    const ticket = lifetimeRef.current.capture();
    const next = !room.localParticipant.isMicrophoneEnabled;
    try {
      if (next) {
        setLastError('');
        const permission = await ensureCallPermissions();
        if (!lifetimeRef.current.valid(room, ticket)) return { ok: false, reason: 'interrupted' };
        if (!permission.ok) { setLastError(permission.message); return { ok: false, reason: 'microphone_denied' }; }
      }
      mediaIntentRef.current.micEnabled = next;
      const publication = await runCallCapture(() => room.localParticipant.setMicrophoneEnabled(next));
      if (!lifetimeRef.current.valid(room, ticket, publication)) return { ok: false, reason: "interrupted" };
      const actual = next ? !!publication && !publication.isMuted : false;
      setMediaState((prev) => ({ ...prev, micEnabled: actual }));
      setLastError(actual === next ? "" : "Microphone did not start. Check browser permission.");
      refreshParticipants();
      return { ok: actual === next, value: actual };
    } catch (error) {
      if (!lifetimeRef.current.valid(room, ticket)) return { ok: false, reason: "interrupted" };
      setLastError(callCaptureMessage(error));
      return { ok: false, error };
    } finally { release(); }
  }, [refreshParticipants]);

  const toggleCamera = useCallback(async () => {
    const room = roomRef.current;
    if (!room?.localParticipant) return { ok: false };
    const release = takeCallMediaLock(room);
    if (!release) return { ok: false, reason: 'media_busy' };
    const ticket = lifetimeRef.current.capture();
    const next = !room.localParticipant.isCameraEnabled;
    try {
      // The camera's own capture is its permission request (callDevice.js).
      if (next) setLastError('');
      mediaIntentRef.current.camEnabled = next;
      const publication = await runCallCapture(() => room.localParticipant.setCameraEnabled(next, next ? cameraCapture(facingRef.current) : undefined));
      if (!lifetimeRef.current.valid(room, ticket, publication)) return { ok: false, reason: "interrupted" };
      const actual = next ? !!publication && !publication.isMuted : false;
      setMediaState((prev) => ({ ...prev, camEnabled: actual }));
      setLastError(actual === next ? "" : "Camera did not start. Check browser permission.");
      refreshParticipants();
      return { ok: actual === next, value: actual };
    } catch (error) {
      if (!lifetimeRef.current.valid(room, ticket)) return { ok: false, reason: "interrupted" };
      setLastError(callCaptureMessage(error, { video: true, audio: false }));
      return { ok: false, error };
    } finally { release(); }
  }, [refreshParticipants]);

  const sendChat = useCallback(async (text) => {
    const room = roomRef.current;
    const clean = String(text || "").trim();
    if (!room?.localParticipant || !clean) return { ok: false };

    const packet = {
      type: "chat",
      text: clean,
      ts: new Date().toISOString(),
    };
    const payload = encoder.encode(JSON.stringify(packet));

    try {
      await room.localParticipant.publishData(payload, { reliable: true });
    } catch {
      try {
        await room.localParticipant.publishData(payload, DataPacket_Kind.RELIABLE);
      } catch (error) {
        setLastError(String(error?.message || "Could not send chat message."));
        return { ok: false, error };
      }
    }

    if (roomRef.current !== room) return { ok: false, reason: "interrupted" };
    pushChatMessage({
      id: `chat_${Date.now()}_${Math.random().toString(16).slice(2)}`,
      author: room.localParticipant.identity || "you",
      text: clean,
      ts: packet.ts,
      mine: true,
    });
    return { ok: true };
  }, [pushChatMessage]);

  const clearError = useCallback(() => setLastError(""), []);

  // The island's camera flip: the live camera track restarts on the other camera, through the same capture gate and
  // media lock as the camera button. Nothing is republished; the call keeps its camera publication.
  const flipCamera = useCallback(async () => {
    const room = roomRef.current;
    if (!room?.localParticipant?.isCameraEnabled) return { ok: false, reason: 'camera_off' };
    const track = room.localParticipant.getTrackPublication?.(Track.Source.Camera)?.track;
    if (typeof track?.restartTrack !== 'function') return { ok: false, reason: 'no_camera_track' };
    const release = takeCallMediaLock(room);
    if (!release) return { ok: false, reason: 'media_busy' };
    const ticket = lifetimeRef.current.capture();
    const next = facingRef.current === 'environment' ? 'user' : 'environment';
    try {
      await runCallCapture(() => track.restartTrack(cameraCapture(next)));
      if (!lifetimeRef.current.valid(room, ticket)) return { ok: false, reason: 'interrupted' };
      facingRef.current = next; setCameraFacing(next); setLastError('');
      return { ok: true, value: next };
    } catch (error) {
      if (error?.name === 'AbortError' || !lifetimeRef.current.valid(room, ticket)) return { ok: false, reason: 'interrupted' };
      setLastError(next === 'environment' ? "The back camera didn't start. Try again." : "The front camera didn't start. Try again.");
      return { ok: false, error };
    } finally { release(); }
  }, []);

  // Leaving the screen keeps the call (lib/callBackground.js): only the camera
  // pauses, and it comes back on return through the camera button's own path.
  const followForeground = useCallback(async active => {
    const room = roomRef.current, camera = backgroundCameraRef.current;
    if (!room?.localParticipant) { camera.forget(); return; }
    if (!active) {
      const paused = await camera.leave(room, () => room.localParticipant.setCameraEnabled(false));
      if (paused && roomRef.current === room) refreshParticipants();
      return;
    }
    if (!camera.returnTo(room)) return;
    const release = takeCallMediaLock(room);
    if (!release) return;
    const ticket = lifetimeRef.current.capture();
    try {
      const publication = await runCallCapture(() => room.localParticipant.setCameraEnabled(true, cameraCapture(facingRef.current)));
      if (!lifetimeRef.current.valid(room, ticket, publication)) return;
      const on = !!publication && !publication.isMuted;
      setMediaState((prev) => ({ ...prev, camEnabled: on }));
      if (!on) setLastError("Camera did not start.");
      refreshParticipants();
    } catch (error) {
      if (error?.name === 'AbortError' || !lifetimeRef.current.valid(room, ticket)) return;
      setLastError(callCaptureMessage(error, { video: true, audio: false }));
    } finally { release(); }
  }, [refreshParticipants]);

  useEffect(() => {
    const stopMedia = observeMediaActivity(active => { void followForeground(active); });
    const stopAccount = nativeSessionBoundary.onReset(disconnectRoom);
    const interrupted = () => { disconnectRoom(); setLastError(CALL_AUDIO_MESSAGE); };
    window.addEventListener('rora:call-audio-interrupted', interrupted);
    return () => { window.removeEventListener('rora:call-audio-interrupted', interrupted); stopMedia(); stopAccount(); disconnectRoom(); };
  }, [disconnectRoom, followForeground]);

  return useMemo(() => ({
    room: roomInstance,
    roomStatus,
    participants,
    chatMessages,
    mediaState,
    cameraFacing,
    canChat,
    lastError,
    connectRoom,
    retryConnect,
    disconnectRoom,
    toggleMic,
    toggleCamera,
    flipCamera,
    sendChat,
    clearError,
    getMediaIntent: () => ({ ...mediaIntentRef.current }),
  }), [
    roomInstance,
    cameraFacing,
    canChat,
    chatMessages,
    clearError,
    connectRoom,
    disconnectRoom,
    flipCamera,
    lastError,
    mediaState,
    participants,
    retryConnect,
    roomStatus,
    sendChat,
    toggleCamera,
    toggleMic,
  ]);
}
