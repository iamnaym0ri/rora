import { clampCallVolume } from './callAudioLevels.js';
// Processes only an already-captured SDK microphone track. Never acquires media,
// enables a microphone, closes the SDK AudioContext or stops its source track.
export function createCallInputGain(level = 1, Stream = globalThis.MediaStream) {
  let source, gain, destination, context;
  const processor = {
    name: 'rora-input-gain',
    async init(options) {
      await processor.destroy();
      context = options.audioContext;
      if (!context || options.track?.kind !== 'audio') throw Error('Input volume is unavailable');
      // Never swap the published microphone for a silent suspended graph.
      if (context.state === 'suspended') await context.resume();
      if (context.state && context.state !== 'running') throw Error('Input volume is unavailable');
      source = context.createMediaStreamSource(new Stream([options.track]));
      gain = context.createGain(); gain.gain.value = level;
      destination = context.createMediaStreamDestination();
      source.connect(gain); gain.connect(destination);
      processor.processedTrack = destination.stream.getAudioTracks()[0];
    },
    restart: options => processor.init(options),
    set(value) { level = clampCallVolume(value); gain?.gain.setTargetAtTime(level, context.currentTime, .025); },
    async destroy() {
      source?.disconnect(); gain?.disconnect(); destination?.disconnect();
      processor.processedTrack?.stop(); processor.processedTrack = undefined;
      source = gain = destination = context = null;
    },
  };
  return processor;
}
