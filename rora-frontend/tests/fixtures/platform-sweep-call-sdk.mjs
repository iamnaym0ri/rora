// No native media, sockets, keys or credentials. Serve-only SDK seam double.
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
export const Track = { Kind: { Audio: 'audio', Video: 'video' }, Source: { Microphone: 'microphone', Camera: 'camera', ScreenShare: 'screen' } };
export const RoomEvent = new Proxy({}, { get: (_, key) => String(key) });
export const DataPacket_Kind = { RELIABLE: 0 };
export class Room {
  constructor() {
    this.events = new Map(); this.remoteParticipants = new Map(); this.disconnected = false;
    for (const participant of window.fixtureRemoteParticipants || []) {
      this.remoteParticipants.set(participant.identity, { ...participant, trackPublications: new Map(), audioTrackPublications: new Map(), videoTrackPublications: new Map() });
    }
    const pubs = new Map();
    this.localParticipant = { identity: 'user:999', sid: 'fixture', trackPublications: pubs, audioTrackPublications: pubs, videoTrackPublications: new Map(),
      getTrackPublication: () => undefined,
      setMicrophoneEnabled: async () => { window.fixtureMedia++; const pub = { isMuted: false, track: { stop: () => window.fixtureStops++ } }; pubs.set('audio', pub); return pub; },
      setCameraEnabled: async () => { throw Error('No camera in fixture'); }, publishData: async () => { throw Error('No call chat in fixture'); },
    };
    window.fixtureRooms.push(this);
  }
  on(event, fn) { if (!this.events.has(event)) this.events.set(event, new Set()); this.events.get(event).add(fn); }
  off(event, fn) { this.events.get(event)?.delete(fn); }
  async connect() {
    window.fixtureConnects++;
    if (window.fixtureConnectFailure) throw Error('Fixture transport unavailable');
  }
  async disconnect() { this.disconnected = true; window.fixtureDisconnects++; }
}
