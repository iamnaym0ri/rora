async page => {
  await page.goto('http://127.0.0.1:5246/tests/fixtures/call-adapters.html');
  await page.getByRole('button', { name: 'Start fixture call' }).click();
  const result = await page.evaluate(async () => {
    const { LocalAudioTrack } = await import('/node_modules/livekit-client/dist/livekit-client.esm.mjs');
    const { createCallInputGain } = await import('/src/main/messages/vc/lib/callInputGain.js');
    const context = new AudioContext(), oscillator = context.createOscillator(), destination = context.createMediaStreamDestination();
    oscillator.connect(destination); oscillator.start(); await context.resume();
    const source = destination.stream.getAudioTracks()[0], track = new LocalAudioTrack(source, {}, true, context);
    const processor = createCallInputGain(.75), checks = [];
    const check = (name, pass) => { checks.push({ name, pass }); };
    try {
      await track.setProcessor(processor);
      check('real SDK installs generated-source processor', track.getProcessor() === processor && processor.processedTrack?.readyState === 'live');
      const analyser = context.createAnalyser(), processed = context.createMediaStreamSource(new MediaStream([processor.processedTrack])); processed.connect(analyser); const sink = context.createGain(); sink.gain.value = 0; analyser.connect(sink).connect(context.destination);
      const sample = async () => { await new Promise(resolve => setTimeout(resolve, 180)); const values = new Float32Array(analyser.fftSize); analyser.getFloatTimeDomainData(values); return Math.sqrt(values.reduce((sum, value) => sum + value * value, 0) / values.length); };
      let full = await sample(); for (let attempt = 0; full < .1 && attempt < 10; attempt++) full = await sample(); processor.set(.25); const quarter = await sample(); processor.set(0); const silent = await sample();
      check('input slider changes processed amplitude', full > .1 && quarter / full > .25 && quarter / full < .42);
      check('input zero is silent', silent < .005);
      const output = processor.processedTrack; await track.stopProcessor();
      check('cleanup stops processed output only', output.readyState === 'ended' && source.readyState === 'live' && context.state === 'running');
      processed.disconnect(); analyser.disconnect(); sink.disconnect();
      return { checks, full, quarter, silent, proof: 'real LiveKit LocalAudioTrack + generated oscillator, no microphone, camera or RTC' };
    } finally { oscillator.stop(); source.stop(); await context.close(); }
  });
  return result;
}
