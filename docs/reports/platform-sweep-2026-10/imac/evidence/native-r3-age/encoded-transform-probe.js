// Web Inspector async body: FEATURE DETECTION ONLY. No peer connection, media,
// worker, key, permission prompt, network request, storage access or mutation.
// Run separately in the installed Rora WKWebView and a neutral Safari page,
// after the fresh preservation read and native foreground/screen check.
const scriptTransform = typeof globalThis.RTCRtpScriptTransform !== 'undefined';
const sender = globalThis.RTCRtpSender?.prototype;
const receiver = globalThis.RTCRtpReceiver?.prototype;
const senderEncodedStreams = typeof sender?.createEncodedStreams !== 'undefined';
return {
  at: new Date().toISOString(),
  method: 'Web Inspector feature detection; not touch or media-flow proof',
  origin: location.origin,
  userAgent: navigator.userAgent,
  secureContext: globalThis.isSecureContext,
  scriptTransform,
  senderEncodedStreams,
  receiverEncodedStreams: typeof receiver?.createEncodedStreams !== 'undefined',
  senderTransformProperty: Boolean(sender && 'transform' in sender),
  receiverTransformProperty: Boolean(receiver && 'transform' in receiver),
  worker: typeof globalThis.Worker === 'function',
  transformStream: typeof globalThis.TransformStream === 'function',
  subtleCrypto: Boolean(globalThis.crypto?.subtle),
  liveKit2172CapabilityPredicate: scriptTransform || senderEncodedStreams,
  mediaOrCallAttempted: false,
};
