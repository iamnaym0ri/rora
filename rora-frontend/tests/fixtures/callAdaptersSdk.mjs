if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
export const Track = { Kind: { Audio: 'audio', Video: 'video' }, Source: { Camera: 'camera', Microphone: 'microphone' } };
export const RoomEvent = new Proxy({}, { get: (_, key) => String(key) });
export const DataPacket_Kind = { RELIABLE: 0 };
export class Room {
  constructor(options) {
    this.options = options; this.events = new Map(); this.remoteParticipants = new Map(); this.state = 'disconnected';
    this.localParticipant = { sid: 'self', identity: 'user:999', isMicrophoneEnabled: false, isCameraEnabled: false,
      audioTrackPublications: new Map(), videoTrackPublications: new Map(), trackPublications: new Map(),
      getTrackPublication: () => null,
      setMicrophoneEnabled: async value => { this.localParticipant.isMicrophoneEnabled = value; this.emit('TrackMuted'); return { track: { stop() {} } }; },
      setCameraEnabled: async value => { this.localParticipant.isCameraEnabled = value; return { track: { stop() {} } }; },
      publishData: async (bytes, options) => { window.fixture.packets.push({ data: JSON.parse(new TextDecoder().decode(bytes)), options }); } };
    const peer = { sid: 'peer', identity: 'user:998', name: 'Untrusted provider label', isSpeaking: true,
      audioTrackPublications: new Map(), videoTrackPublications: new Map() };
    this.remoteParticipants.set(peer.identity, peer); window.fixture.rooms.push(this);
  }
  on(event, callback) { if (!this.events.has(event)) this.events.set(event, new Set()); this.events.get(event).add(callback); }
  off(event, callback) { this.events.get(event)?.delete(callback); }
  emit(event, ...args) { this.events.get(event)?.forEach(callback => callback(...args)); }
  async connect() { this.state = 'connected'; this.emit('Connected'); this.emit('ConnectionStateChanged', 'connected'); }
  async disconnect() { this.state = 'disconnected'; window.fixture.disconnects++; }
  startAudio() { return Promise.resolve(); }
}
