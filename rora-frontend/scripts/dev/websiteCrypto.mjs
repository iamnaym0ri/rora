// Dev-server compatibility for browsers opening an HTTP IP address. Production
// and native builds keep their existing code and browser-provided UUID method.
export function installDevelopmentUuid(scope = globalThis) {
  const crypto = scope.crypto;
  if (!crypto || typeof crypto.randomUUID === 'function' || typeof crypto.getRandomValues !== 'function') return false;

  Object.defineProperty(crypto, 'randomUUID', {
    configurable: true,
    writable: true,
    value() {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    },
  });
  return true;
}

export function websiteCryptoPlugin() {
  return {
    name: 'rora-local-development-uuid',
    apply: 'serve',
    transformIndexHtml() {
      return [{
        tag: 'script',
        attrs: { 'data-rora-dev-uuid': '' },
        // A classic script runs before the application's module scripts.
        children: `(${installDevelopmentUuid.toString()})(globalThis);`,
        injectTo: 'head-prepend',
      }];
    },
  };
}
