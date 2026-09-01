import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DataPacket_Kind, Room, RoomEvent, Track } from "livekit-client";

const encoder = new TextEncoder();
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
  const roomRef = useRef(null);
  const unbindRef = useRef(() => {});
  const connectArgsRef = useRef(null);
  const [roomInstance, setRoomInstance] = useState(null);
  const [roomStatus, setRoomStatus] = useState("idle");
  const [participants, setParticipants] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [mediaState, setMediaState] = useState({ micEnabled: true, camEnabled: false });
  const [canChat, setCanChat] = useState(false);
  const [lastError, setLastError] = useState("");

  const refreshParticipants = useCallback(() => {
    setParticipants(collectParticipants(roomRef.current));
  }, []);

  const pushChatMessage = useCallback((entry) => {
    setChatMessages((prev) => [...prev, entry].slice(-120));
  }, []);

  const disconnectRoom = useCallback(() => {
    const activeRoom = roomRef.current;
    try {
      unbindRef.current?.();
    } catch {
      // no-op
    }
    unbindRef.current = () => {};
    if (activeRoom) {
      try {
        activeRoom.disconnect(true);
      } catch {
        // no-op
      }
    }
    roomRef.current = null;
    setRoomInstance(null);
    setParticipants([]);
    setChatMessages([]);
    setCanChat(false);
    setMediaState({ micEnabled: false, camEnabled: false });
    setRoomStatus("disconnected");
  }, []);

  const bindRoomEvents = useCallback((room) => {
    const refresh = () => refreshParticipants();
    const onConnectionState = (state) => {
      const value = String(state || "").toLowerCase();
      if (value === "connected") setRoomStatus("connected");
      else if (value === "connecting" || value === "reconnecting") setRoomStatus("connecting");
      else if (value === "disconnected") setRoomStatus("disconnected");
      refresh();
    };
    const onData = (payload, participant) => {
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
  }, [pushChatMessage, refreshParticipants]);

  const connectRoom = useCallback(async ({
    wsUrl,
    token,
    roomName = "",
    micEnabled = true,
    camEnabled = false,
  }) => {
    const safeWs = String(wsUrl || "").trim();
    const safeToken = String(token || "").trim();
    if (!safeWs || !safeToken) {
      setLastError("Missing LiveKit token or wsUrl.");
      setRoomStatus("error");
      return { ok: false, reason: "missing_credentials" };
    }

    connectArgsRef.current = { wsUrl: safeWs, token: safeToken, roomName, micEnabled, camEnabled };
    setLastError("");
    setRoomStatus("connecting");

    if (roomRef.current) {
      disconnectRoom();
    }

    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
    });
    roomRef.current = room;
    setRoomInstance(room);
    unbindRef.current = bindRoomEvents(room);

    try {
      await room.connect(safeWs, safeToken);
      setCanChat(typeof room.localParticipant?.publishData === "function");

      const nextMediaState = { micEnabled: false, camEnabled: false };
      const mediaErrors = [];

      if (micEnabled) {
        try {
          const publication = await room.localParticipant.setMicrophoneEnabled(true);
          nextMediaState.micEnabled = !!publication && !publication.isMuted;
          if (!nextMediaState.micEnabled) mediaErrors.push("Microphone did not start.");
        } catch (error) {
          mediaErrors.push(String(error?.message || "Microphone permission was denied."));
        }
      }

      if (camEnabled) {
        try {
          const publication = await room.localParticipant.setCameraEnabled(true);
          nextMediaState.camEnabled = !!publication && !publication.isMuted;
          if (!nextMediaState.camEnabled) mediaErrors.push("Camera did not start.");
        } catch (error) {
          mediaErrors.push(String(error?.message || "Camera permission was denied."));
        }
      }

      setMediaState(nextMediaState);
      if (mediaErrors.length > 0) setLastError(mediaErrors.join(" "));
      setRoomStatus("connected");
      refreshParticipants();
      return { ok: true };
    } catch (error) {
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
    const next = !mediaState.micEnabled;
    try {
      const publication = await room.localParticipant.setMicrophoneEnabled(next);
      const actual = next ? !!publication && !publication.isMuted : false;
      setMediaState((prev) => ({ ...prev, micEnabled: actual }));
      setLastError(actual === next ? "" : "Microphone did not start. Check browser permission.");
      refreshParticipants();
      return { ok: actual === next, value: actual };
    } catch (error) {
      setLastError(String(error?.message || "Could not toggle microphone."));
      return { ok: false, error };
    }
  }, [mediaState.micEnabled, refreshParticipants]);

  const toggleCamera = useCallback(async () => {
    const room = roomRef.current;
    if (!room?.localParticipant) return { ok: false };
    const next = !mediaState.camEnabled;
    try {
      const publication = await room.localParticipant.setCameraEnabled(next);
      const actual = next ? !!publication && !publication.isMuted : false;
      setMediaState((prev) => ({ ...prev, camEnabled: actual }));
      setLastError(actual === next ? "" : "Camera did not start. Check browser permission.");
      refreshParticipants();
      return { ok: actual === next, value: actual };
    } catch (error) {
      setLastError(String(error?.message || "Could not toggle camera."));
      return { ok: false, error };
    }
  }, [mediaState.camEnabled, refreshParticipants]);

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

  useEffect(() => () => {
    disconnectRoom();
  }, [disconnectRoom]);

  return useMemo(() => ({
    room: roomInstance,
    roomStatus,
    participants,
    chatMessages,
    mediaState,
    canChat,
    lastError,
    connectRoom,
    retryConnect,
    disconnectRoom,
    toggleMic,
    toggleCamera,
    sendChat,
    clearError,
  }), [
    roomInstance,
    canChat,
    chatMessages,
    clearError,
    connectRoom,
    disconnectRoom,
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
