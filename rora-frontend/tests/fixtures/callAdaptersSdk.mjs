if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
export const Track = { Kind: { Audio: 'audio', Video: 'video' }, Source: { Camera: 'camera', Microphone: 'microphone' } };
export const RoomEvent = new Proxy({}, { get: (_, key) => String(key) });
export const DataPacket_Kind = { RELIABLE: 0 };
function videoTrack() {
  const canvas = document.createElement('canvas'); canvas.width = 80; canvas.height = 60;
  const context = canvas.getContext('2d'); context.fillStyle = '#aaff55'; context.fillRect(0, 0, 80, 60);
  const stream = canvas.captureStream(1);
  return { attach(element) { element.srcObject = stream; void element.play().catch(() => {}); return element; },
    detach(element) { if (element) element.srcObject = null; }, stop() { stream.getTracks().forEach(track => track.stop()); },
    restartTrack: async options => { (window.fixture.restarts ||= []).push(options); } };
}
export class Room {
  constructor(options) {
    this.options = options; this.events = new Map(); this.remoteParticipants = new Map(); this.state = 'disconnected';
    this.localParticipant = { sid: 'self', identity: 'user:999', isMicrophoneEnabled: false, isCameraEnabled: false,
      audioTrackPublications: new Map(), videoTrackPublications: new Map(), trackPublications: new Map(),
      getTrackPublication: source => (source === 'camera' ? this.localParticipant.videoTrackPublications.get('camera') || null : null),
      setMicrophoneEnabled: async value => {
        const pub = { source: 'microphone', isMuted: !value, track: { stop() {} } };
        this.localParticipant.audioTrackPublications.set('mic', pub); this.localParticipant.trackPublications.set('mic', pub);
        this.localParticipant.isMicrophoneEnabled = value; this.emit('TrackMuted'); return pub;
      },
      setCameraEnabled: async value => {
        const existing = this.localParticipant.videoTrackPublications.get('camera');
        existing?.track.stop();
        const pub = { source: 'camera', isMuted: !value, track: value ? videoTrack() : null };
        this.localParticipant.videoTrackPublications.set('camera', pub); this.localParticipant.trackPublications.set('camera', pub);
        this.localParticipant.isCameraEnabled = value;
        if (value) this.remoteParticipants.get('user:998').videoTrackPublications.set('camera', { source: 'camera', isMuted: false, track: videoTrack() });
        this.emit('TrackSubscribed'); return pub;
      },
      publishData: async (bytes, options) => { window.fixture.packets.push({ data: JSON.parse(new TextDecoder().decode(bytes)), options }); } };
    const peer = { sid: 'peer', identity: 'user:998', name: 'Untrusted provider label', isSpeaking: true,
      audioTrackPublications: new Map(), videoTrackPublications: new Map() };
    this.remoteParticipants.set(peer.identity, peer); window.fixture.rooms.push(this);
  }
  on(event, callback) { if (!this.events.has(event)) this.events.set(event, new Set()); this.events.get(event).add(callback); }
  off(event, callback) { this.events.get(event)?.delete(callback); }
  emit(event, ...args) { this.events.get(event)?.forEach(callback => callback(...args)); }
  async connect() { this.state = 'connected'; this.emit('Connected'); this.emit('ConnectionStateChanged', 'connected'); }
  async disconnect() { this.state = 'disconnected'; window.fixture.disconnects++;
    for (const p of [this.localParticipant, ...this.remoteParticipants.values()]) for (const pub of p.videoTrackPublications.values()) pub.track?.stop(); }
  startAudio() { return Promise.resolve(); }
}
